import type { ActiveTheme } from "../types";

interface ThemeBackdropProps {
  theme: ActiveTheme;
}

export function ThemeBackdrop({ theme }: ThemeBackdropProps) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0b0e14]">
      {/* Neutral default theme */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
          theme === "neutral" ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle at 20% 15%, rgba(71, 85, 105, 0.28), transparent 45%), radial-gradient(circle at 80% 80%, rgba(51, 65, 85, 0.25), transparent 50%), linear-gradient(160deg, #0d1117 0%, #111622 50%, #0b0e14 100%)",
        }}
      />

      {/* YouTube: soft, muted, eye-friendly crimson/burgundy */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
          theme === "youtube" ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle at 18% 18%, rgba(168, 42, 52, 0.34), transparent 52%), radial-gradient(circle at 82% 85%, rgba(120, 28, 36, 0.28), transparent 55%), linear-gradient(155deg, #271013 0%, #1d0c0f 52%, #13080a 100%)",
        }}
      />

      {/* TikTok: pure deep black with subtle cyan/magenta ambient edges */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
          theme === "tiktok" ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle at 14% 20%, rgba(37, 244, 238, 0.09), transparent 42%), radial-gradient(circle at 86% 80%, rgba(254, 44, 85, 0.11), transparent 44%), linear-gradient(160deg, #050507 0%, #09090b 55%, #030304 100%)",
        }}
      />

      {/* Instagram: tasteful warm pink-yellow gradient */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
          theme === "instagram" ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle at 18% 18%, rgba(225, 48, 108, 0.36), transparent 52%), radial-gradient(circle at 84% 82%, rgba(245, 176, 65, 0.32), transparent 54%), linear-gradient(135deg, #431833 0%, #632341 44%, #6e3d2d 76%, #59441e 100%)",
        }}
      />

      {/* Subtle noise/grid vignette for depth */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />
    </div>
  );
}
