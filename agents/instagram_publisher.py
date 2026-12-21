#!/usr/bin/env python3
"""
instagram_publisher.py — Official Meta Instagram Graph API Reels Publisher

Strictly uses the official Meta Instagram API (zero password login, zero bots):
  - Default: Instagram API with Instagram Login (`graph.instagram.com/v22.0`) —
    works directly with `@thealmightyanand_` Professional/Creator account without
    needing a Facebook Page.
  - Optional: Facebook/Unified Login (`IG_GRAPH_HOST=graph.facebook.com`).

Flow:
  1. NO username/password login.
  2. NO unofficial libraries, browser bots, or scraping.
  3. Uploads the local 9:16 MP4 temporarily to a public HTTPS URL (via GCS bucket
     when `GCS_BUCKET` is configured), creates a Reels media container, polls
     until `FINISHED`, publishes via `media_publish`, and deletes the temp object.

Required `.env` keys for live publishing:
  INSTAGRAM_ENABLED=true
  IG_USERNAME=thealmightyanand_
  IG_USER_ID=<numeric Instagram Business/Creator Account ID>
  IG_ACCESS_TOKEN=<official long-lived Meta OAuth token>
  IG_GRAPH_HOST=graph.instagram.com   # optional (or graph.facebook.com)
  GCS_BUCKET=<bucket for temporary HTTPS ingestion> (or pass --video-url)

CLI Entrypoint:
  python -m agents.instagram_publisher --dry-run
  python -m agents.instagram_publisher --video renders/file.mp4 --caption "..."
"""

import argparse
import json
import logging
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from agents.settings import env, env_bool

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [IG-PUBLISHER] %(levelname)s %(message)s",
)
log = logging.getLogger("instagram_publisher")

GRAPH_API_VERSION = "v22.0"
DEFAULT_GRAPH_HOST = "graph.instagram.com"


