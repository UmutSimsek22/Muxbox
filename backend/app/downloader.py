from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from typing import Optional

import httpx
import yt_dlp

from .models import DownloadItemSpec, DownloadRequest
from .platform_detector import is_allowed_media_url, is_allowed_thumbnail_url

MEDIA_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}


def get_ffmpeg_path() -> Optional[str]:
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def sanitize_filename(name: str, fallback: str = "muxbox_media") -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name or "").strip(" ._")
    cleaned = re.sub(r"\s+", " ", cleaned)
    if not cleaned:
        return fallback
    return cleaned[:90]


def _guess_image_ext(content_type: str, url: str) -> str:
    ct = (content_type or "").lower()
    if "png" in ct:
        return ".png"
    if "webp" in ct:
        return ".webp"
    if "jpeg" in ct or "jpg" in ct:
        return ".jpg"
    clean_path = url.split("?")[0].lower()
    for ext in (".png", ".webp", ".jpeg", ".jpg"):
        if clean_path.endswith(ext):
            return ".jpg" if ext == ".jpeg" else ext
    return ".jpg"


def _download_direct_file(url: str, dest_dir: Path, base_name: str, expected_ext: Optional[str] = None) -> Path:
    with httpx.Client(follow_redirects=True, timeout=45.0, headers=MEDIA_HEADERS) as client:
        resp = client.get(url)
        resp.raise_for_status()
        ext = expected_ext or _guess_image_ext(resp.headers.get("content-type", ""), url)
        out_path = dest_dir / f"{base_name}{ext}"
        out_path.write_bytes(resp.content)
        return out_path


def _build_mp4_format_selector(height: Optional[int]) -> str:
    """Prefer universally playable H.264 (avc1) + AAC (mp4a) over AV1/VP9."""
    if height:
        return (
            f"bestvideo[height<={height}][vcodec^=avc1]+bestaudio[acodec^=mp4a]/"
            f"bestvideo[height<={height}][vcodec^=avc1]+bestaudio/"
            f"bestvideo[height<={height}][ext=mp4]+bestaudio[ext=m4a]/"
            f"bestvideo[height<={height}]+bestaudio/"
            f"best[height<={height}][ext=mp4]/best[height<={height}]/best"
        )
    return (
        "bestvideo[vcodec^=avc1]+bestaudio[acodec^=mp4a]/"
        "bestvideo[vcodec^=avc1]+bestaudio/"
        "bestvideo[ext=mp4]+bestaudio[ext=m4a]/"
        "bestvideo+bestaudio/best"
    )


