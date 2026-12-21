#!/usr/bin/env python3
"""
telegram_bot.py — Telegram Video Preview & Approve/Reject Bot

Zero external dependencies (pure Python stdlib urllib + multipart upload).
Sends every QA-passed Short from the VM directly to your private Telegram chat
with inline buttons:
    [✅ Approve & Publish (YT + IG)]   [❌ Reject]

If the MP4 exceeds Telegram's 50 MB Bot API upload cap, a lightweight 540p
preview MP4 is generated with ffmpeg and sent automatically.

Security:
  - ONLY accepts messages and button taps from TELEGRAM_CHAT_ID.

CLI Entrypoints:
  python -m agents.telegram_bot --get-chat-id          # discover your chat_id
  python -m agents.telegram_bot --send-latest          # send newest queued video
  python -m agents.telegram_bot --listen               # long-poll for taps & commands
  python -m agents.telegram_bot --dry-run              # smoke test payload building

Required .env keys:
  TELEGRAM_ENABLED=true
  TELEGRAM_BOT_TOKEN=<token from @BotFather>
  TELEGRAM_CHAT_ID=<your numeric Telegram chat ID>
"""

import argparse
import json
import logging
import mimetypes
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from agents.instagram_publisher import InstagramPublisher
from agents.memory_store import MemoryStore
from agents.settings import STUDIO_ROOT, env, env_bool, ffmpeg_bin

RENDERS_DIR = STUDIO_ROOT / "renders"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [TELEGRAM] %(levelname)s %(message)s",
)
log = logging.getLogger("telegram_bot")

MAX_TELEGRAM_BYTES = 48 * 1024 * 1024  # stay comfortably under Bot API 50 MB cap
QUEUE_FILE = STUDIO_ROOT / "memory" / "publish_queue.json"
IG_PENDING_FILE = STUDIO_ROOT / "memory" / "ig_pending.json"
API_BASE = "https://api.telegram.org"


