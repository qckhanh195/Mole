import { useEffect, useRef, useState } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { formatBytes, truncateMiddle } from "@/lib/format";
import { useSettings } from "@/lib/i18n";

export function AnimatedBytes({
  bytes,
  prefix = "",
  className = "",
}: {
  bytes: number;
  prefix?: string;
  className?: string;
}) {
  const { settings } = useSettings();
  const [display, setDisplay] = useState(bytes);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!settings.animationsEnabled) {
      setDisplay(bytes);
      fromRef.current = bytes;
      return;
    }
    const startVal = fromRef.current;
    const delta = bytes - startVal;
    if (Math.abs(delta) < 1) {
      setDisplay(bytes);
      return;
    }
    const duration = 380;
    const t0 = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = startVal + delta * eased;
      setDisplay(current);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        fromRef.current = bytes;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [bytes, settings.animationsEnabled]);

  return (
    <span className={className}>
      {prefix}
      {formatBytes(display)}
    </span>
  );
}

export function ScanRadarOverlay({
  title,
  percent,
  currentPath,
  scannedFiles,
  discoveredBytes,
  filesLabel,
  foundLabel,
}: {
  title: string;
  percent: number;
  currentPath?: string;
  scannedFiles?: number;
  discoveredBytes?: number;
  filesLabel: string;
  foundLabel: string;
}) {
  return (
    <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto w-full animate-view-enter">
      <div className="w-full rounded-2xl border border-app-border bg-app-surface p-7 space-y-6 shadow-sm">
        {/* Radar emblem */}
        <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-app-primary/35 animate-pulse-ring" />
          <div
            className="absolute inset-2 rounded-full border border-app-primary/25 animate-pulse-ring"
            style={{ animationDelay: "650ms" }}
          />
          <div className="relative w-20 h-20 rounded-full border border-app-border bg-app-base overflow-hidden flex items-center justify-center">
            <div
              className="absolute inset-0 animate-radar-spin"
              style={{
                background:
                  "conic-gradient(from 0deg, transparent 0deg, transparent 270deg, rgba(16, 185, 129, 0.32) 360deg)",
              }}
            />
            <Sparkles className="relative z-10 w-6 h-6 text-app-primary" />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-app-text truncate">
              {title}
            </span>
            <span className="font-mono-tabular text-sm font-semibold text-app-primary shrink-0">
              {Math.min(100, Math.max(0, percent))}%
            </span>
          </div>

          {/* Shimmering Progress Track */}
          <div className="relative h-2.5 w-full rounded-full bg-app-elevated overflow-hidden">
            <div
              className="h-full rounded-full bg-app-primary transition-all duration-200 relative overflow-hidden"
              style={{ width: `${Math.max(6, Math.min(100, percent))}%` }}
            >
              <div
                className="absolute inset-y-0 w-1/2 animate-shimmer"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,255,255,0.38), transparent)",
                }}
              />
            </div>
          </div>

          {currentPath && (
            <div className="font-mono-tabular text-xs text-app-secondary truncate pt-1">
              {truncateMiddle(currentPath, 66)}
            </div>
          )}

          {(scannedFiles !== undefined || discoveredBytes !== undefined) && (
            <div className="flex justify-between font-mono-tabular text-xs text-app-muted pt-0.5">
              <span>
                {(scannedFiles ?? 0).toLocaleString()} {filesLabel}
              </span>
              <span className="text-app-primary font-medium">
                {formatBytes(discoveredBytes ?? 0)} {foundLabel}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DeleteSweepOverlay({
  title,
  dryRun,
  totalBytes,
}: {
  title: string;
  dryRun: boolean;
  totalBytes: number;
}) {
  return (
    <div className="h-full flex flex-col items-center justify-center max-w-md mx-auto w-full animate-view-enter">
      <div className="w-full rounded-2xl border border-app-border bg-app-surface p-7 space-y-5 text-center">
        <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full border ${
              dryRun ? "border-[#3B82F6]/40" : "border-app-primary/40"
            } animate-pulse-ring`}
          />
          <div className="w-16 h-16 rounded-2xl border border-app-border bg-app-base flex items-center justify-center">
            <Trash2
              className={`w-7 h-7 ${
                dryRun ? "text-[#3B82F6]" : "text-app-primary"
              } animate-bounce`}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-sm font-semibold text-app-text">{title}</div>
          <div className="font-mono-tabular text-lg font-bold text-app-primary">
            {formatBytes(totalBytes)}
          </div>
        </div>

        <div className="relative h-2 w-full rounded-full bg-app-elevated overflow-hidden">
          <div
            className={`h-full w-1/2 rounded-full ${
              dryRun ? "bg-[#3B82F6]" : "bg-app-primary"
            } animate-sweep-delete`}
          />
        </div>
      </div>
    </div>
  );
}

const AVATAR_PALETTE = [
  "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  "bg-blue-500/15 text-blue-500 border-blue-500/30",
  "bg-amber-500/15 text-amber-500 border-amber-500/30",
  "bg-purple-500/15 text-purple-500 border-purple-500/30",
  "bg-cyan-500/15 text-cyan-500 border-cyan-500/30",
  "bg-rose-500/15 text-rose-500 border-rose-500/30",
];

export function AppLogoBadge({
  name,
  iconDataUrl,
  size = "md",
}: {
  name: string;
  iconDataUrl: string | null;
  size?: "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === "lg" ? "w-11 h-11 rounded-xl text-base" : "w-9 h-9 rounded-lg text-xs";

  if (iconDataUrl && !imgFailed) {
    return (
      <div
        className={`${dim} shrink-0 border border-app-border bg-app-base p-1.5 flex items-center justify-center overflow-hidden`}
      >
        <img
          src={iconDataUrl}
          alt={name}
          className="w-full h-full object-contain"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  const colorCls = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
  const initials = name
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "A";

  return (
    <div
      className={`${dim} shrink-0 border font-semibold flex items-center justify-center select-none ${colorCls}`}
    >
      {initials}
    </div>
  );
}
