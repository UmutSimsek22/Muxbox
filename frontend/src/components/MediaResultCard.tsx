import { Check, Download, Film, Image as ImageIcon, Loader2, Music, Package } from "lucide-react";
import { formatDuration } from "../lib/platform";
import type { DownloadFormat, InspectResponse, ItemSelection, MediaItem } from "../types";

interface MediaResultCardProps {
  data: InspectResponse;
  selections: Record<string, ItemSelection>;
  downloading: boolean;
  downloadingItemId: string | null;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onChangeFormat: (id: string, format: DownloadFormat) => void;
  onChangeQuality: (id: string, quality: string) => void;
  onDownloadSelected: () => void;
  onDownloadSingle: (item: MediaItem) => void;
}

const FORMAT_LABELS: Record<DownloadFormat, { label: string; icon: typeof Film }> = {
  mp4: { label: "MP4", icon: Film },
  mp3: { label: "MP3", icon: Music },
  image: { label: "Görsel", icon: ImageIcon },
};

function QualityPicker({
  item,
  selection,
  onChangeQuality,
}: {
  item: MediaItem;
  selection: ItemSelection;
  onChangeQuality: (quality: string) => void;
}) {
  if (selection.format === "image") {
    return (
      <div className="flex items-center gap-2 text-xs text-white/65">
        <span className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 font-medium text-white">
          Orijinal Kalite
        </span>
        {item.width && item.height ? (
          <span>
            {item.width} × {item.height}
          </span>
        ) : null}
      </div>
    );
  }

  if (selection.format === "mp3") {
    return (
      <div className="flex flex-wrap gap-1.5">
        {item.audio_bitrates.map((br) => {
          const val = `${br}k`;
          const active = selection.quality === val;
          return (
            <button
              key={br}
              type="button"
              onClick={() => onChangeQuality(val)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
                active
                  ? "border-white/50 bg-white text-black shadow-sm"
                  : "border-white/12 bg-white/[0.05] text-white/75 hover:border-white/30 hover:text-white"
              }`}
            >
              {br} kbps
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {item.resolutions.map((res) => {
        const val = `${res}p`;
        const active = selection.quality === val;
        return (
          <button
            key={res}
            type="button"
            onClick={() => onChangeQuality(val)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
              active
                ? "border-white/50 bg-white text-black shadow-sm"
                : "border-white/12 bg-white/[0.05] text-white/75 hover:border-white/30 hover:text-white"
            }`}
          >
            {res >= 2160 ? "4K (2160p)" : res >= 1440 ? "2K (1440p)" : `${res}p`}
          </button>
        );
      })}
    </div>
  );
}