def _load_ig_pending() -> list:
    if not IG_PENDING_FILE.exists():
        return []
    try:
        return json.loads(IG_PENDING_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []


def _save_ig_pending(items: list) -> None:
    IG_PENDING_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = IG_PENDING_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(IG_PENDING_FILE)


def _token_expiry_hint(platform: str, err: Exception) -> str:
    msg = str(err).lower()
    if any(k in msg for k in ("invalid_grant", "token has been expired", "session has expired", "error validating access token", '"code":190', "code: 190", "api access blocked", "5258005")):
        if platform == "youtube":
            return "\n🔑 YouTube token expired/revoked — please re-auth `configs/youtube_token.json`."
        return "\n🔑 Instagram token expired or blocked — please send a fresh `IG_ACCESS_TOKEN` (or clear Meta verification)."
    return ""


def build_retry_ig_keyboard(production_id: str) -> dict:
    return {
        "inline_keyboard": [
            [{"text": "🔁 Retry Instagram Upload", "callback_data": f"retry_ig:{production_id}"}],
        ]
    }


def _load_queue() -> list:
    if not QUEUE_FILE.exists():
        return []
    try:
        return json.loads(QUEUE_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []


def _save_queue(items: list) -> None:
    QUEUE_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = QUEUE_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(QUEUE_FILE)


def _encode_multipart(fields: Dict[str, str], files: Dict[str, Tuple[str, bytes, str]]) -> Tuple[bytes, str]:
    boundary = f"----AlmightyAnand{uuid.uuid4().hex}"
    body = bytearray()
    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
        body.extend(str(value).encode("utf-8"))
        body.extend(b"\r\n")
    for name, (filename, data, content_type) in files.items():
        body.extend(f"--{boundary}\r\n".encode())
        body.extend(f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'.encode())
        body.extend(f"Content-Type: {content_type}\r\n\r\n".encode())
        body.extend(data)
        body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode())
    return bytes(body), f"multipart/form-data; boundary={boundary}"


def make_preview_video(src: Path, max_bytes: int = MAX_TELEGRAM_BYTES) -> Tuple[Path, bool]:
    """Return (path_to_send, is_temp). Transcodes a compact 540p preview if src > max_bytes."""
    if src.stat().st_size <= max_bytes:
        return src, False
    tmp_dir = Path(tempfile.mkdtemp(prefix="tg_preview_"))
    dst = tmp_dir / f"preview_{src.name}"
    cmd = [
        ffmpeg_bin(), "-y", "-i", str(src),
        "-vf", "scale=540:-2",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
        "-c:a", "aac", "-b:a", "96k",
        "-movflags", "+faststart",
        str(dst),
    ]
    log.info(f"Compressing {src.name} ({src.stat().st_size / (1024*1024):.1f} MB) for Telegram preview...")
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return dst, True


def format_review_caption(item: dict) -> str:
    """Build a crisp <=1024 char caption summarizing a queued Short for Telegram review."""
    title = item.get("title") or item.get("topic") or "Untitled Short"
    dur = item.get("duration_s") or "?"
    words = item.get("word_count") or "?"
    style = item.get("style") or "?"
    pillar = item.get("category") or "?"
    hook = (item.get("hook") or "").strip()
    pid = item.get("production_id") or ""
    lines = [
        f"🎬 {title}",
        f"⏱ {dur}s | 📝 {words} words | 🎨 {style} | #{pillar}",
    ]
    if hook:
        lines.append(f"\nHook: {hook}")
    if pid:
        lines.append(f"\nID: {pid}")
    return "\n".join(lines)[:1020]


def build_approval_keyboard(production_id: str) -> dict:
    return {
        "inline_keyboard": [
            [
                {"text": "✅ Approve & Publish (YT + IG)", "callback_data": f"approve:{production_id}"},
            ],
            [
                {"text": "❌ Reject", "callback_data": f"reject:{production_id}"},
            ],
        ]
    }


def _find_queue_item(queue: list, production_id: str) -> Tuple[int, Optional[dict]]:
    for idx, item in enumerate(queue):
        if str(item.get("production_id") or "") == production_id:
            return idx, item
    return -1, None


class TelegramApprovalBot:
    def __init__(
        self,
        token: Optional[str] = None,
        chat_id: Optional[str] = None,
        dry_run: bool = False,
    ):
        self.token = (token if token is not None else env("TELEGRAM_BOT_TOKEN", "")) or ""
        self.chat_id = str((chat_id if chat_id is not None else env("TELEGRAM_CHAT_ID", "")) or "").strip()
        self.enabled = env_bool("TELEGRAM_ENABLED", bool(self.token and self.chat_id))
        self.dry_run = dry_run
        self._base = f"{API_BASE}/bot{self.token}"

    def is_configured(self) -> bool:
        return bool(self.enabled and self.token and self.chat_id)

    def _call_json(self, method: str, payload: dict, timeout: int = 35) -> dict:
        url = f"{self._base}/{method}"
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _call_multipart(self, method: str, fields: dict, files: dict, timeout: int = 180) -> dict:
        body, ctype = _encode_multipart(fields, files)
        req = urllib.request.Request(
            f"{self._base}/{method}",
            data=body,
            headers={"Content-Type": ctype},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def send_message(self, text: str, reply_markup: Optional[dict] = None, chat_id: Optional[str] = None) -> dict:
        target = str(chat_id or self.chat_id)
        payload: dict = {"chat_id": target, "text": text, "disable_web_page_preview": False}
        if reply_markup:
            payload["reply_markup"] = reply_markup
        if self.dry_run:
            log.info(f"[DRY-RUN] Telegram sendMessage -> {target}: {text}")
            return {"ok": True, "dry_run": True, "payload": payload}
        return self._call_json("sendMessage", payload)

    def send_typing(self, chat_id: Optional[str] = None) -> None:
        if self.dry_run:
            return
        try:
            self._call_json("sendChatAction", {"chat_id": str(chat_id or self.chat_id), "action": "typing"})
        except Exception:
            pass

    def answer_callback(self, callback_id: str, text: str) -> None:
        if self.dry_run:
            return
        try:
            self._call_json("answerCallbackQuery", {"callback_query_id": callback_id, "text": text})
        except Exception as e:
            log.warning(f"answerCallbackQuery failed: {e}")

    def edit_caption(self, message_id: int, caption: str, chat_id: Optional[str] = None) -> None:
        if self.dry_run:
            return
        try:
            self._call_json("editMessageCaption", {
                "chat_id": str(chat_id or self.chat_id),
                "message_id": message_id,
                "caption": caption[:1020],
            })
        except Exception as e:
            log.warning(f"editMessageCaption failed: {e}")

    def send_for_approval(self, item: dict) -> dict:
        """Send a queued Short video (auto-compressed if >48 MB) with Approve/Reject buttons."""
        pid = str(item.get("production_id") or "")
        caption = format_review_caption(item)
        keyboard = build_approval_keyboard(pid)
        video_path = Path(item.get("video_path") or "")

        if self.dry_run:
            log.info(f"[DRY-RUN] Would send video '{video_path.name}' with Approve/Reject buttons for {pid}")
            return {"ok": True, "dry_run": True, "production_id": pid, "caption": caption, "reply_markup": keyboard}

        if not self.is_configured():
            raise RuntimeError("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in .env.")
        if not video_path.exists():
            return self.send_message(f"⚠️ Video file missing for approval:\n{caption}", reply_markup=keyboard)

        send_path, is_temp = make_preview_video(video_path)
        try:
            if is_temp:
                caption = (caption + "\n\n(Compact preview — full HD MP4 uploads on Approve)")[:1020]
            mime = mimetypes.guess_type(send_path.name)[0] or "video/mp4"
            return self._call_multipart(
                "sendVideo",
                fields={
                    "chat_id": self.chat_id,
                    "caption": caption,
                    "supports_streaming": "true",
                    "reply_markup": json.dumps(keyboard),
                },
                files={"video": (send_path.name, send_path.read_bytes(), mime)},
            )
        finally:
            if is_temp:
                try:
                    send_path.unlink(missing_ok=True)
                    send_path.parent.rmdir()
                except Exception:
                    pass

    def _is_authorized(self, chat_id: str) -> bool:
        return bool(self.chat_id) and str(chat_id) == str(self.chat_id)

    def approve_and_publish(self, production_id: str) -> Tuple[bool, str]:
        """Approve queue item by production_id, upload to YouTube + Instagram, record in DB."""
        from agents.orchestrator import _publish_item

        q = _load_queue()
        idx, item = _find_queue_item(q, production_id)
        if not item:
            return False, f"Item `{production_id}` not found in queue (already processed?)."

        q.pop(idx)
        _save_queue(q)
        mem = MemoryStore()
        links: List[str] = []

        try:
            yt_rec = _publish_item(item, "Telegram Approved", mem)
            yt_url = yt_rec.get("url") or ""
            if yt_url:
                links.append(f"▶️ YouTube: {yt_url}")
            mem.record_topic(
                item.get("topic") or item.get("title") or production_id,
                source=item.get("source") or "telegram_approved",
                source_url=item.get("source_url") or "",
                category=item.get("category") or "mythic",
                status="published",
            )
        except Exception as e:
            log.error(f"YouTube publish failed for {production_id}: {e}")
            q = _load_queue()
            q.insert(0, item)
            _save_queue(q)
            return False, f"❌ YouTube upload failed: {e}{_token_expiry_hint('youtube', e)} (kept in queue)"

        if env_bool("INSTAGRAM_ENABLED", False):
            ig_caption = (item.get("description") or item.get("title") or "").replace("#Shorts", "#Reels")
            try:
                ig_rec = InstagramPublisher(dry_run=self.dry_run).publish_reel(
                    video_path=Path(item["video_path"]),
                    caption=ig_caption,
                )
                if ig_rec.permalink:
                    links.append(f"📸 Instagram: {ig_rec.permalink}")
            except Exception as e:
                log.warning(f"Instagram cross-post failed for {production_id}: {e}")
                links.append(f"⚠️ Instagram failed: {e}{_token_expiry_hint('instagram', e)}")
                pending = [p for p in _load_ig_pending() if str(p.get("production_id") or "") != production_id]
                pending.append({
                    "production_id": production_id,
                    "title": item.get("title") or production_id,
                    "video_path": str(item.get("video_path") or ""),
                    "caption": ig_caption,
                    "youtube_url": links[0] if links else "",
                    "last_error": str(e)[:500],
                    "failed_at": datetime.now(timezone.utc).isoformat(),
                })
                _save_ig_pending(pending)

        msg = f"✅ APPROVED & PUBLISHED: {item.get('title')}\n" + "\n".join(links)
        return True, msg

    def retry_instagram_upload(self, production_id: str = "latest") -> Tuple[bool, str]:
        """Retry a failed Instagram cross-post saved in memory/ig_pending.json."""
        pending = _load_ig_pending()
        if not pending:
            return False, "📭 No failed Instagram uploads waiting to retry."
        if production_id == "latest":
            idx, entry = len(pending) - 1, pending[-1]
        else:
            idx, entry = _find_queue_item(pending, production_id)
        if not entry:
            return False, f"No pending Instagram upload found for `{production_id}`."
        pid = str(entry.get("production_id") or "")
        vp = Path(str(entry.get("video_path") or ""))
        if not vp.exists():
            return False, f"❌ Video file missing for `{pid}`: {vp}"
        try:
            ig_rec = InstagramPublisher(dry_run=self.dry_run).publish_reel(
                video_path=vp,
                caption=str(entry.get("caption") or entry.get("title") or ""),
            )
            pending.pop(idx)
            _save_ig_pending(pending)
            link = ig_rec.permalink or ig_rec.media_id
            return True, f"✅ Instagram Retry Published: {entry.get('title')}\n📸 Instagram: {link}"
        except Exception as e:
            entry["last_error"] = str(e)[:500]
            entry["failed_at"] = datetime.now(timezone.utc).isoformat()
            pending[idx] = entry
            _save_ig_pending(pending)
            return False, f"⚠️ Instagram retry failed again for {entry.get('title')}: {e}{_token_expiry_hint('instagram', e)}"

    def reject_item(self, production_id: str) -> Tuple[bool, str]:
        q = _load_queue()
        idx, item = _find_queue_item(q, production_id)
        if not item:
            return False, f"Item `{production_id}` not found in queue."
        q.pop(idx)
        _save_queue(q)
        video = Path(item.get("video_path") or "")
        if video.exists():
            rejected_dir = RENDERS_DIR / "rejected"
            rejected_dir.mkdir(parents=True, exist_ok=True)
            video.rename(rejected_dir / video.name)
        return True, f"❌ REJECTED & moved to rejected/: {item.get('title')}"

    def handle_update(
        self,
        update: dict,
        on_make: Optional[Callable[[str], None]] = None,
        agent: Optional[Any] = None,
    ) -> Optional[str]:
        """Process a single Telegram update (button tap or conversational message). Ignores unauthorized chats."""
        cb = update.get("callback_query")
        if cb:
            cb_id = str(cb.get("id") or "")
            msg = cb.get("message") or {}
            chat_id = str((msg.get("chat") or {}).get("id") or "")
            msg_id = msg.get("message_id")
            data = str(cb.get("data") or "")
            if not self._is_authorized(chat_id):
                self.answer_callback(cb_id, "Unauthorized")
                return None

            if data.startswith("approve:"):
                pid = data.split(":", 1)[1]
                self.answer_callback(cb_id, "Publishing to YouTube + Instagram...")
                _, reply = self.approve_and_publish(pid)
                if msg_id:
                    self.edit_caption(msg_id, reply, chat_id=chat_id)
                markup = build_retry_ig_keyboard(pid) if "⚠️ Instagram failed:" in reply else None
                self.send_message(reply, reply_markup=markup, chat_id=chat_id)
                return reply

            if data.startswith("retry_ig:"):
                pid = data.split(":", 1)[1]
                self.answer_callback(cb_id, "Retrying Instagram upload...")
                ok, reply = self.retry_instagram_upload(pid)
                markup = None if ok else build_retry_ig_keyboard(pid)
                self.send_message(reply, reply_markup=markup, chat_id=chat_id)
                return reply

            if data.startswith("reject:"):
                pid = data.split(":", 1)[1]
                self.answer_callback(cb_id, "Rejected")
                _, reply = self.reject_item(pid)
                if msg_id:
                    self.edit_caption(msg_id, reply, chat_id=chat_id)
                self.send_message(reply, chat_id=chat_id)
                return reply
            return None

        message = update.get("message") or {}
        chat_id = str((message.get("chat") or {}).get("id") or "")
        text = str(message.get("text") or "").strip()
        if not text or not self._is_authorized(chat_id):
            return None

        if text.startswith("/queue"):
            q = _load_queue()
            if not q:
                reply = "📭 Publish queue is empty."
            else:
                lines = [f"{i}. {it.get('title')} ({it.get('duration_s')}s) — `{it.get('production_id')}`" for i, it in enumerate(q, 1)]
                reply = "📋 Pending queue:\n" + "\n".join(lines)
            self.send_message(reply, chat_id=chat_id)
            return reply

        if text.startswith("/make "):
            topic = text[6:].strip()
            if on_make and topic:
                on_make(topic)
                reply = f"🎬 Started autonomous run for: {topic}\nI'll send the preview here once QA passes."
            else:
                reply = "Usage: /make <topic>"
            self.send_message(reply, chat_id=chat_id)
            return reply

        if text.startswith("/reset") and agent is not None:
            agent.reset_history()
            reply = "🧹 Conversation memory cleared. Fresh start!"
            self.send_message(reply, chat_id=chat_id)
            return reply

        if text.startswith("/help") or text.startswith("/start"):
            reply = (
                "Almighty Anand Live Studio Agent:\n"
                "Bas normally baat karo (English ya Hinglish) — koi command yaad rakhne ki zaroorat nahi!\n"
                "• 'analytics dikhao' / 'latest views batao'\n"
                "• 'Mahabharat Part 4 banao anime style mein'\n"
                "• 'kal subah 9 baje trending check schedule karo'\n"
                "• 'queue mein kya hai?' / 'isko publish kar do'\n"
                "• /reset — clear chat memory"
            )
            self.send_message(reply, chat_id=chat_id)
            return reply

        # Natural-language conversational turn via StudioAgent (no hardcoded commands!)
        if agent is not None:
            self.send_typing(chat_id)
            try:
                reply = agent.handle_turn(text)
            except Exception as e:
                log.exception("StudioAgent turn failed")
                reply = f"⚠️ Agent error: {e}"
            # Split long replies to stay inside Telegram's 4096-char message cap
            for i in range(0, max(1, len(reply)), 3900):
                self.send_message(reply[i:i + 3900], chat_id=chat_id)
            return reply
        return None

    def get_recent_chat_ids(self) -> List[Tuple[str, str]]:
        """Helper for initial setup: send any message to your bot, then run --get-chat-id."""
        res = self._call_json("getUpdates", {"timeout": 5})
        found: List[Tuple[str, str]] = []
        seen = set()
        for upd in res.get("result") or []:
            chat = (upd.get("message") or {}).get("chat") or {}
            cid = str(chat.get("id") or "")
            if cid and cid not in seen:
                seen.add(cid)
                label = chat.get("username") or chat.get("first_name") or cid
                found.append((cid, label))
        return found

    def listen_forever(self, poll_timeout: int = 30) -> None:
        if not self.is_configured():
            raise RuntimeError("Set TELEGRAM_ENABLED=true, TELEGRAM_BOT_TOKEN, and TELEGRAM_CHAT_ID in .env first.")
        from agents.studio_agent import StudioAgent

        agent = StudioAgent(notify_fn=lambda msg: self.send_message(msg, chat_id=self.chat_id))
        log.info(f"🤖 Live conversational StudioAgent listening for chat_id={self.chat_id}...")

        def _scheduler_loop() -> None:
            while True:
                try:
                    agent.check_due_schedules()
                except Exception as e:
                    log.warning(f"Scheduler tick error: {e}")
                time.sleep(30)

        threading.Thread(target=_scheduler_loop, daemon=True).start()
        offset = 0

        def _spawn_make(topic: str) -> None:
            subprocess.Popen(
                [sys.executable, "-m", "agents.orchestrator", "--run-once", "--topic", topic],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )

        while True:
            try:
                res = self._call_json("getUpdates", {"offset": offset, "timeout": poll_timeout}, timeout=poll_timeout + 15)
                for upd in res.get("result") or []:
                    offset = int(upd["update_id"]) + 1
                    try:
                        self.handle_update(upd, on_make=_spawn_make, agent=agent)
                    except Exception as e:
                        log.error(f"Error handling update {upd.get('update_id')}: {e}")
            except urllib.error.URLError as e:
                log.warning(f"Telegram poll error ({e}); retrying in 5s...")
                time.sleep(5)
            except Exception as e:
                log.warning(f"Unexpected poll error ({e}); retrying in 5s...")
                time.sleep(5)


def notify_queued_short(item: dict) -> bool:
    """Safe helper called by orchestrator.py after queuing a QA-passed Short."""
    bot = TelegramApprovalBot()
    if not bot.is_configured():
        return False
    try:
        bot.send_for_approval(item)
        log.info(f"📲 Sent '{item.get('title')}' to Telegram for approval.")
        return True
    except Exception as e:
        log.warning(f"Telegram approval notification failed (Short remains queued): {e}")
        return False


def main():
    parser = argparse.ArgumentParser(description="Almighty Anand Telegram Approval Bot")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--get-chat-id", action="store_true", help="List chat IDs that messaged your bot")
    parser.add_argument("--send-latest", action="store_true", help="Send the newest queued Short for approval")
    parser.add_argument("--listen", action="store_true", help="Run long-polling approval daemon")
    args = parser.parse_args()

    bot = TelegramApprovalBot(dry_run=args.dry_run)
    if args.get_chat_id:
        chats = bot.get_recent_chat_ids()
        if not chats:
            print("No messages yet. Open your bot in Telegram, tap Start / send 'hi', and re-run.")
        for cid, label in chats:
            print(f"TELEGRAM_CHAT_ID={cid}  ({label})")
        return

    if args.send_latest:
        q = _load_queue()
        if not q:
            print("Queue is empty.")
            return
        print(json.dumps(bot.send_for_approval(q[-1]), indent=2))
        return

    if args.listen:
        bot.listen_forever()
        return

    sample = {
        "production_id": "prod_dry_run",
        "title": "Karna vs Arjun (Part 3) #Shorts",
        "duration_s": 50.2,
        "word_count": 164,
        "style": "anime",
        "category": "mythic",
        "hook": "Kya aapko lagta hai Karna sirf ek shraap ki wajah se haara tha?",
        "video_path": "renders/karna_arjun_part3_clean.mp4",
    }
    print(json.dumps(bot.send_for_approval(sample), indent=2))


if __name__ == "__main__":
    main()
