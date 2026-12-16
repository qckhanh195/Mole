import { useMemo, useState } from "react";
import { Archive, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { moleApi } from "@/lib/api";
import { formatAgeDays, formatBytes, truncateMiddle } from "@/lib/format";
import type { CleanRunSummary, InstallerItem } from "@/types/mole";

interface InstallersViewProps {
  dryRun: boolean;
}

export function InstallersView({ dryRun }: InstallersViewProps) {
  const [phase, setPhase] = useState<"idle" | "scanning" | "review" | "done">("idle");
  const [items, setItems] = useState<InstallerItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<CleanRunSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setError(null);
    setSummary(null);
    setPhase("scanning");
    try {
      const found = await moleApi.scanInstallers();
      setItems(found);
      setSelectedIds(new Set(found.filter((i) => i.defaultSelected).map((i) => i.id)));
      setPhase("review");
    } catch (err) {
      setError(String(err));
      setPhase("idle");
    }
  };

  const handleRecycle = async () => {
    setError(null);
    try {
      const targets = items
        .filter((i) => selectedIds.has(i.id))
        .map((i) => ({ id: i.id, path: i.path, preserveRoot: false }));
      // Mole contract: installer removals always route safely to Recycle Bin
      const res = await moleApi.executeCleanTargets("installer", targets, "recycle_bin", dryRun);
      setSummary(res);
      setPhase("done");
    } catch (err) {
      setError(String(err));
    }
  };

  const totalSelected = useMemo(
    () =>
      items
        .filter((i) => selectedIds.has(i.id))
        .reduce((acc, i) => acc + i.sizeBytes, 0),
    [items, selectedIds],
  );

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            Installer Packages
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Find setup archives (`.msi`, `.exe` installers, `.msix`, `.iso`) in Downloads, Desktop, Scoop, and WinGet caches. Selected items move to the Recycle Bin.
          </p>
        </div>
        {(phase === "review" || phase === "done") && (
          <Button variant="secondary" size="sm" onClick={handleScan}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Rescan</span>
          </Button>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#F87171]">
          {error}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {phase === "idle" && (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-md text-center rounded-xl border border-[#2A2F3F] bg-[#181B24] p-8 space-y-3">
              <div className="w-11 h-11 mx-auto rounded-lg bg-[#222634] border border-[#2A2F3F] flex items-center justify-center">
                <Archive className="w-5 h-5 text-[#10B981]" />
              </div>
              <div className="text-base font-medium text-[#F3F4F6]">
                Locate leftover setup files
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Installers older than 14 days are pre-selected; recent downloads stay unchecked so active setups are never interrupted.
              </p>
            </div>
          </div>
        )}

        {phase === "scanning" && (
          <div className="h-full flex items-center justify-center text-sm text-[#9CA3AF] font-mono-tabular">
            Scanning Downloads, Desktop, Scoop &amp; WinGet caches…
          </div>
        )}

        {phase === "review" && (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 flex items-baseline justify-between">
              <span className="text-xs text-[#9CA3AF]">Selected installer size</span>
              <span className="font-mono-tabular text-3xl font-bold text-[#10B981]">
                {formatBytes(totalSelected)}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-8 text-center text-sm text-[#9CA3AF]">
                No leftover installer files (&gt;= 256 KB) found in Downloads, Desktop, or package caches.
              </div>
            ) : (
              <div className="space-y-2 pb-2">
                {items.map((inst) => {
                  const checked = selectedIds.has(inst.id);
                  return (
                    <label
                      key={inst.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[#2A2F3F] bg-[#181B24] hover:bg-[#1E222D] p-3.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (v) next.add(inst.id);
                              else next.delete(inst.id);
                              return next;
                            });
                          }}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13.5px] font-medium text-[#F3F4F6] truncate">
                              {inst.fileName}
                            </span>
                            <Badge variant="default" className="font-mono-tabular">
                              {inst.extension}
                            </Badge>
                            <Badge variant="muted">{inst.sourceGroup}</Badge>
                            <Badge variant={inst.modifiedDaysAgo >= 14 ? "safe" : "warning"}>
                              {formatAgeDays(inst.modifiedDaysAgo)} old
                            </Badge>
                          </div>
                          <div className="font-mono-tabular text-xs text-[#9CA3AF] mt-1">
                            {truncateMiddle(inst.path, 74)}
                          </div>
                        </div>
                      </div>
                      <div className="font-mono-tabular text-sm font-semibold text-[#F3F4F6] shrink-0">
                        {formatBytes(inst.sizeBytes)}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {phase === "done" && summary && (
          <div className="h-full flex items-center justify-center">
            <div className="max-w-md w-full rounded-xl border border-[#2A2F3F] bg-[#181B24] p-6 space-y-3">
              <div className="text-base font-semibold text-[#F3F4F6]">
                {summary.dryRun ? "Installer preview complete" : "Installers moved to Recycle Bin"}
              </div>
              <div className="font-mono-tabular text-3xl font-bold text-[#10B981]">
                {formatBytes(summary.freedBytes)}
              </div>
              <p className="text-xs text-[#9CA3AF]">
                {summary.processedItems} installers processed · {summary.skippedItems} retained.
              </p>
              <Button variant="secondary" size="sm" onClick={handleScan}>
                Scan again
              </Button>
            </div>
          </div>
        )}
      </div>

      <footer className="pt-4 mt-2 border-t border-[#2A2F3F] flex items-center justify-between">
        <div className="text-xs text-[#9CA3AF] font-mono-tabular">
          Always routed to Recycle Bin for safe recovery
        </div>
        {phase === "idle" && (
          <Button variant="pill" size="lg" onClick={handleScan}>
            Find Installers
          </Button>
        )}
        {phase === "review" && (
          <Button
            variant={dryRun ? "pillBlue" : "pill"}
            size="lg"
            disabled={totalSelected === 0}
            onClick={handleRecycle}
          >
            {dryRun
              ? `Preview Recycle (${formatBytes(totalSelected)})`
              : `Recycle Installers (${formatBytes(totalSelected)})`}
          </Button>
        )}
      </footer>
    </div>
  );
}
