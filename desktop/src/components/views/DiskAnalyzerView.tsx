import { useEffect, useState } from "react";
import { ArrowUp, FileText, Folder, Home, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moleApi } from "@/lib/api";
import { formatBytes, truncateMiddle } from "@/lib/format";
import type { AnalyzeReport, DiskEntry } from "@/types/mole";

interface DiskAnalyzerViewProps {
  dryRun: boolean;
}

export function DiskAnalyzerView({ dryRun }: DiskAnalyzerViewProps) {
  const [report, setReport] = useState<AnalyzeReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"entries" | "large">("entries");
  const [customPath, setCustomPath] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLocation = async (target?: string) => {
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const res = await moleApi.analyzeDisk(target);
      setReport(res);
      setCustomPath(res.path);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLocation(undefined);
  }, []);

  const handleRecycleEntry = async (entry: DiskEntry) => {
    setError(null);
    setMessage(null);
    try {
      const summary = await moleApi.executeCleanTargets(
        "analyze",
        [{ id: entry.name, path: entry.path, preserveRoot: false }],
        "recycle_bin",
        dryRun,
      );
      if (dryRun) {
        setMessage(
          `[Dry-Run] Verified ${entry.name} (${formatBytes(summary.freedBytes)}) can be moved to Recycle Bin.`,
        );
      } else {
        setMessage(`Moved ${entry.name} (${formatBytes(summary.freedBytes)}) to Recycle Bin.`);
        await loadLocation(report?.isOverview ? undefined : report?.path);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  const rows = tab === "entries" ? (report?.entries ?? []) : (report?.largeFiles ?? []);

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="space-y-3 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
              Disk Analyzer
            </h1>
            <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
              Interactive disk explorer with proportional bars, directory drill-down, and Recycle Bin cleanup.
            </p>
          </div>
          {report && (
            <div className="text-right font-mono-tabular">
              <div className="text-xs text-[#9CA3AF]">Available across drives</div>
              <div className="text-lg font-bold text-[#10B981]">
                {formatBytes(report.freeSpace)} free
              </div>
            </div>
          )}
        </div>

        {/* Navigation Bar */}
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadLocation(undefined)}
            disabled={loading}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Overview</span>
          </Button>
          {report && !report.isOverview && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void loadLocation(report.parentPath ?? undefined)}
              disabled={loading}
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Up</span>
            </Button>
          )}
          <form
            className="flex-1 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void loadLocation(customPath || undefined);
            }}
          >
            <Input
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="Overview (or enter folder path, e.g. D:\project)…"
              className="font-mono-tabular text-xs"
            />
            <Button type="submit" variant="secondary" size="sm" disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Inspect</span>
            </Button>
          </form>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab("entries")}
              className={`px-3 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                tab === "entries"
                  ? "bg-[#222634] text-[#F3F4F6] border border-[#2A2F3F] font-medium"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              Directories &amp; Items ({report?.entries.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("large")}
              className={`px-3 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                tab === "large"
                  ? "bg-[#222634] text-[#F3F4F6] border border-[#2A2F3F] font-medium"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              Large Files &ge; 20 MB ({report?.largeFiles.length ?? 0})
            </button>
          </div>
          {report && (
            <div className="flex items-center gap-2 font-mono-tabular text-xs text-[#9CA3AF]">
              <span>Measured: {formatBytes(report.totalSize)}</span>
              {report.scanStatus === "partial" && (
                <Badge variant="warning">Partial (bounded depth)</Badge>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#F87171]">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-3 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#10B981]">
          {message}
        </div>
      )}

      {/* Entries Table */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
        {loading ? (
          <div className="h-full flex items-center justify-center font-mono-tabular text-sm text-[#9CA3AF]">
            Measuring directory tree in parallel…
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-8 text-center text-sm text-[#9CA3AF]">
            No entries found in this view.
          </div>
        ) : (
          rows.map((entry) => (
            <div
              key={entry.path}
              className="group rounded-xl border border-[#2A2F3F] bg-[#181B24] hover:bg-[#1E222D] px-4 py-2.5 flex items-center justify-between gap-4 transition-colors"
            >
              <div
                onClick={() => {
                  if (entry.isDir) void loadLocation(entry.path);
                }}
                className={`flex items-center gap-3 min-w-0 flex-1 ${
                  entry.isDir ? "cursor-pointer" : ""
                }`}
              >
                {entry.isDir ? (
                  <Folder className="w-4 h-4 text-[#10B981] shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-[#60A5FA] shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium text-[#F3F4F6] truncate">
                      {entry.name}
                    </span>
                    {entry.categoryHint && (
                      <Badge variant="muted">{entry.categoryHint}</Badge>
                    )}
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[#6B7280] truncate">
                    {truncateMiddle(entry.path, 66)}
                  </div>
                </div>
              </div>

              {/* Proportional bar */}
              <div className="w-36 hidden md:block">
                <div className="h-2 w-full rounded-full bg-[#222634] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#10B981]"
                    style={{ width: `${Math.max(2, entry.percentOfParent)}%` }}
                  />
                </div>
                <div className="font-mono-tabular text-[10.5px] text-[#6B7280] text-right mt-0.5">
                  {entry.percentOfParent.toFixed(1)}%
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right font-mono-tabular min-w-[84px]">
                  <div className="text-sm font-semibold text-[#F3F4F6]">
                    {formatBytes(entry.sizeBytes)}
                  </div>
                  {entry.fileCount > 0 && (
                    <div className="text-[11px] text-[#9CA3AF]">
                      {entry.fileCount.toLocaleString()} files
                    </div>
                  )}
                </div>

                {!report?.isOverview && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={dryRun ? "Preview Recycle Bin move" : "Move to Recycle Bin"}
                    onClick={() => void handleRecycleEntry(entry)}
                  >
                    <Trash2 className="w-4 h-4 text-[#9CA3AF] hover:text-[#EF4444]" />
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
