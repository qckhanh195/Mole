import { Eye, ShieldAlert, Trash2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import type { CleanupMethod, SystemStatusSnapshot } from "@/types/mole";
import { formatBytes } from "@/lib/format";

interface TopBarProps {
  dryRun: boolean;
  onDryRunChange: (val: boolean) => void;
  cleanupMethod: CleanupMethod;
  onCleanupMethodChange: (val: CleanupMethod) => void;
  status: SystemStatusSnapshot | null;
}

export function TopBar({
  dryRun,
  onDryRunChange,
  cleanupMethod,
  onCleanupMethodChange,
  status,
}: TopBarProps) {
  return (
    <header className="h-12 shrink-0 border-b border-[#2A2F3F] bg-[#141720] px-6 flex items-center justify-between select-none">
      {/* Left live telemetry pulse */}
      <div className="flex items-center gap-4 text-xs text-[#9CA3AF] font-mono-tabular">
        {status ? (
          <>
            <span>
              CPU{" "}
              <strong className="text-[#F3F4F6] font-medium">
                {status.cpuUsagePercent.toFixed(1)}%
              </strong>
            </span>
            <span className="text-[#2A2F3F]">|</span>
            <span>
              RAM{" "}
              <strong className="text-[#F3F4F6] font-medium">
                {formatBytes(status.memoryUsedBytes)}
              </strong>{" "}
              / {formatBytes(status.memoryTotalBytes)}
            </span>
          </>
        ) : (
          <span>Sampling system metrics…</span>
        )}
      </div>

      {/* Right safety controls */}
      <div className="flex items-center gap-4">
        {/* Deletion mode selector */}
        <div className="flex items-center rounded-lg border border-[#2A2F3F] bg-[#0F1117] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onCleanupMethodChange("recycle_bin")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              cleanupMethod === "recycle_bin"
                ? "bg-[#222634] text-[#F3F4F6] font-medium"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Recycle Bin</span>
          </button>
          <button
            type="button"
            onClick={() => onCleanupMethodChange("permanent")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              cleanupMethod === "permanent"
                ? "bg-[#EF4444]/15 text-[#F87171] font-medium"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Permanent</span>
          </button>
        </div>

        {/* Dry-Run master toggle */}
        <label className="flex items-center gap-2.5 cursor-pointer">
          <Switch checked={dryRun} onCheckedChange={onDryRunChange} />
          {dryRun ? (
            <Badge variant="blue" className="py-1 px-2.5">
              <Eye className="w-3 h-3" />
              <span>Dry-Run Preview</span>
            </Badge>
          ) : (
            <Badge variant="safe" className="py-1 px-2.5">
              <span>Live Execution</span>
            </Badge>
          )}
        </label>
      </div>
    </header>
  );
}
