from __future__ import annotations

from urllib.parse import urlparse
from .models import Platform

YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
}

TIKTOK_HOSTS = {
    "tiktok.com",
    "www.tiktok.com",
    "m.tiktok.com",
    "vm.tiktok.com",
    "vt.tiktok.com",
}

INSTAGRAM_HOSTS = {
    "instagram.com",
    "www.instagram.com",
    "m.instagram.com",
    "instagr.am",
    "www.instagr.am",
}

ALLOWED_THUMBNAIL_SUFFIXES = (
    "ytimg.com",
    "ggpht.com",
    "googleusercontent.com",
    "tiktokcdn.com",
    "tiktokcdn-us.com",
    "tiktokcdn-eu.com",
    "tiktokcdn-in.com",
    "muscdn.com",
    "ibytedtos.com",
    "byteoversea.com",
    "cdninstagram.com",
    "fbcdn.net",
    "instagram.com",
)


def _normalize_host(url: str) -> tuple[str, str]:
    parsed = urlparse(url.strip())
    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").lower().rstrip(".")
    return scheme, host


def detect_platform(url: str) -> Platform:
    scheme, host = _normalize_host(url)
    if scheme not in ("http", "https") or not host:
        return "unknown"

    if host in YOUTUBE_HOSTS or host.endswith(".youtube.com"):
        return "youtube"
    if host in TIKTOK_HOSTS or host.endswith(".tiktok.com"):
        return "tiktok"
    if host in INSTAGRAM_HOSTS or host.endswith(".instagram.com"):
        return "instagram"
    return "unknown"


def is_allowed_media_url(url: str) -> bool:
    return detect_platform(url) != "unknown"


def is_allowed_thumbnail_url(url: str) -> bool:
    scheme, host = _normalize_host(url)
    if scheme not in ("http", "https") or not host:
        return False
    return any(
        host == suffix or host.endswith(f".{suffix}")
        for suffix in ALLOWED_THUMBNAIL_SUFFIXES
    )