@dataclass
class InstagramPublishRecord:
    username: str
    media_id: str
    permalink: str
    status: str
    caption_preview: str
    published_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class InstagramPublisher:
    def __init__(self, dry_run: bool = False):
        self.dry_run = dry_run
        self.enabled = env_bool("INSTAGRAM_ENABLED", False)
        self.username = env("IG_USERNAME", "thealmightyanand_")
        self.ig_user_id = env("IG_USER_ID", "")
        self.access_token = env("IG_ACCESS_TOKEN", "")
        self.gcs_bucket = env("GCS_BUCKET", "")
        host = env("IG_GRAPH_HOST", DEFAULT_GRAPH_HOST).strip().rstrip("/")
        if host.startswith("https://"):
            host = host[len("https://"):]
        self.graph_host = host or DEFAULT_GRAPH_HOST
        self.graph_base_url = f"https://{self.graph_host}/{GRAPH_API_VERSION}"

    def _post_form(self, path: str, data: dict, timeout: int = 30) -> dict:
        url = f"{self.graph_base_url}/{path.lstrip('/')}"
        encoded = urllib.parse.urlencode(data).encode("utf-8")
        req = urllib.request.Request(url, data=encoded, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Meta Graph API POST {path} failed (HTTP {e.code}): {body or e.reason}") from e

    def _get_json(self, path: str, params: dict, timeout: int = 30) -> dict:
        qs = urllib.parse.urlencode(params)
        url = f"{self.graph_base_url}/{path.lstrip('/')}?{qs}"
        try:
            with urllib.request.urlopen(url, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Meta Graph API GET {path} failed (HTTP {e.code}): {body or e.reason}") from e

    def _remux_for_instagram(self, video_path: Path) -> Optional[Path]:
        """
        Fast stream-copy remux (no video re-encode) so raw Remotion MP4s match
        Meta's Graph API spec: AAC 128k/48kHz audio + moov atom at front (+faststart).
        Returns path to temp file, or None if ffmpeg is unavailable/fails.
        """
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            return None
        tmp_path = Path(tempfile.gettempdir()) / f"ig_remux_{int(time.time())}_{video_path.name}"
        cmd = [
            ffmpeg, "-y", "-i", str(video_path),
            "-c:v", "copy",
            "-c:a", "aac", "-b:a", "128k", "-ar", "48000",
            "-movflags", "+faststart",
            "-loglevel", "error",
            str(tmp_path),
        ]
        try:
            subprocess.run(cmd, check=True, timeout=60)
            if tmp_path.exists() and tmp_path.stat().st_size > 0:
                log.info(f"⚡ Stream-copy remuxed {video_path.name} for IG spec (AAC 128k + faststart)")
                return tmp_path
        except Exception as e:
            log.warning(f"IG remux skipped ({e}); using original MP4.")
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass
        return None

    def _upload_temp_to_gcs(self, video_path: Path) -> tuple[str, str]:
        """
        Uploads MP4 to GCS and returns (https_url, blob_name).
        Uses google-cloud-storage if installed; generates a 1-hour v4 signed URL
        so Meta can fetch the Reel without making the bucket permanently public.
        Supports both local service-account keys and GCE VM ADC via IAM signBlob.
        """
        if not self.gcs_bucket:
            raise RuntimeError("GCS_BUCKET is not set. Pass --video-url or configure GCS_BUCKET.")
        from datetime import timedelta
        import google.auth
        from google.auth.transport.requests import Request
        from google.cloud import storage

        creds, project = google.auth.default()
        if not creds.valid:
            creds.refresh(Request())
        client = storage.Client(credentials=creds, project=project)
        bucket = client.bucket(self.gcs_bucket)
        blob_name = f"ig_reels_tmp/{int(time.time())}_{video_path.name}"
        blob = bucket.blob(blob_name)
        blob.upload_from_filename(str(video_path), content_type="video/mp4")

        sign_kwargs = {"version": "v4", "expiration": timedelta(hours=1), "method": "GET"}
        if not hasattr(creds, "sign_bytes") and getattr(creds, "service_account_email", None):
            creds.refresh(Request())
            sign_kwargs["service_account_email"] = creds.service_account_email
            sign_kwargs["access_token"] = creds.token
        signed_url = blob.generate_signed_url(**sign_kwargs)
        return signed_url, blob_name

    def _delete_temp_gcs(self, blob_name: str):
        if not blob_name or not self.gcs_bucket:
            return
        try:
            from google.cloud import storage
            storage.Client().bucket(self.gcs_bucket).blob(blob_name).delete()
        except Exception as e:
            log.warning(f"Could not delete temp GCS blob {blob_name}: {e}")

    def _upload_resumable_to_meta(self, creation_id: str, video_path: Path, upload_uri: Optional[str] = None) -> dict:
        """
        Official Meta Resumable Upload for Instagram Reels (`rupload.facebook.com`).
        Uploads a local MP4 directly without needing GCS or a public HTTPS URL.
        """
        url = upload_uri or f"https://rupload.facebook.com/ig-api-upload/{GRAPH_API_VERSION}/{creation_id}"
        file_size = video_path.stat().st_size
        data = video_path.read_bytes()
        req = urllib.request.Request(
            url,
            data=data,
            method="POST",
            headers={
                "Authorization": f"OAuth {self.access_token}",
                "offset": "0",
                "file_size": str(file_size),
                "Content-Type": "application/octet-stream",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", errors="replace")
            except Exception:
                pass
            log.warning(f"rupload returned HTTP {e.code} ({body or e.reason}); checking container status...")
            return {"success": False, "http_code": e.code, "error": body or str(e)}

    def _wait_for_container(self, creation_id: str, timeout_s: int = 240) -> str:
        deadline = time.time() + timeout_s
        while time.time() < deadline:
            res = self._get_json(
                creation_id,
                {"fields": "status_code,status", "access_token": self.access_token},
            )
            code = str(res.get("status_code") or "").upper()
            if code == "FINISHED":
                return code
            if code in ("ERROR", "EXPIRED"):
                raise RuntimeError(f"Instagram container failed: {res}")
            log.info(f"Waiting for IG container {creation_id} (status={code or 'IN_PROGRESS'})...")
            time.sleep(5)
        raise TimeoutError(f"Instagram container {creation_id} did not finish within {timeout_s}s.")

    def publish_reel(
        self,
        video_path: Optional[Path],
        caption: str,
        video_url: Optional[str] = None,
        share_to_feed: bool = True,
    ) -> InstagramPublishRecord:
        if self.dry_run:
            return self.publish_dry_run(caption)

        if not self.enabled:
            raise RuntimeError("INSTAGRAM_ENABLED is false in .env.")
        if not self.ig_user_id or not self.access_token:
            raise RuntimeError(
                "Missing IG_USER_ID or IG_ACCESS_TOKEN in .env. "
                "Complete official Meta Graph API OAuth setup first (no password login)."
            )

        temp_blob = ""
        remux_path: Optional[Path] = None
        try:
            if not video_url and (not video_path or not Path(video_path).exists()):
                raise FileNotFoundError(f"Reel video not found: {video_path}")

            upload_path = Path(video_path) if video_path else None
            if upload_path and not video_url:
                remux_path = self._remux_for_instagram(upload_path)
                if remux_path:
                    upload_path = remux_path

            use_resumable = not video_url and not self.gcs_bucket and self.graph_host == "graph.facebook.com"
            container_payload = {
                "media_type": "REELS",
                "caption": caption,
                "share_to_feed": "true" if share_to_feed else "false",
                "access_token": self.access_token,
            }

            if use_resumable:
                vp = upload_path
                log.info(f"📤 Creating resumable IG Reels container for @{self.username} ({vp.name}, {vp.stat().st_size / (1024*1024):.1f} MB)...")
                container_payload["upload_type"] = "resumable"
                container = self._post_form(f"{self.ig_user_id}/media", container_payload)
                creation_id = str(container.get("id") or "")
                if not creation_id:
                    raise RuntimeError(f"Meta API did not return a container id: {container}")
                upload_uri = container.get("uri")
                log.info(f"⬆️ Uploading video bytes directly to Meta rupload (container {creation_id})...")
                upload_res = self._upload_resumable_to_meta(creation_id, vp, upload_uri=upload_uri)
                if not upload_res.get("success", True):
                    status = self._get_json(
                        creation_id,
                        {"fields": "status_code,status", "access_token": self.access_token},
                    )
                    code = str(status.get("status_code") or "").upper()
                    if code not in ("FINISHED", "IN_PROGRESS"):
                        raise RuntimeError(f"Meta resumable upload failed: {upload_res} (container={status})")
                    log.info(f"Container {creation_id} accepted bytes (status={code}); continuing to publish...")
            else:
                if not video_url:
                    log.info(f"☁️ Uploading {upload_path.name} temporarily to GCS for Meta ingestion...")
                    video_url, temp_blob = self._upload_temp_to_gcs(upload_path)
                container_payload["video_url"] = video_url
                log.info(f"📤 Creating official IG Reels container for @{self.username}...")
                container = self._post_form(f"{self.ig_user_id}/media", container_payload)
                creation_id = str(container.get("id") or "")
                if not creation_id:
                    raise RuntimeError(f"Meta API did not return a container id: {container}")

            self._wait_for_container(creation_id)

            published = self._post_form(
                f"{self.ig_user_id}/media_publish",
                {"creation_id": creation_id, "access_token": self.access_token},
            )
            media_id = str(published.get("id") or "")
            permalink = ""
            if media_id:
                try:
                    info = self._get_json(
                        media_id,
                        {"fields": "permalink", "access_token": self.access_token},
                    )
                    permalink = str(info.get("permalink") or "")
                except Exception:
                    permalink = ""

            log.info(f"✅ Published Reel to @{self.username}: {permalink or media_id}")
            return InstagramPublishRecord(
                username=self.username,
                media_id=media_id,
                permalink=permalink,
                status="PUBLISHED",
                caption_preview=caption[:80],
            )
        finally:
            if temp_blob:
                self._delete_temp_gcs(temp_blob)
            if remux_path:
                try:
                    remux_path.unlink(missing_ok=True)
                except Exception:
                    pass

    def publish_dry_run(self, caption: str = "") -> InstagramPublishRecord:
        log.info(f"[DRY-RUN] Would publish Reel to @{self.username} via official Meta API {self.graph_base_url}")
        return InstagramPublishRecord(
            username=self.username,
            media_id="mock_ig_media_id",
            permalink=f"https://www.instagram.com/{self.username}/",
            status="DRY_RUN",
            caption_preview=caption[:80],
        )


def main():
    parser = argparse.ArgumentParser(description="Official Meta Instagram Graph API Reels Publisher")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--video", type=str, default=None, help="Local 9:16 MP4 path")
    parser.add_argument("--video-url", type=str, default=None, help="Public HTTPS MP4 URL")
    parser.add_argument("--caption", type=str, default="Almighty Anand #Shorts #Reels")
    args = parser.parse_args()

    pub = InstagramPublisher(dry_run=args.dry_run)
    rec = pub.publish_reel(
        video_path=Path(args.video) if args.video else None,
        caption=args.caption,
        video_url=args.video_url,
    )
    print(json.dumps(rec.__dict__, indent=2))


if __name__ == "__main__":
    main()
