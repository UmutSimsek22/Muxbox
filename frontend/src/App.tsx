import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FolderOpen,
  Link2,
  Loader2,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { MediaResultCard } from "./components/MediaResultCard";
import { PlatformSelector } from "./components/PlatformSelector";
import { ThemeBackdrop } from "./components/ThemeBackdrop";
import { checkHealth, downloadMedia, inspectMediaUrl } from "./lib/api";
import {
  type FileSystemDirectoryHandleLike,
  pickSaveDirectory,
  supportsDirectoryPicker,
  supportsSaveFilePicker,
} from "./lib/fileSave";
import { detectPlatformFromUrl, platformToTheme } from "./lib/platform";
import type {
  ActiveTheme,
  DownloadFormat,
  InspectResponse,
  ItemSelection,
  MediaItem,
  Platform,
} from "./types";

function buildInitialSelections(data: InspectResponse): Record<string, ItemSelection> {
  const next: Record<string, ItemSelection> = {};
  for (const item of data.items) {
    const defaultFormat: DownloadFormat =
      item.kind === "image" ? "image" : item.available_formats[0] ?? "mp4";
    const defaultQuality =
      defaultFormat === "mp4"
        ? `${item.resolutions[0] ?? 1080}p`
        : defaultFormat === "mp3"
        ? `${item.audio_bitrates[0] ?? 320}k`
        : "original";

    next[item.id] = {
      selected: true,
      format: defaultFormat,
      quality: defaultQuality,
    };
  }
  return next;
}

