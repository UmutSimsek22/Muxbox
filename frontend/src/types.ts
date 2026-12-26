export type Platform = "youtube" | "tiktok" | "instagram" | "unknown";
export type ActiveTheme = "neutral" | "youtube" | "tiktok" | "instagram";
export type MediaKind = "video" | "image";
export type DownloadFormat = "mp4" | "mp3" | "image";

export interface MediaItem {
  id: string;
  index: number;
  kind: MediaKind;
  title: string;
  thumbnail: string | null;
  thumbnail_raw: string | null;
  media_url: string;
  source_url: string;
  duration: number | null;
  width: number | null;
  height: number | null;
  available_formats: DownloadFormat[];
  resolutions: number[];
  audio_bitrates: number[];
}

export interface InspectResponse {
  platform: Platform;
  url: string;
  title: string;
  author: string | null;
  thumbnail: string | null;
  is_carousel: boolean;
  items: MediaItem[];
}

export interface ItemSelection {
  selected: boolean;
  format: DownloadFormat;
  quality: string;
}

export interface DownloadItemSpec {
  id: string;
  index: number;
  kind: MediaKind;
  format: DownloadFormat;
  quality: string | null;
  media_url: string | null;
  thumbnail_raw: string | null;
  title: string | null;
}

export interface DownloadRequest {
  url: string;
  platform: Platform;
  title: string | null;
  items: DownloadItemSpec[];
}
