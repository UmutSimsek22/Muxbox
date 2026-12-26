import type { ActiveTheme, Platform } from "../types";

export function detectPlatformFromUrl(rawUrl: string): Platform {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "unknown";

  let parsed: URL;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withScheme);
  } catch {
    return "unknown";
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (
    host === "youtube.com" ||
    host === "youtu.be" ||
    host === "www.youtu.be" ||
    host.endsWith(".youtube.com")
  ) {
    return "youtube";
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return "tiktok";
  }
  if (
    host === "instagram.com" ||
    host === "instagr.am" ||
    host === "www.instagr.am" ||
    host.endsWith(".instagram.com")
  ) {
    return "instagram";
  }

  return "unknown";
}

export function platformToTheme(platform: Platform): ActiveTheme {
  return platform === "unknown" ? "neutral" : platform;
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || seconds < 0 || !Number.isFinite(seconds)) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
