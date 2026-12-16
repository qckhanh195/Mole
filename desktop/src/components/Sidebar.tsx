import {
  Activity,
  Archive,
  Cpu,
  FolderSearch,
  HardDrive,
  Layers,
  PackageMinus,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { CliBridgeStatus, ModuleKey, SystemStatusSnapshot } from "@/types/mole";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

interface SidebarProps {
  active: ModuleKey;
  onSelect: (key: ModuleKey) => void;
  status: SystemStatusSnapshot | null;
  cliStatus: CliBridgeStatus | null;
}

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ key: ModuleKey; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    heading: "Cleanup",
    items: [
      { key: "clean", label: "Deep Clean", icon: Sparkles },
      { key: "purge", label: "Dev Purge", icon: Layers },
      { key: "installers", label: "Installers", icon: Archive },
    ],
  },
  {
    heading: "Inspect & Maintain",
    items: [
      { key: "analyze", label: "Disk Analyzer", icon: FolderSearch },
      { key: "uninstall", label: "App Uninstaller", icon: PackageMinus },
      { key: "optimize", label: "Optimize", icon: Wrench },
      { key: "status", label: "System Status", icon: Activity },
    ],
  },
  {
    heading: "Safety",
    items: [{ key: "history", label: "History & Rules", icon: ShieldCheck }],
  },
];

export function Sidebar({ active, onSelect, status, cliStatus }: SidebarProps) {
  const primaryDisk = status?.disks?.[0];

  return (
    <aside className="w-[232px] shrink-0 bg-[#181B24] border-r border-[#2A2F3F] flex flex-col justify-between select-none">
      <div className="p-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2 py-2 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#0F1117] border border-[#2A2F3F] flex items-center justify-center">
              <div className="w-2.5 h-2.5 rotate-45 bg-[#10B981]" />
            </div>
            <div>
              <div className="text-[15px] font-semibold tracking-tight text-[#F3F4F6] leading-none">
                Mole
              </div>
              <div className="text-[11px] text-[#9CA3AF] mt-0.5 font-mono-tabular">
                Desktop v1.0
              </div>
            </div>
          </div>
          {status && (
            <span
              title={`Health: ${status.healthLabel}`}
              className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-[#10B981]/12 text-[#10B981] border border-[#10B981]/30"
            >
              ● {status.healthScore}
            </span>
          )}
        </div>

        {/* Navigation Groups */}
        <div className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#6B7280]">
                {group.heading}
              </div>
              <nav className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = active === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onSelect(item.key)}
                      className={cn(
                        "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13.5px] transition-colors cursor-pointer text-left",
                        isActive
                          ? "bg-[#222634] text-[#F3F4F6] font-medium border border-[#2A2F3F]"
                          : "text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#222634]/50 border border-transparent",
                      )}
                    >
                      <Icon
                        className={cn(
                          "w-4 h-4 shrink-0",
                          isActive ? "text-[#10B981]" : "text-[#6B7280]",
                        )}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Telemetry Card */}
      <div className="p-3.5 border-t border-[#2A2F3F] bg-[#141720] space-y-2.5">
        {primaryDisk ? (
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="flex items-center gap-1.5 text-[#9CA3AF]">
                <HardDrive className="w-3.5 h-3.5 text-[#6B7280]" />
                <span>{primaryDisk.mountPoint}</span>
              </span>
              <span className="font-mono-tabular text-[#F3F4F6]">
                {formatBytes(primaryDisk.availableBytes)} free
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#222634] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  primaryDisk.usedPercent > 85 ? "bg-[#F59E0B]" : "bg-[#10B981]",
                )}
                style={{ width: `${Math.min(100, primaryDisk.usedPercent)}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
            <Cpu className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Rust Native Engine Ready</span>
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-[#6B7280] font-mono-tabular">
          <span>Rust + Tauri v2</span>
          <span>{cliStatus?.available ? "mo CLI linked" : "Standalone"}</span>
        </div>
      </div>
    </aside>
  );
}
