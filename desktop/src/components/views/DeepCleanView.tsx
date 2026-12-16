import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, FolderOpen, RefreshCw, Shield } from "lucide-react";
import { HairlineStrata } from "@/components/HairlineStrata";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { moleApi } from "@/lib/api";
import { formatBytes, truncateMiddle } from "@/lib/format";
import type {
  CleanCategory,
  CleanRunSummary,
  CleanTargetRequest,
  CleanupMethod,
  ScanProgress,
} from "@/types/mole";

interface DeepCleanViewProps {
  dryRun: boolean;
  cleanupMethod: CleanupMethod;
  onOpenHistory: () => void;
}

export function DeepCleanView({
  dryRun,
  cleanupMethod,
  onOpenHistory,
}: DeepCleanViewProps) {
  const [phase, setPhase] = useState<"idle" | "scanning" | "review" | "cleaning" | "done">("idle");
  const [categories, setCategories] = useState<CleanCategory[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<string>("All");
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [summary, setSummary] = useState<CleanRunSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setError(null);
    setSummary(null);
    setPhase("scanning");
    setProgress({
      phase: "Initializing multi-threaded scanner…",
      currentPath: "",
      scannedFiles: 0,
      discoveredBytes: 0,
      percent: 8,
    });
    try {
      const found = await moleApi.scanClean((ev) => setProgress(ev));
      setCategories(found);
      const defaults = new Set(
        found.filter((c) => c.defaultSelected && !c.skippedReason).map((c) => c.id),
      );
      setSelectedIds(defaults);
      setPhase("review");
    } catch (err) {
      setError(String(err));
      setPhase("idle");
    }
  };

  const handleExecute = async () => {
    setError(null);
    setPhase("cleaning");
    try {
      const targets: CleanTargetRequest[] = categories
        .filter((c) => selectedIds.has(c.id) && !c.skippedReason)
        .flatMap((c) =>
          c.targetPaths.map((p) => ({
            id: c.id,
            path: p,
            preserveRoot: c.preserveRoot,
          })),
        );

      const res = await moleApi.executeCleanTargets("clean", targets, cleanupMethod, dryRun);
      setSummary(res);
      setPhase("done");
    } catch (err) {
      setError(String(err));
      setPhase("review");
    }
  };

  const groups = useMemo(() => {
    const names = Array.from(new Set(categories.map((c) => c.group)));
    return ["All", ...names];
  }, [categories]);

  const visibleCategories = useMemo(
    () =>
      activeGroup === "All"
        ? categories
        : categories.filter((c) => c.group === activeGroup),
    [categories, activeGroup],
  );

  const totalSelectedBytes = useMemo(
    () =>
      categories
        .filter((c) => selectedIds.has(c.id))
        .reduce((acc, c) => acc + c.sizeBytes, 0),
    [categories, selectedIds],
  );

  const totalSelectedFiles = useMemo(
    () =>
      categories
        .filter((c) => selectedIds.has(c.id))
        .reduce((acc, c) => acc + c.fileCount, 0),
    [categories, selectedIds],
  );

  const toggleCategory = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <div className="h-full flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            Deep Clean
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Inspect rebuildable user caches, browser HTTP caches, crash dumps, and toolchain scratch files.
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
        <div className="mb-4 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#F87171]">
          {error}
        </div>
      )}

      {/* Main Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {phase === "idle" && (
          <div className="h-full flex flex-col items-center justify-center py-2">
            <HairlineStrata
              className="w-full max-w-[440px]"
              caption="Move the pointer across the storage strata to inspect sectors, or start a system scan."
            />
          </div>
        )}

        {(phase === "scanning" || phase === "cleaning") && (
          <div className="h-full flex flex-col items-center justify-center max-w-lg mx-auto space-y-5">
            <div className="w-full rounded-xl border border-[#2A2F3F] bg-[#181B24] p-6 space-y-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-[#F3F4F6]">
                  {phase === "scanning"
                    ? progress?.phase || "Scanning cache trees…"
                    : dryRun
                      ? "Simulating dry-run cleanup…"
                      : "Cleaning selected targets…"}
                </span>
                <span className="font-mono-tabular text-sm text-[#10B981]">
                  {phase === "scanning" ? `${progress?.percent ?? 0}%` : "Working"}
                </span>
              </div>
              <Progress
                value={phase === "scanning" ? (progress?.percent ?? 15) : 75}
                indicatorClassName={dryRun ? "bg-[#3B82F6]" : "bg-[#10B981]"}
              />
              {progress && phase === "scanning" && (
                <div className="space-y-1.5 pt-1">
                  <div className="font-mono-tabular text-xs text-[#9CA3AF] truncate">
                    {truncateMiddle(progress.currentPath, 66)}
                  </div>
                  <div className="flex justify-between font-mono-tabular text-xs text-[#6B7280]">
                    <span>{progress.scannedFiles.toLocaleString()} files measured</span>
                    <span>{formatBytes(progress.discoveredBytes)} found</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {phase === "review" && (
          <div className="space-y-4">
            {/* Hero Metric Banner */}
            <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-5 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <div className="text-xs text-[#9CA3AF]">Selected reclaimable space</div>
                <div className="font-mono-tabular text-[44px] font-bold leading-[1.08] tracking-tight text-[#10B981] mt-1">
                  {formatBytes(totalSelectedBytes)}
                </div>
                <div className="font-mono-tabular text-xs text-[#9CA3AF] mt-1.5">
                  {totalSelectedFiles.toLocaleString()} files across{" "}
                  {selectedIds.size} of {categories.length} categories
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {groups.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setActiveGroup(g)}
                    className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                      activeGroup === g
                        ? "bg-[#222634] text-[#F3F4F6] border border-[#2A2F3F] font-medium"
                        : "text-[#9CA3AF] hover:text-[#F3F4F6]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Categories List */}
            {visibleCategories.length === 0 ? (
              <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-8 text-center text-sm text-[#9CA3AF]">
                No reclaimable cache files were detected in this group.
              </div>
            ) : (
              <div className="space-y-2 pb-2">
                {visibleCategories.map((cat) => {
                  const isChecked = selectedIds.has(cat.id);
                  const isExpanded = expandedId === cat.id;
                  const disabled = Boolean(cat.skippedReason);
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-[#2A2F3F] bg-[#181B24] hover:border-[#373E54] transition-colors"
                    >
                      <div className="p-3.5 flex items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <Checkbox
                            checked={isChecked}
                            disabled={disabled}
                            onCheckedChange={(v) => toggleCategory(cat.id, Boolean(v))}
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[13.5px] font-medium text-[#F3F4F6]">
                                {cat.name}
                              </span>
                              <Badge variant="muted">{cat.group}</Badge>
                              {cat.risk === "rebuildable" && (
                                <Badge variant="warning">Redownload / Rebuild</Badge>
                              )}
                              {cat.requiresAdmin && (
                                <Badge variant="danger">Admin Required</Badge>
                              )}
                              {cat.skippedReason && (
                                <Badge variant="blue">
                                  <Shield className="w-3 h-3" />
                                  <span>{cat.skippedReason}</span>
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-[#9CA3AF] mt-0.5">
                              {cat.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right font-mono-tabular">
                            <div className="text-sm font-semibold text-[#F3F4F6]">
                              {formatBytes(cat.sizeBytes)}
                            </div>
                            <div className="text-[11px] text-[#9CA3AF]">
                              {cat.fileCount.toLocaleString()} files
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(isExpanded ? null : cat.id)
                            }
                            className="p-1 rounded hover:bg-[#222634] text-[#9CA3AF] hover:text-[#F3F4F6] cursor-pointer"
                            title="Inspect target paths"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-[#2A2F3F] bg-[#12151D] px-4 py-3 space-y-1.5 font-mono-tabular text-xs">
                          <div className="text-[11px] text-[#6B7280] flex items-center gap-1.5">
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>Target roots ({cat.targetPaths.length})</span>
                          </div>
                          {cat.targetPaths.map((p) => (
                            <div key={p} className="text-[#9CA3AF] break-all">
                              {p}
                            </div>
                          ))}
                          {cat.sampleFiles.length > 0 && (
                            <div className="pt-1.5 border-t border-[#2A2F3F]/60 space-y-1">
                              <div className="text-[11px] text-[#6B7280]">
                                Sample files:
                              </div>
                              {cat.sampleFiles.map((sf) => (
                                <div key={sf} className="text-[#6B7280]">
                                  {truncateMiddle(sf, 78)}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {phase === "done" && summary && (
          <div className="h-full flex items-center justify-center">
            <div className="w-full max-w-lg rounded-xl border border-[#2A2F3F] bg-[#181B24] p-7 space-y-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2
                  className={`w-6 h-6 ${summary.dryRun ? "text-[#3B82F6]" : "text-[#10B981]"}`}
                />
                <span className="text-base font-semibold text-[#F3F4F6]">
                  {summary.dryRun ? "Dry-run preview complete" : "Cleanup complete"}
                </span>
              </div>
              <div>
                <div className="text-xs text-[#9CA3AF]">
                  {summary.dryRun
                    ? "Verified reclaimable volume (no files deleted)"
                    : summary.method === "recycle_bin"
                      ? "Moved safely to Windows Recycle Bin"
                      : "Permanently removed from disk"}
                </div>
                <div
                  className={`font-mono-tabular text-[42px] font-bold leading-tight mt-1 ${
                    summary.dryRun ? "text-[#60A5FA]" : "text-[#10B981]"
                  }`}
                >
                  {summary.dryRun ? "" : "+"}
                  {formatBytes(summary.freedBytes)}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#2A2F3F] font-mono-tabular text-xs">
                <div>
                  <div className="text-[#6B7280]">Processed</div>
                  <div className="text-[#F3F4F6] text-sm font-medium mt-0.5">
                    {summary.processedItems.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Retained / In-use</div>
                  <div className="text-[#F3F4F6] text-sm font-medium mt-0.5">
                    {summary.skippedItems.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[#6B7280]">Run ID</div>
                  <div className="text-[#9CA3AF] text-xs mt-0.5 truncate">
                    {summary.runId}
                  </div>
                </div>
              </div>
              {summary.notes.map((n) => (
                <p key={n} className="text-xs text-[#9CA3AF]">
                  {n}
                </p>
              ))}
              <div className="flex items-center gap-2.5 pt-2">
                <Button variant="secondary" size="sm" onClick={() => setPhase("review")}>
                  Back to review list
                </Button>
                {!summary.dryRun && (
                  <Button variant="ghost" size="sm" onClick={onOpenHistory}>
                    Inspect operations.log
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Action Dock */}
      <footer className="pt-4 mt-2 border-t border-[#2A2F3F] flex items-center justify-between">
        <div className="text-xs text-[#9CA3AF] font-mono-tabular">
          {phase === "review"
            ? `${selectedIds.size} selected · ${
                cleanupMethod === "recycle_bin" ? "Recycle Bin" : "Permanent removal"
              }`
            : "Protected by PathGuard & whitelist.txt"}
        </div>

        <div className="flex items-center gap-3">
          {(phase === "idle" || phase === "done") && (
            <Button variant="pill" size="lg" onClick={handleScan}>
              Scan System Caches
            </Button>
          )}
          {phase === "review" && (
            <Button
              variant={dryRun ? "pillBlue" : "pill"}
              size="lg"
              disabled={totalSelectedBytes === 0}
              onClick={handleExecute}
            >
              {dryRun
                ? `Preview Clean (${formatBytes(totalSelectedBytes)})`
                : cleanupMethod === "recycle_bin"
                  ? `Recycle Selected (${formatBytes(totalSelectedBytes)})`
                  : `Clean Permanently (${formatBytes(totalSelectedBytes)})`}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
