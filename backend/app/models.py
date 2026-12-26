from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

Platform = Literal["youtube", "tiktok", "instagram", "unknown"]
MediaKind = Literal["video", "image"]
DownloadFormat = Literal["mp4", "mp3", "image"]


class MediaItem(BaseModel):
    id: str
    index: int
    kind: MediaKind
    title: str
    thumbnail: Optional[str] = None
    thumbnail_raw: Optional[str] = None
    media_url: str
    source_url: str
    duration: Optional[int] = None
    width: Optional[int] = None
    height: Optional[int] = None
    available_formats: list[DownloadFormat] = Field(default_factory=list)
    resolutions: list[int] = Field(default_factory=list)
    audio_bitrates: list[int] = Field(default_factory=lambda: [320, 192, 128])


class InspectRequest(BaseModel):
    url: str = Field(..., min_length=5, max_length=2048)


class InspectResponse(BaseModel):
    platform: Platform
    url: str
    title: str
    author: Optional[str] = None
    thumbnail: Optional[str] = None
    is_carousel: bool = False
    items: list[MediaItem] = Field(default_factory=list)


class DownloadItemSpec(BaseModel):
    id: str
    index: int = 1
    kind: MediaKind = "video"
    format: DownloadFormat = "mp4"
    quality: Optional[str] = None
    media_url: Optional[str] = None
    thumbnail_raw: Optional[str] = None
    title: Optional[str] = None


class DownloadRequest(BaseModel):
    url: str = Field(..., min_length=5, max_length=2048)
    platform: Platform = "unknown"
    title: Optional[str] = None
    items: list[DownloadItemSpec] = Field(..., min_length=1)