export default function App() {
  const [url, setUrl] = useState("");
  const [manualTheme, setManualTheme] = useState<ActiveTheme>("neutral");
  const [inspecting, setInspecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingItemId, setDownloadingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState<boolean | null>(null);
  const [mediaData, setMediaData] = useState<InspectResponse | null>(null);
  const [selections, setSelections] = useState<Record<string, ItemSelection>>({});
  const [saveDirectory, setSaveDirectory] = useState<FileSystemDirectoryHandleLike | null>(null);

  const canPickFile = supportsSaveFilePicker();
  const canPickDir = supportsDirectoryPicker();

  const detectedPlatform: Platform = detectPlatformFromUrl(url);
  const activeTheme: ActiveTheme =
    detectedPlatform !== "unknown" ? platformToTheme(detectedPlatform) : manualTheme;

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    const pollHealth = () => {
      checkHealth()
        .then(() => {
          if (active) setBackendReady(true);
        })
        .catch(() => {
          if (active) {
            setBackendReady(false);
            timer = window.setTimeout(pollHealth, 2500);
          }
        });
    };

    pollHealth();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  async function runInspect(targetUrl: string) {
    const clean = targetUrl.trim();
    if (!clean) return;

    setError(null);
    setSuccessMsg(null);
    setInspecting(true);

    try {
      const result = await inspectMediaUrl(clean);
      setMediaData(result);
      setSelections(buildInitialSelections(result));
    } catch (err) {
      setMediaData(null);
      setError(err instanceof Error ? err.message : "Bağlantı incelenemedi.");
    } finally {
      setInspecting(false);
    }
  }

  function handleUrlChange(nextVal: string) {
    setUrl(nextVal);
    setError(null);
    setSuccessMsg(null);
    if (!nextVal.trim()) {
      setMediaData(null);
      setManualTheme("neutral");
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text");
    if (pasted && detectPlatformFromUrl(pasted) !== "unknown") {
      // Allow state update and immediately inspect valid platform links
      window.setTimeout(() => {
        runInspect(pasted);
      }, 60);
    }
  }

  async function handlePasteButton() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setUrl(clip);
        setError(null);
        setSuccessMsg(null);
        if (detectPlatformFromUrl(clip) !== "unknown") {
          runInspect(clip);
        }
      }
    } catch {
      setError("Pano okunamadı. Bağlantıyı Ctrl+V ile yapıştırabilirsin.");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runInspect(url);
  }

  function handleToggleSelect(id: string) {
    setSelections((prev) => ({
      ...prev,
      [id]: { ...prev[id], selected: !prev[id]?.selected },
    }));
  }

  function handleToggleSelectAll() {
    if (!mediaData) return;
    const allSelected = mediaData.items.every((it) => selections[it.id]?.selected);
    setSelections((prev) => {
      const next = { ...prev };
      for (const it of mediaData.items) {
        next[it.id] = { ...next[it.id], selected: !allSelected };
      }
      return next;
    });
  }

  function handleChangeFormat(id: string, format: DownloadFormat) {
    if (!mediaData) return;
    const item = mediaData.items.find((i) => i.id === id);
    if (!item) return;

    const nextQuality =
      format === "mp4"
        ? `${item.resolutions[0] ?? 1080}p`
        : format === "mp3"
        ? `${item.audio_bitrates[0] ?? 320}k`
        : "original";

    setSelections((prev) => ({
      ...prev,
      [id]: { ...prev[id], format, quality: nextQuality },
    }));
  }

  function handleChangeQuality(id: string, quality: string) {
    setSelections((prev) => ({
      ...prev,
      [id]: { ...prev[id], quality },
    }));
  }

  async function handleChooseFolder() {
    setError(null);
    try {
      const dir = await pickSaveDirectory();
      if (dir) {
        setSaveDirectory(dir);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Klasör seçilemedi. İndirirken yine de konum seçebilirsin."
      );
    }
  }

  async function triggerDownload(itemsToDownload: MediaItem[], singleId: string | null) {
    if (!mediaData || itemsToDownload.length === 0) return;
    setError(null);
    setSuccessMsg(null);
    setDownloading(true);
    setDownloadingItemId(singleId);

    try {
      const specs = itemsToDownload.map((item) => {
        const sel = selections[item.id];
        return {
          id: item.id,
          index: item.index,
          kind: item.kind,
          format: sel?.format ?? (item.kind === "image" ? "image" : "mp4"),
          quality: sel?.quality ?? null,
          media_url: item.media_url,
          thumbnail_raw: item.thumbnail_raw,
          title: item.title,
        };
      });

      const result = await downloadMedia(
        {
          url: mediaData.url,
          platform: mediaData.platform,
          title: mediaData.title,
          items: specs,
        },
        {
          saveDirectory,
          askLocation: true,
        }
      );
      if (result) {
        setSuccessMsg(`Kaydedildi (${result.locationLabel}): ${result.filename}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "İndirme başarısız oldu.");
    } finally {
      setDownloading(false);
      setDownloadingItemId(null);
    }
  }

  function handleDownloadSelected() {
    if (!mediaData) return;
    const selectedItems = mediaData.items.filter((it) => selections[it.id]?.selected);
    triggerDownload(selectedItems, null);
  }

  function handleDownloadSingle(item: MediaItem) {
    triggerDownload([item], item.id);
  }

  return (
    <div className="relative min-h-screen text-white">
      <ThemeBackdrop theme={activeTheme} />

      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-12 sm:px-6">
        {/* Header */}
        <header className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-xs font-medium text-white/80 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Reklamsız • Yerel • Çoklu Medya</span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Muxbox
          </h1>
          <p className="mt-2.5 text-sm text-white/65 sm:text-base">
            YouTube, TikTok ve Instagram linkini yapıştır; formatını ve çözünürlüğünü seçip güvenle indir.
          </p>
        </header>

        {/* Backend offline warning */}
        {backendReady === false && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-sm text-amber-100 backdrop-blur-md">
            <AlertCircle className="h-5 w-5 shrink-0 text-amber-300" />
            <span>
              Yerel backend sunucusu (port 8000) çalışmıyor görünüyor. Uygulamayı{" "}
              <code className="rounded bg-black/30 px-1.5 py-0.5 text-xs">start.ps1</code> ile başlatabilirsin.
            </span>
          </div>
        )}

        {/* Main Input Card */}
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="url"
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                onPaste={handlePaste}
                placeholder="YouTube, TikTok veya Instagram bağlantısını yapıştır..."
                className="w-full rounded-2xl border border-white/15 bg-black/35 py-3.5 pr-12 pl-11 text-sm text-white placeholder-white/40 outline-none transition focus:border-white/45 focus:bg-black/50"
              />
              <button
                type="button"
                onClick={handlePasteButton}
                title="Panodan yapıştır"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-xl p-2 text-white/55 transition hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <ClipboardPaste className="h-4 w-4" />
              </button>
            </div>

            <button
              type="submit"
              disabled={inspecting || !url.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-semibold text-black transition hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {inspecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>İnceleniyor...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Getir</span>
                </>
              )}
            </button>
          </form>

          {/* Platform selector directly below the URL input */}
          <PlatformSelector
            activeTheme={activeTheme}
            detectedPlatform={detectedPlatform}
            onSelectManual={(platform) => setManualTheme(platform)}
          />

          {/* Save location bar */}
          {(canPickFile || canPickDir) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-3.5 text-xs">
              <div className="flex items-center gap-2 text-white/70">
                <FolderOpen className="h-3.5 w-3.5 text-white/55" />
                <span>
                  Kayıt konumu:{" "}
                  <strong className="font-medium text-white">
                    {saveDirectory
                      ? saveDirectory.name
                      : "Her indirmede sor (Farklı Kaydet)"}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {canPickDir && (
                  <button
                    type="button"
                    onClick={handleChooseFolder}
                    className="rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-white/85 transition hover:border-white/30 hover:bg-white/12 cursor-pointer"
                  >
                    {saveDirectory ? "Klasörü Değiştir" : "Sabit Klasör Seç"}
                  </button>
                )}
                {saveDirectory && (
                  <button
                    type="button"
                    onClick={() => setSaveDirectory(null)}
                    title="Her indirmede konum sor moduna dön"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2 py-1 text-xs text-white/65 transition hover:bg-white/12 hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    <span>Sor</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Feedback Banners */}
        {error && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-sm text-rose-100 backdrop-blur-md">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-100 backdrop-blur-md">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Media Result Card */}
        {mediaData && (
          <MediaResultCard
            data={mediaData}
            selections={selections}
            downloading={downloading}
            downloadingItemId={downloadingItemId}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onChangeFormat={handleChangeFormat}
            onChangeQuality={handleChangeQuality}
            onDownloadSelected={handleDownloadSelected}
            onDownloadSingle={handleDownloadSingle}
          />
        )}
      </main>
    </div>
  );
}
