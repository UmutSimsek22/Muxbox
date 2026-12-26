from __future__ import annotations

import json
import subprocess
import sys
from typing import Any, Optional
from urllib.parse import quote

import yt_dlp

from .models import DownloadFormat, InspectResponse, MediaItem, Platform
from .platform_detector import detect_platform, is_allowed_media_url

IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp", "heic", "avif"}
VIDEO_EXTENSIONS = {"mp4", "webm", "mov", "mkv", "m4v"}


def _proxy_thumb(raw_url: Optional[str]) -> Optional[str]:
    if not raw_url:
        return None
    return f"/api/thumbnail?url={quote(raw_url, safe='')}"


def _extract_resolutions(info: dict[str, Any]) -> list[int]:
    heights: set[int] = set()
    for fmt in info.get("formats") or []:
        if not isinstance(fmt, dict):
            continue
        vcodec = fmt.get("vcodec")
        height = fmt.get("height")
        if vcodec and vcodec != "none" and isinstance(height, int) and height >= 144:
            heights.add(height)

    if not heights and isinstance(info.get("height"), int) and info["height"] >= 144:
        heights.add(info["height"])

    # Normalize noisy non-standard heights only when standard ones are present,
    # while keeping exact descending order.
    sorted_heights = sorted(heights, reverse=True)
    return sorted_heights[:8] if sorted_heights else [1080, 720, 480, 360]


def _pick_best_thumbnail(info: dict[str, Any]) -> Optional[str]:
    thumb = info.get("thumbnail")
    if isinstance(thumb, str) and thumb.startswith("http"):
        return thumb
    thumbs = info.get("thumbnails") or []
    for candidate in reversed(thumbs):
        if isinstance(candidate, dict):
            u = candidate.get("url")
            if isinstance(u, str) and u.startswith("http"):
                return u
    return None


def _run_gallery_dl_json(url: str) -> list[dict[str, Any]]:
    """Run gallery-dl --dump-json to inspect Instagram/TikTok mixed carousels & images."""
    try:
        proc = subprocess.run(
            [sys.executable, "-m", "gallery_dl", "--dump-json", "--no-download", url],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
    except Exception:
        return []

    if proc.returncode != 0 or not proc.stdout.strip():
        return []

    try:
        parsed = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return []

    if not isinstance(parsed, list):
        return []

    items: list[dict[str, Any]] = []
    for entry in parsed:
        # gallery-dl --dump-json emits [2, metadata] for directories and [3, url, metadata] for files
        if isinstance(entry, list) and len(entry) >= 3 and entry[0] == 3:
            media_url = entry[1]
            meta = entry[2] if isinstance(entry[2], dict) else {}
            if isinstance(media_url, str) and media_url.startswith("http"):
                items.append({"url": media_url, "meta": meta})
    return items


def _build_items_from_gallery_dl(
    url: str, platform: Platform, raw_entries: list[dict[str, Any]]
) -> Optional[InspectResponse]:
    if not raw_entries:
        return None

    media_items: list[MediaItem] = []
    post_title = ""
    author: Optional[str] = None
    first_thumb: Optional[str] = None

    for idx, entry in enumerate(raw_entries, start=1):
        media_url = entry["url"]
        meta = entry["meta"]
        ext = str(meta.get("extension") or "").lower().lstrip(".")
        if not ext:
            path_part = media_url.split("?")[0].lower()
            ext = path_part.rsplit(".", 1)[-1] if "." in path_part else ""

        is_video = ext in VIDEO_EXTENSIONS or meta.get("video_url") is not None
        kind = "video" if is_video else "image"

        if not post_title:
            desc = meta.get("description") or meta.get("title") or ""
            post_title = (desc.strip().splitlines()[0][:90]) if desc.strip() else f"{platform.capitalize()} Gönderisi"
        if not author:
            author = meta.get("username") or meta.get("fullname") or meta.get("author")

        thumb_raw = (
            meta.get("display_url")
            or meta.get("thumbnail_url")
            or (media_url if kind == "image" else None)
        )
        if not first_thumb and thumb_raw:
            first_thumb = thumb_raw

        formats: list[DownloadFormat] = ["mp4", "mp3", "image"] if (kind == "video" and thumb_raw) else (["mp4", "mp3"] if kind == "video" else ["image"])
        height = meta.get("height") if isinstance(meta.get("height"), int) else None
        width = meta.get("width") if isinstance(meta.get("width"), int) else None
        resolutions = [height] if (kind == "video" and height and height >= 144) else ([1080, 720] if kind == "video" else [])

        media_items.append(
            MediaItem(
                id=f"item-{idx}",
                index=idx,
                kind=kind,
                title=f"{post_title} (#{idx})" if len(raw_entries) > 1 else post_title,
                thumbnail=_proxy_thumb(thumb_raw),
                thumbnail_raw=thumb_raw,
                media_url=media_url,
                source_url=url,
                width=width,
                height=height,
                available_formats=formats,
                resolutions=resolutions,
            )
        )

    return InspectResponse(
        platform=platform,
        url=url,
        title=post_title or f"{platform.capitalize()} Medya",
        author=author,
        thumbnail=_proxy_thumb(first_thumb),
        is_carousel=len(media_items) > 1,
        items=media_items,
    )


def _extract_with_ytdlp(url: str) -> dict[str, Any]:
    ydl_opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "skip_download": True,
        "noplaylist": True,
        "extract_flat": False,
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)
        if not isinstance(info, dict):
            raise ValueError("Medya bilgisi alınamadı.")
        return info


