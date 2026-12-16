import { useMemo, useState } from "react";
import { Clock, Layers, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { moleApi } from "@/lib/api";
import { formatAgeDays, formatBytes, truncateMiddle } from "@/lib/format";
import type {
  CleanRunSummary,
  CleanupMethod,
  PurgeArtifact,
  ScanProgress,
} from "@/types/mole";

interface DevPurgeViewProps {
  dryRun: boolean;
  cleanupMethod: CleanupMethod;
}

export function DevPurgeView({ dryRun, cleanupMethod }: DevPurgeViewProps) {
  const [phase, setPhase] = useState<"idle" | "scanning" | "review" | "done">("idle");
  const [artifacts, setArtifacts] = useState<PurgeArtifact[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [summary, setSummary] = useState<CleanRunSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleScan = async () => {
    setError(null);
    setSummary(null);
    setPhase("scanning");
    try {
      const items = await moleApi.scanPurge((ev) => setProgress(ev));
      setArtifacts(items);
      setSelectedIds(new Set(items.filter((i) => i.defaultSelected).map((i) => i.id)));
      setPhase("review");
    } catch (err) {
      setError(String(err));
      setPhase("idle");
    }
  };

  const handlePurge = async () => {
    setError(null);
    try {
      const chosen = artifacts
        .filter((a) => selectedIds.has(a.id))
        .map((a) => ({
          id: a.id,
          path: a.path,
          preserveRoot: false,
        }));
      const res = await moleApi.executeCleanTargets("purge", chosen, cleanupMethod, dryRun);
      setSummary(res);
      setPhase("done");
    } catch (err) {
      setError(String(err));
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return artifacts;
    return artifacts.filter(
      (a) =>
        a.projectName.toLowerCase().includes(q) ||
        a.artifactName.toLowerCase().includes(q) ||
        a.ecosystem.toLowerCase().includes(q) ||
        a.path.toLowerCase().includes(q),
    );
  }, [artifacts, query]);

  const totalSelectedBytes = useMemo(
    () =>
      artifacts
        .filter((a) => selectedIds.has(a.id))
        .reduce((acc, a) => acc + a.sizeBytes, 0),
    [artifacts, selectedIds],
  );

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            Dev Purge
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Reclaim heavy build outputs (`node_modules`, `target`, `.venv`, `.gradle`). Projects active in the last 7 days stay unselected by default.
          </p>
        </div>
        {phase !== "idle" && phase !== "scanning" && (
          <Button variant="secondary" size="sm" onClick={handleScan}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Rescan Roots</span>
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
                <Layers className="w-5 h-5 text-[#10B981]" />
              </div>
              <div className="text-base font-medium text-[#F3F4F6]">
                Scan developer workspaces
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Mole verifies parent manifests (`package.json`, `Cargo.toml`, `pyproject.toml`) before listing an artifact directory, and never touches `.git` trees. Configure custom roots anytime in History &amp; Rules.
              </p>
            </div>
          </div>
        )}

        {phase === "scanning" && (
          <div className="h-full flex items-center justify-center">
            <div className="w-full max-w-lg rounded-xl border border-[#2A2F3F] bg-[#181B24] p-6 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-[#F3F4F6] font-medium">
                  {progress?.phase || "Walking project directories…"}
                </span>
                <span className="font-mono-tabular text-[#10B981]">
                  {progress?.percent ?? 20}%
                </span>
              </div>
              <Progress value={progress?.percent ?? 20} />
              {progress?.currentPath && (
                <div className="font-mono-tabular text-xs text-[#9CA3AF]">
                  {truncateMiddle(progress.currentPath, 64)}
                </div>
              )}
            </div>
          </div>
        )}

        {phase === "review" && (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#9CA3AF]">Selected build artifacts</div>
                <div className="font-mono-tabular text-3xl font-bold text-[#10B981] mt-0.5">
                  {formatBytes(totalSelectedBytes)}
                </div>
              </div>
              <div className="relative w-72">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-2.5" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter project or ecosystem…"
                  className="pl-9"
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-8 text-center text-sm text-[#9CA3AF]">
                No matching project artifacts found.
              </div>
            ) : (
              <div className="space-y-2 pb-2">
                {filtered.map((item) => {
                  const checked = selectedIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[#2A2F3F] bg-[#181B24] hover:bg-[#1E222D] p-3.5 cursor-pointer transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (v) next.add(item.id);
                              else next.delete(item.id);
                              return next;
                            });
                          }}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13.5px] font-semibold text-[#F3F4F6]">
                              {item.projectName}
                            </span>
                            <Badge variant="default" className="font-mono-tabular">
                              {item.artifactName}
                            </Badge>
                            <Badge variant="muted">{item.ecosystem}</Badge>
                            {item.recentActivity ? (
                              <Badge variant="warning">
                                <Clock className="w-3 h-3" />
                                <span>Active {formatAgeDays(item.modifiedDaysAgo)}</span>
                              </Badge>
                            ) : (
                              <Badge variant="safe">
                                Idle {formatAgeDays(item.modifiedDaysAgo)}
                              </Badge>
                            )}
                          </div>
                          <div className="font-mono-tabular text-xs text-[#9CA3AF] mt-1">
                            {truncateMiddle(item.path, 72)}
                          </div>
                        </div>
                      </div>

                      <div className="text-right font-mono-tabular shrink-0">
                        <div className="text-sm font-semibold text-[#F3F4F6]">
                          {formatBytes(item.sizeBytes)}
                        </div>
                        <div className="text-[11px] text-[#9CA3AF]">
                          {item.fileCount.toLocaleString()} files
                        </div>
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
                {summary.dryRun ? "Purge preview complete" : "Artifacts purged"}
              </div>
              <div className="font-mono-tabular text-3xl font-bold text-[#10B981]">
                {formatBytes(summary.freedBytes)}
              </div>
              <p className="text-xs text-[#9CA3AF]">
                {summary.processedItems.toLocaleString()} files processed ·{" "}
                {summary.skippedItems} retained.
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
          {phase === "review"
            ? `${selectedIds.size} of ${artifacts.length} artifacts selected`
            : "7-day activity guard enabled"}
        </div>
        {phase === "idle" && (
          <Button variant="pill" size="lg" onClick={handleScan}>
            Scan Project Artifacts
          </Button>
        )}
        {phase === "review" && (
          <Button
            variant={dryRun ? "pillBlue" : "pill"}
            size="lg"
            disabled={totalSelectedBytes === 0}
            onClick={handlePurge}
          >
            {dryRun
              ? `Preview Purge (${formatBytes(totalSelectedBytes)})`
              : `Purge Selected (${formatBytes(totalSelectedBytes)})`}
          </Button>
        )}
      </footer>
    </div>
  );
}
