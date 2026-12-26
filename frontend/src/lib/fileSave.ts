export interface FileSystemWritableFileStreamLike {
  write(data: Blob | ArrayBuffer | Uint8Array | string): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  name: string;
  createWritable(): Promise<FileSystemWritableFileStreamLike>;
}

export interface FileSystemDirectoryHandleLike {
  name: string;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<FileSystemFileHandleLike>;
}

interface SaveFilePickerOptions {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

interface FilePickerWindow extends Window {
  showSaveFilePicker?: (
    options?: SaveFilePickerOptions
  ) => Promise<FileSystemFileHandleLike>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandleLike>;
}

export function supportsSaveFilePicker(): boolean {
  return typeof (window as FilePickerWindow).showSaveFilePicker === "function";
}

export function supportsDirectoryPicker(): boolean {
  return typeof (window as FilePickerWindow).showDirectoryPicker === "function";
}

export function sanitizeSuggestedName(raw: string, ext: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 80);
  const base = cleaned || "muxbox_media";
  return base.toLowerCase().endsWith(ext.toLowerCase()) ? base : `${base}${ext}`;
}

function getFilePickerTypes(ext: string): SaveFilePickerOptions["types"] {
  switch (ext.toLowerCase()) {
    case ".mp4":
      return [{ description: "MP4 Video", accept: { "video/mp4": [".mp4"] } }];
    case ".mp3":
      return [{ description: "MP3 Ses", accept: { "audio/mpeg": [".mp3"] } }];
    case ".zip":
      return [{ description: "ZIP Arşivi", accept: { "application/zip": [".zip"] } }];
    case ".jpg":
    case ".jpeg":
      return [{ description: "Görsel", accept: { "image/jpeg": [".jpg", ".jpeg"], "image/png": [".png"], "image/webp": [".webp"] } }];
    default:
      return undefined;
  }
}

export async function pickSaveFileHandle(
  suggestedName: string,
  ext: string
): Promise<FileSystemFileHandleLike | null> {
  const win = window as FilePickerWindow;
  if (!win.showSaveFilePicker) return null;
  try {
    return await win.showSaveFilePicker({
      suggestedName,
      types: getFilePickerTypes(ext),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    return null;
  }
}

export async function pickSaveDirectory(): Promise<FileSystemDirectoryHandleLike | null> {
  const win = window as FilePickerWindow;
  if (!win.showDirectoryPicker) return null;
  try {
    return await win.showDirectoryPicker({ mode: "readwrite" });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return null;
    }
    throw err;
  }
}

export async function writeBlobToHandle(
  handle: FileSystemFileHandleLike,
  blob: Blob
): Promise<void> {
  const writable = await handle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
}

export async function writeBlobToDirectory(
  dirHandle: FileSystemDirectoryHandleLike,
  filename: string,
  blob: Blob
): Promise<string> {
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  await writeBlobToHandle(fileHandle, blob);
  return fileHandle.name;
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