def inspect_url(url: str) -> InspectResponse:
    clean_url = url.strip()
    if not is_allowed_media_url(clean_url):
        raise ValueError(
            "Desteklenmeyen bağlantı. Lütfen geçerli bir YouTube, TikTok veya Instagram bağlantısı girin."
        )

    platform = detect_platform(clean_url)

    # For Instagram posts (/p/), gallery-dl is much better at mixed photo+video carousels
    if platform == "instagram" and "/p/" in clean_url:
        gdl_entries = _run_gallery_dl_json(clean_url)
        gdl_result = _build_items_from_gallery_dl(clean_url, platform, gdl_entries)
        if gdl_result and gdl_result.items:
            return gdl_result

    try:
        info = _extract_with_ytdlp(clean_url)
    except Exception as ytdlp_err:
        # Fallback to gallery-dl (e.g., Instagram photo-only posts or TikTok photo slideshows)
        if platform in ("instagram", "tiktok"):
            gdl_entries = _run_gallery_dl_json(clean_url)
            gdl_result = _build_items_from_gallery_dl(clean_url, platform, gdl_entries)
            if gdl_result and gdl_result.items:
                return gdl_result
        raise ValueError(f"Bağlantı incelenemedi: {ytdlp_err}") from ytdlp_err

    entries = info.get("entries")
    if isinstance(entries, list) and entries:
        media_items: list[MediaItem] = []
        post_title = str(info.get("title") or f"{platform.capitalize()} Gönderisi")
        author = info.get("uploader") or info.get("channel") or info.get("creator")
        first_thumb: Optional[str] = None

        for idx, entry in enumerate(entries, start=1):
            if not isinstance(entry, dict):
                continue
            thumb_raw = _pick_best_thumbnail(entry)
            if not first_thumb and thumb_raw:
                first_thumb = thumb_raw
            resolutions = _extract_resolutions(entry)
            item_title = str(entry.get("title") or f"{post_title} (#{idx})")
            formats: list[DownloadFormat] = ["mp4", "mp3", "image"] if thumb_raw else ["mp4", "mp3"]
            media_items.append(
                MediaItem(
                    id=f"item-{idx}",
                    index=idx,
                    kind="video",
                    title=item_title,
                    thumbnail=_proxy_thumb(thumb_raw),
                    thumbnail_raw=thumb_raw,
                    media_url=str(entry.get("webpage_url") or entry.get("url") or clean_url),
                    source_url=clean_url,
                    duration=int(entry["duration"]) if isinstance(entry.get("duration"), (int, float)) else None,
                    width=entry.get("width") if isinstance(entry.get("width"), int) else None,
                    height=entry.get("height") if isinstance(entry.get("height"), int) else None,
                    available_formats=formats,
                    resolutions=resolutions,
                )
            )

        if media_items:
            return InspectResponse(
                platform=platform,
                url=clean_url,
                title=post_title,
                author=author,
                thumbnail=_proxy_thumb(first_thumb),
                is_carousel=len(media_items) > 1,
                items=media_items,
            )

    # Single video item
    thumb_raw = _pick_best_thumbnail(info)
    title = str(info.get("title") or f"{platform.capitalize()} Videosu")
    author = info.get("uploader") or info.get("channel") or info.get("creator")
    resolutions = _extract_resolutions(info)
    duration = int(info["duration"]) if isinstance(info.get("duration"), (int, float)) else None
    formats: list[DownloadFormat] = ["mp4", "mp3", "image"] if thumb_raw else ["mp4", "mp3"]

    item = MediaItem(
        id="item-1",
        index=1,
        kind="video",
        title=title,
        thumbnail=_proxy_thumb(thumb_raw),
        thumbnail_raw=thumb_raw,
        media_url=clean_url,
        source_url=clean_url,
        duration=duration,
        width=info.get("width") if isinstance(info.get("width"), int) else None,
        height=info.get("height") if isinstance(info.get("height"), int) else None,
        available_formats=formats,
        resolutions=resolutions,
    )

    return InspectResponse(
        platform=platform,
        url=clean_url,
        title=title,
        author=author,
        thumbnail=_proxy_thumb(thumb_raw),
        is_carousel=False,
        items=[item],
    )
