import type { DownloadRequest, InspectResponse } from "../types";
import {
  type FileSystemDirectoryHandleLike,
  type FileSystemFileHandleLike,
  pickSaveFileHandle,
  sanitizeSuggestedName,
  supportsSaveFilePicker,
  triggerBrowserDownload,
  writeBlobToDirectory,
  writeBlobToHandle,
} from "./fileSave";

export async function checkHealth(): Promise<{ status: string; ffmpeg: boolean }> {
  const res = await fetch("/api/health");
  if (!res.ok) {
    throw new Error("Backend sunucusuna ulaşılamıyor.");
  }
  return res.json();
}

export async function inspectMediaUrl(url: string): Promise<InspectResponse> {
  const res = await fetch("/api/inspect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });

  if (!res.ok) {
    let detail =
      res.status >= 500
        ? "Yerel backend sunucusuna (port 8000) ulaşılamıyor. Backend terminalinin çalıştığından emin olun."
        : "Bağlantı incelenirken bir hata oluştu.";
    try {
      const err = await res.json();
      if (err?.detail) detail = err.detail;
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }

  return res.json();
}

function parseFilenameFromHeader(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;

  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      // fall through
    }
  }

  const asciiMatch = disposition.match(/filename="([^"]+)"/i);
  if (asciiMatch?.[1]) {
    return asciiMatch[1];
  }

  return fallback;
}

function guessSuggestedFile(payload: DownloadRequest): { name: string; ext: string } {
  const baseTitle =
    payload.items.length === 1
      ? payload.items[0].title || payload.title || "muxbox_media"
      : payload.title || `muxbox_${payload.platform}`;

  if (payload.items.length > 1) {
    return { name: sanitizeSuggestedName(baseTitle, ".zip"), ext: ".zip" };
  }

  const fmt = payload.items[0]?.format ?? "mp4";
  const ext = fmt === "mp3" ? ".mp3" : fmt === "image" ? ".jpg" : ".mp4";
  return { name: sanitizeSuggestedName(baseTitle, ext), ext };
}

export interface DownloadOptions {
  saveDirectory: FileSystemDirectoryHandleLike | null;
  askLocation: boolean;
}

export async function downloadMedia(
  payload: DownloadRequest,
  options: DownloadOptions = { saveDirectory: null, askLocation: true }
): Promise<{ filename: string; locationLabel: string } | null> {
  // Open native "Save As" picker IMMEDIATELY while the click user-gesture is active
  let preselectedFileHandle: FileSystemFileHandleLike | null = null;
  if (!options.saveDirectory && options.askLocation && supportsSaveFilePicker()) {
    const suggested = guessSuggestedFile(payload);
    try {
      preselectedFileHandle = await pickSaveFileHandle(suggested.name, suggested.ext);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // User cancelled the Save As dialog
        return null;
      }
      throw err;
    }
  }

  const res = await fetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let detail = "İndirme sırasında bir hata oluştu.";
    try {
      const err = await res.json();
      if (err?.detail) detail = err.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }

  const blob = await res.blob();
  const fallbackName = payload.items.length > 1 ? "muxbox_bundle.zip" : "muxbox_media";
  const serverFilename = parseFilenameFromHeader(
    res.headers.get("Content-Disposition"),
    fallbackName
  );

  // 1. User picked a specific file path via Save As dialog
  if (preselectedFileHandle) {
    await writeBlobToHandle(preselectedFileHandle, blob);
    return {
      filename: preselectedFileHandle.name,
      locationLabel: "seçtiğin konuma",
    };
  }

  // 2. User configured a default save folder via Directory Picker
  if (options.saveDirectory) {
    const savedName = await writeBlobToDirectory(
      options.saveDirectory,
      serverFilename,
      blob
    );
    return {
      filename: savedName,
      locationLabel: `"${options.saveDirectory.name}" klasörüne`,
    };
  }

  // 3. Fallback to standard browser download
  triggerBrowserDownload(blob, serverFilename);
  return {
    filename: serverFilename,
    locationLabel: "tarayıcı indirmelerine",
  };
}
