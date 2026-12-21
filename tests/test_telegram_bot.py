import json

from agents import telegram_bot
from agents.telegram_bot import TelegramApprovalBot, build_approval_keyboard, format_review_caption


def test_caption_and_keyboard():
    item = {
        "production_id": "prod_123",
        "title": "Karna vs Arjun #Shorts",
        "duration_s": 50.2,
        "word_count": 164,
        "style": "anime",
        "category": "mythic",
        "hook": "Kya aapko pata hai...",
    }
    cap = format_review_caption(item)
    assert "Karna vs Arjun" in cap and "50.2s" in cap and "prod_123" in cap
    kb = build_approval_keyboard("prod_123")
    callbacks = [b["callback_data"] for row in kb["inline_keyboard"] for b in row]
    assert callbacks == ["approve:prod_123", "reject:prod_123"]


def test_unauthorized_chat_is_ignored(tmp_path, monkeypatch):
    bot = TelegramApprovalBot(token="tok", chat_id="111", dry_run=True)
    called = []
    monkeypatch.setattr(bot, "approve_and_publish", lambda pid: called.append(pid) or (True, "ok"))
    res = bot.handle_update({
        "callback_query": {
            "id": "cb1",
            "data": "approve:prod_1",
            "message": {"chat": {"id": 999}, "message_id": 5},
        }
    })
    assert res is None and called == []


def test_authorized_approve_and_reject(tmp_path, monkeypatch):
    qfile = tmp_path / "publish_queue.json"
    video = tmp_path / "v.mp4"
    video.write_bytes(b"mp4")
    qfile.write_text(json.dumps([
        {"production_id": "p_ok", "title": "T1 #Shorts", "video_path": str(video)},
        {"production_id": "p_no", "title": "T2 #Shorts", "video_path": str(video)},
    ]))
    monkeypatch.setattr(telegram_bot, "QUEUE_FILE", qfile)
    monkeypatch.setattr(telegram_bot, "RENDERS_DIR", tmp_path)

    bot = TelegramApprovalBot(token="tok", chat_id="111", dry_run=True)
    monkeypatch.setattr(bot, "approve_and_publish", lambda pid: (True, f"PUBLISHED {pid}"))
    out = bot.handle_update({
        "callback_query": {
            "id": "cb1",
            "data": "approve:p_ok",
            "message": {"chat": {"id": 111}, "message_id": 5},
        }
    })
    assert out == "PUBLISHED p_ok"

    out2 = bot.handle_update({
        "callback_query": {
            "id": "cb2",
            "data": "reject:p_no",
            "message": {"chat": {"id": 111}, "message_id": 6},
        }
    })
    assert "REJECTED" in out2
    assert (tmp_path / "rejected" / "v.mp4").exists()


def test_retry_instagram_upload_flow(tmp_path, monkeypatch):
    ig_file = tmp_path / "ig_pending.json"
    video = tmp_path / "v.mp4"
    video.write_bytes(b"mp4")
    ig_file.write_text(json.dumps([
        {"production_id": "p_ig", "title": "Karna Part 4", "video_path": str(video), "caption": "cap"},
    ]))
    monkeypatch.setattr(telegram_bot, "IG_PENDING_FILE", ig_file)

    kb = telegram_bot.build_retry_ig_keyboard("p_ig")
    assert kb["inline_keyboard"][0][0]["callback_data"] == "retry_ig:p_ig"

    bot = TelegramApprovalBot(token="tok", chat_id="111", dry_run=True)
    ok, msg = bot.retry_instagram_upload("p_ig")
    assert ok and "Instagram Retry Published" in msg
    assert json.loads(ig_file.read_text()) == []