function FormatPicker({
  item,
  selection,
  onChangeFormat,
}: {
  item: MediaItem;
  selection: ItemSelection;
  onChangeFormat: (format: DownloadFormat) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {item.available_formats.map((fmt) => {
        const meta = FORMAT_LABELS[fmt];
        const Icon = meta.icon;
        const active = selection.format === fmt;
        return (
          <button
            key={fmt}
            type="button"
            onClick={() => onChangeFormat(fmt)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              active
                ? "border-white/60 bg-white text-black shadow-sm"
                : "border-white/12 bg-white/[0.05] text-white/80 hover:border-white/30 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{meta.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MediaResultCard({
  data,
  selections,
  downloading,
  downloadingItemId,
  onToggleSelect,
  onToggleSelectAll,
  onChangeFormat,
  onChangeQuality,
  onDownloadSelected,
  onDownloadSingle,
}: MediaResultCardProps) {
  const selectedCount = data.items.filter((it) => selections[it.id]?.selected).length;
  const allSelected = selectedCount === data.items.length && data.items.length > 0;

  // Single-item clean hero layout
  if (!data.is_carousel && data.items.length === 1) {
    const item = data.items[0];
    const sel = selections[item.id];
    const duration = formatDuration(item.duration);

    return (
      <section className="glass-panel mt-6 overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-start">
          {/* Thumbnail */}
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black/40">
            {item.thumbnail ? (
              <img
                src={item.thumbnail}
                alt={item.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white/40">
                <Film className="h-10 w-10" />
              </div>
            )}
            {duration && (
              <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/75 px-2 py-0.5 text-xs font-semibold text-white backdrop-blur-sm">
                {duration}
              </span>
            )}
          </div>

          {/* Info & Controls */}
          <div className="flex flex-col gap-4">
            <div>
              <h2 className="line-clamp-2 text-lg font-semibold leading-snug text-white">
                {data.title}
              </h2>
              {data.author && (
                <p className="mt-1 text-sm text-white/60">{data.author}</p>
              )}
            </div>

            {sel && (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-medium tracking-wide text-white/55 uppercase">
                    Format
                  </p>
                  <FormatPicker
                    item={item}
                    selection={sel}
                    onChangeFormat={(fmt) => onChangeFormat(item.id, fmt)}
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium tracking-wide text-white/55 uppercase">
                    {sel.format === "mp3"
                      ? "Ses Kalitesi"
                      : sel.format === "image"
                      ? "Görsel"
                      : "Çözünürlük"}
                  </p>
                  <QualityPicker
                    item={item}
                    selection={sel}
                    onChangeQuality={(q) => onChangeQuality(item.id, q)}
                  />
                </div>
              </>
            )}

            <div className="pt-1">
              <button
                type="button"
                disabled={downloading}
                onClick={() => onDownloadSingle(item)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-black transition-all hover:bg-white/90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto cursor-pointer"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Hazırlanıyor ve İndiriliyor...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>İndir</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Multi-item / Carousel layout
  const videoCount = data.items.filter((i) => i.kind === "video").length;
  const imageCount = data.items.filter((i) => i.kind === "image").length;

  return (
    <section className="glass-panel mt-6 rounded-3xl p-5 sm:p-6">
      {/* Carousel Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h2 className="line-clamp-1 text-lg font-semibold text-white">{data.title}</h2>
          <p className="mt-0.5 text-xs text-white/60">
            {data.author ? `${data.author} • ` : ""}
            Toplam {data.items.length} öğe ({videoCount} video, {imageCount} görsel)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleSelectAll}
            className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/12 cursor-pointer"
          >
            {allSelected ? "Seçimi Temizle" : "Tümünü Seç"}
          </button>

          <button
            type="button"
            disabled={downloading || selectedCount === 0}
            onClick={onDownloadSelected}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {downloading && !downloadingItemId ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Paketleniyor...</span>
              </>
            ) : (
              <>
                {selectedCount > 1 ? (
                  <Package className="h-3.5 w-3.5" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>
                  {selectedCount > 1
                    ? `Seçilenleri İndir (${selectedCount} • ZIP)`
                    : `Seçileni İndir (${selectedCount})`}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Items Grid */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {data.items.map((item) => {
          const sel = selections[item.id];
          const isSelected = Boolean(sel?.selected);
          const isThisDownloading = downloading && downloadingItemId === item.id;

          return (
            <div
              key={item.id}
              className={`glass-subcard flex flex-col justify-between rounded-2xl p-3.5 transition-all ${
                isSelected ? "ring-1 ring-white/45 bg-white/[0.07]" : "opacity-80"
              }`}
            >
              <div>
                {/* Preview & Selection Toggle */}
                <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-black/40">
                  {item.thumbnail ? (
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/35">
                      {item.kind === "video" ? (
                        <Film className="h-8 w-8" />
                      ) : (
                        <ImageIcon className="h-8 w-8" />
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleSelect(item.id)}
                    aria-label={`Öğe ${item.index} seç`}
                    className={`absolute top-2.5 left-2.5 flex h-6 w-6 items-center justify-center rounded-lg border transition cursor-pointer ${
                      isSelected
                        ? "border-white bg-white text-black"
                        : "border-white/40 bg-black/50 text-transparent hover:border-white"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </button>

                  <span className="absolute top-2.5 right-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                    #{item.index} • {item.kind === "video" ? "Video" : "Görsel"}
                  </span>
                </div>

                {/* Format & Quality controls per item */}
                {sel && (
                  <div className="mt-3 space-y-2.5">
                    <FormatPicker
                      item={item}
                      selection={sel}
                      onChangeFormat={(fmt) => onChangeFormat(item.id, fmt)}
                    />
                    <QualityPicker
                      item={item}
                      selection={sel}
                      onChangeQuality={(q) => onChangeQuality(item.id, q)}
                    />
                  </div>
                )}
              </div>

              <div className="mt-3.5 flex justify-end border-t border-white/10 pt-3">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => onDownloadSingle(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-50 cursor-pointer"
                >
                  {isThisDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Tek İndir</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
