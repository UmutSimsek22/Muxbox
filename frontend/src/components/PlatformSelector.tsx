import type { ActiveTheme, Platform } from "../types";

interface PlatformSelectorProps {
  activeTheme: ActiveTheme;
  detectedPlatform: Platform;
  onSelectManual: (platform: Exclude<Platform, "unknown">) => void;
}

const PLATFORMS: Array<{
  id: Exclude<Platform, "unknown">;
  label: string;
  activeRing: string;
  dotColor: string;
}> = [
  {
    id: "youtube",
    label: "YouTube",
    activeRing: "bg-[#c93842]/25 border-[#e05862]/60 text-white shadow-[0_0_24px_-6px_rgba(224,88,98,0.6)]",
    dotColor: "bg-[#e05862]",
  },
  {
    id: "tiktok",
    label: "TikTok",
    activeRing: "bg-white/12 border-white/40 text-white shadow-[0_0_24px_-6px_rgba(37,244,238,0.45)]",
    dotColor: "bg-[#25F4EE]",
  },
  {
    id: "instagram",
    label: "Instagram",
    activeRing: "bg-gradient-to-r from-[#e1306c]/30 to-[#f5b041]/30 border-[#f59e6c]/60 text-white shadow-[0_0_24px_-6px_rgba(225,48,108,0.55)]",
    dotColor: "bg-[#f59e6c]",
  },
];

function PlatformIcon({ id }: { id: Exclude<Platform, "unknown"> }) {
  if (id === "youtube") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
      </svg>
    );
  }
  if (id === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M19.6 6.7a4.8 4.8 0 0 1-3.8-4.7h-3.4v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V8.9a6.4 6.4 0 0 0-.9-.1 6.3 6.3 0 1 0 6.3 6.3V8.4a8.2 8.2 0 0 0 4.8 1.5V6.7h-1Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current stroke-2" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
    </svg>
  );
}

export function PlatformSelector({
  activeTheme,
  detectedPlatform,
  onSelectManual,
}: PlatformSelectorProps) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Platform seçimi">
        {PLATFORMS.map((p) => {
          const isActive = activeTheme === p.id;
          const isAutoDetected = detectedPlatform === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectManual(p.id)}
              className={`group flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all duration-300 cursor-pointer ${
                isActive
                  ? p.activeRing
                  : "border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <PlatformIcon id={p.id} />
              <span>{p.label}</span>
              {isAutoDetected && (
                <span className={`ml-0.5 h-1.5 w-1.5 rounded-full ${p.dotColor} animate-pulse`} />
              )}
            </button>
          );
        })}
      </div>

      <span className="text-xs text-white/50">
        {detectedPlatform !== "unknown"
          ? "Platform linkten otomatik algılandı"
          : "Link yapıştırdığında platform otomatik seçilir"}
      </span>
    </div>
  );
}
