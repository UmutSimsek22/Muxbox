from __future__ import annotations

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.downloader import _build_mp4_format_selector
from app.main import app
from app.platform_detector import (
    detect_platform,
    is_allowed_media_url,
    is_allowed_thumbnail_url,
)

client = TestClient(app)


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtube"),
        ("https://youtu.be/dQw4w9WgXcQ", "youtube"),
        ("https://youtube.com/shorts/abc12345", "youtube"),
        ("https://www.tiktok.com/@user/video/71234567890", "tiktok"),
        ("https://vm.tiktok.com/ZM8abc123/", "tiktok"),
        ("https://www.instagram.com/reel/Cxyz12345/", "instagram"),
        ("https://instagram.com/p/Cabc98765/", "instagram"),
        ("https://example.com/video.mp4", "unknown"),
        ("file:///etc/passwd", "unknown"),
        ("http://127.0.0.1:8000/api/health", "unknown"),
        ("not-a-url", "unknown"),
    ],
)
def test_detect_platform(url: str, expected: str) -> None:
    assert detect_platform(url) == expected
    assert is_allowed_media_url(url) == (expected != "unknown")


def test_thumbnail_ssrf_guard() -> None:
    assert is_allowed_thumbnail_url("https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg")
    assert is_allowed_thumbnail_url("https://scontent.cdninstagram.com/v/t51.2885-15/img.jpg")
    assert not is_allowed_thumbnail_url("http://127.0.0.1:8000/secret")
    assert not is_allowed_thumbnail_url("http://169.254.169.254/latest/meta-data/")
    assert not is_allowed_thumbnail_url("https://evil.example.com/img.jpg")


def test_health_endpoint() -> None:
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["ffmpeg"] is True


def test_inspect_rejects_unsupported_url() -> None:
    resp = client.post("/api/inspect", json={"url": "https://example.com/watch?v=1"})
    assert resp.status_code == 400


def test_thumbnail_endpoint_rejects_disallowed_host() -> None:
    resp = client.get("/api/thumbnail", params={"url": "http://127.0.0.1:8000/api/health"})
    assert resp.status_code == 400


def test_inspect_youtube_single_video_mocked() -> None:
    fake_info = {
        "title": "Sample YouTube Video",
        "uploader": "Muxbox Channel",
        "duration": 185,
        "thumbnail": "https://i.ytimg.com/vi/abc123/maxresdefault.jpg",
        "formats": [
            {"vcodec": "avc1", "height": 1080},
            {"vcodec": "avc1", "height": 720},
            {"vcodec": "avc1", "height": 480},
            {"vcodec": "none", "height": None},
        ],
    }

    with patch("app.extractors._extract_with_ytdlp", return_value=fake_info):
        resp = client.post(
            "/api/inspect",
            json={"url": "https://www.youtube.com/watch?v=abc123"},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["platform"] == "youtube"
    assert data["is_carousel"] is False
    assert len(data["items"]) == 1
    item = data["items"][0]
    assert item["resolutions"] == [1080, 720, 480]
    assert item["available_formats"] == ["mp4", "mp3", "image"]
    assert item["thumbnail"].startswith("/api/thumbnail?url=")


def test_inspect_instagram_mixed_carousel_mocked() -> None:
    fake_gdl = [
        {
            "url": "https://scontent.cdninstagram.com/v/photo1.jpg",
            "meta": {
                "extension": "jpg",
                "description": "Karma Instagram Gönderisi",
                "username": "testuser",
                "width": 1080,
                "height": 1350,
            },
        },
        {
            "url": "https://scontent.cdninstagram.com/v/video2.mp4",
            "meta": {
                "extension": "mp4",
                "display_url": "https://scontent.cdninstagram.com/v/thumb2.jpg",
                "description": "Karma Instagram Gönderisi",
                "username": "testuser",
                "width": 1080,
                "height": 1920,
            },
        },
    ]

    with patch("app.extractors._run_gallery_dl_json", return_value=fake_gdl):
        resp = client.post(
            "/api/inspect",
            json={"url": "https://www.instagram.com/p/Cmixed12345/"},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["platform"] == "instagram"
    assert data["is_carousel"] is True
    assert len(data["items"]) == 2
    assert data["items"][0]["kind"] == "image"
    assert data["items"][0]["available_formats"] == ["image"]
    assert data["items"][1]["kind"] == "video"
    assert data["items"][1]["available_formats"] == ["mp4", "mp3", "image"]


def test_mp4_format_selector_prefers_h264_avc1() -> None:
    selector_1080 = _build_mp4_format_selector(1080)
    assert selector_1080.startswith("bestvideo[height<=1080][vcodec^=avc1]+bestaudio[acodec^=mp4a]/")

    selector_best = _build_mp4_format_selector(None)
    assert selector_best.startswith("bestvideo[vcodec^=avc1]+bestaudio[acodec^=mp4a]/")