def _probe_video_codec(file_path: Path, ffmpeg_path: Optional[str]) -> Optional[str]:
    if not ffmpeg_path:
        return None
    proc = subprocess.run(
        [ffmpeg_path, "-i", str(file_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    match = re.search(r"Stream #\d+:\d+.*?Video:\s*([a-zA-Z0-9_]+)", proc.stderr)
    return match.group(1).lower() if match else None


def _ensure_h264_mp4(file_path: Path, ffmpeg_path: Optional[str]) -> Path:
    """Transcode non-H.264 (e.g., AV1/VP9/HEVC) MP4 files to H.264 + AAC for universal playback."""
    if not ffmpeg_path:
        return file_path
    codec = _probe_video_codec(file_path, ffmpeg_path)
    if codec in (None, "h264"):
        return file_path

    transcoded = file_path.with_name(f"{file_path.stem}_h264.mp4")
    proc = subprocess.run(
        [
            ffmpeg_path,
            "-y",
            "-i",
            str(file_path),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-crf",
            "20",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            str(transcoded),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode == 0 and transcoded.is_file() and transcoded.stat().st_size > 0:
        file_path.unlink(missing_ok=True)
        transcoded.rename(file_path)
    else:
        transcoded.unlink(missing_ok=True)
    return file_path


def _download_single_item(
    spec: DownloadItemSpec,
    parent_url: str,
    dest_dir: Path,
    ffmpeg_path: Optional[str],
) -> Path:
    safe_base = sanitize_filename(spec.title or f"media_{spec.index}", fallback=f"media_{spec.index}")
    # Ensure uniqueness within batch directory
    safe_base = f"{spec.index:02d}_{safe_base}"

    if spec.format == "image":
        target_url = spec.media_url if spec.kind == "image" else (spec.thumbnail_raw or spec.media_url)
        if not target_url or not (is_allowed_thumbnail_url(target_url) or is_allowed_media_url(target_url)):
            raise ValueError("Görsel indirme adresi geçersiz veya erişilemiyor.")
        return _download_direct_file(target_url, dest_dir, safe_base)

    # Video or MP3
    source_target = spec.media_url if (spec.media_url and spec.media_url.startswith("http")) else parent_url

    # Direct CDN MP4 (e.g. from gallery-dl Instagram carousel video)
    is_direct_cdn_video = (
        spec.media_url
        and not is_allowed_media_url(spec.media_url)
        and is_allowed_thumbnail_url(spec.media_url)
    )

    if is_direct_cdn_video and spec.format == "mp4":
        return _download_direct_file(spec.media_url, dest_dir, safe_base, expected_ext=".mp4")

    if not ffmpeg_path and spec.format == "mp3":
        raise RuntimeError("MP3 dönüştürme için ffmpeg bulunamadı.")

    outtmpl = str(dest_dir / f"{safe_base}.%(ext)s")
    ydl_opts: dict = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "outtmpl": outtmpl,
        "restrictfilenames": False,
    }
    if ffmpeg_path:
        ydl_opts["ffmpeg_location"] = ffmpeg_path

    if spec.format == "mp3":
        bitrate = "192"
        if spec.quality:
            digits = re.sub(r"[^0-9]", "", spec.quality)
            if digits in {"128", "192", "256", "320"}:
                bitrate = digits
        ydl_opts["format"] = "bestaudio/best"
        ydl_opts["postprocessors"] = [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": bitrate,
            }
        ]
    else:
        # MP4 with selected resolution ceiling, preferring H.264 (avc1) + AAC
        height: Optional[int] = None
        if spec.quality:
            digits = re.sub(r"[^0-9]", "", spec.quality)
            if digits.isdigit():
                height = int(digits)

        ydl_opts["format"] = _build_mp4_format_selector(height)
        ydl_opts["merge_output_format"] = "mp4"

    before_files = set(dest_dir.iterdir())
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        ydl.download([source_target])
    after_files = [p for p in dest_dir.iterdir() if p not in before_files and p.is_file()]

    if not after_files:
        raise RuntimeError(f"Öğe #{spec.index} indirilemedi.")

    # Prefer expected extension if multiple artifacts briefly exist
    preferred_ext = ".mp3" if spec.format == "mp3" else ".mp4"
    chosen = after_files[0]
    for f in after_files:
        if f.suffix.lower() == preferred_ext:
            chosen = f
            break

    if spec.format == "mp4":
        chosen = _ensure_h264_mp4(chosen, ffmpeg_path)
    return chosen


def execute_download(req: DownloadRequest) -> tuple[Path, str, Path]:
    """
    Downloads requested items into a temp directory.
    Returns (file_path_to_serve, download_filename, temp_dir_to_cleanup).
    """
    if not is_allowed_media_url(req.url):
        raise ValueError("Geçersiz veya desteklenmeyen kaynak URL.")

    temp_dir = Path(tempfile.mkdtemp(prefix="muxbox_"))
    ffmpeg_path = get_ffmpeg_path()
    downloaded_files: list[Path] = []

    try:
        for spec in req.items:
            file_path = _download_single_item(spec, req.url, temp_dir, ffmpeg_path)
            downloaded_files.append(file_path)

        if len(downloaded_files) == 1:
            single = downloaded_files[0]
            # Strip leading index prefix for single-file downloads
            clean_name = re.sub(r"^\d+_", "", single.name)
            return single, clean_name, temp_dir

        zip_base = sanitize_filename(req.title or f"muxbox_{req.platform}", fallback="muxbox_bundle")
        zip_name = f"{zip_base}.zip"
        zip_path = temp_dir / zip_name
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for file_path in downloaded_files:
                zf.write(file_path, arcname=file_path.name)
        return zip_path, zip_name, temp_dir
    except Exception:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise
