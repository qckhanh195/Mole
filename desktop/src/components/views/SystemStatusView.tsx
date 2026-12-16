import { useEffect, useState } from "react";
import { Activity, Cpu, HardDrive, MemoryStick, Network, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { moleApi } from "@/lib/api";
import { formatBytes, formatUptime } from "@/lib/format";
import type { SystemStatusSnapshot } from "@/types/mole";

interface SystemStatusViewProps {
  initialStatus: SystemStatusSnapshot | null;
  onStatusUpdated: (snap: SystemStatusSnapshot) => void;
}

export function SystemStatusView({
  initialStatus,
  onStatusUpdated,
}: SystemStatusViewProps) {
  const [snap, setSnap] = useState<SystemStatusSnapshot | null>(initialStatus);
  const [liveWatch, setLiveWatch] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const sampleNow = async () => {
    setRefreshing(true);
    try {
      const next = await moleApi.getSystemStatus();
      setSnap(next);
      onStatusUpdated(next);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!snap) void sampleNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!liveWatch) return;
    const timer = setInterval(() => {
      void sampleNow();
    }, 3500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveWatch]);

  return (
    <div className="h-full flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            System Status
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Read-only hardware health dashboard for CPU cores, memory pressure, disk volumes, network counters, and top processes.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[#9CA3AF] cursor-pointer">
            <Switch checked={liveWatch} onCheckedChange={setLiveWatch} />
            <span>Live 3.5s</span>
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void sampleNow()}
            disabled={refreshing}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Sample</span>
          </Button>
        </div>
      </div>

      {!snap ? (
        <div className="flex-1 flex items-center justify-center font-mono-tabular text-sm text-[#9CA3AF]">
          Collecting hardware telemetry…
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
          {/* Health Summary Strip */}
          <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="font-mono-tabular text-[42px] font-bold leading-none text-[#10B981]">
                {snap.healthScore}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#F3F4F6]">
                    {snap.hostName}
                  </span>
                  <Badge variant={snap.healthScore >= 80 ? "safe" : "warning"}>
                    {snap.healthLabel}
                  </Badge>
                </div>
                <div className="text-xs text-[#9CA3AF] font-mono-tabular mt-1">
                  {snap.osName} {snap.osVersion} · {snap.cpuBrand} · Uptime{" "}
                  {formatUptime(snap.uptimeSeconds)}
                </div>
              </div>
            </div>
            <div className="text-right font-mono-tabular text-xs text-[#9CA3AF]">
              <div className="flex items-center justify-end gap-1.5">
                <Network className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>RX {formatBytes(snap.networkRxBytes)}</span>
                <span>·</span>
                <span>TX {formatBytes(snap.networkTxBytes)}</span>
              </div>
              <div className="text-[11px] text-[#6B7280] mt-1">
                {snap.logicalCores} logical cores active
              </div>
            </div>
          </div>

          {/* CPU + Memory Grid */}
          <div className="grid grid-cols-12 gap-4">
            {/* CPU Card */}
            <div className="col-span-12 lg:col-span-6 rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                  <Cpu className="w-4 h-4 text-[#10B981]" />
                  <span>CPU Utilization</span>
                </span>
                <span className="font-mono-tabular text-base font-bold text-[#F3F4F6]">
                  {snap.cpuUsagePercent.toFixed(1)}%
                </span>
              </div>
              <Progress value={snap.cpuUsagePercent} />
              <div className="grid grid-cols-4 gap-2 pt-1">
                {snap.perCoreUsage.slice(0, 16).map((pct, idx) => (
                  <div
                    key={idx}
                    className="rounded-md bg-[#12151D] border border-[#2A2F3F]/70 px-2 py-1.5"
                  >
                    <div className="flex justify-between font-mono-tabular text-[10.5px]">
                      <span className="text-[#6B7280]">C{idx + 1}</span>
                      <span className="text-[#F3F4F6]">{Math.round(pct)}%</span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[#222634] mt-1 overflow-hidden">
                      <div
                        className="h-full bg-[#10B981]"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Memory & Volumes Card */}
            <div className="col-span-12 lg:col-span-6 rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                    <MemoryStick className="w-4 h-4 text-[#3B82F6]" />
                    <span>Physical Memory</span>
                  </span>
                  <span className="font-mono-tabular text-sm font-semibold text-[#F3F4F6]">
                    {formatBytes(snap.memoryUsedBytes)} /{" "}
                    {formatBytes(snap.memoryTotalBytes)} (
                    {snap.memoryPercent.toFixed(1)}%)
                  </span>
                </div>
                <Progress
                  value={snap.memoryPercent}
                  indicatorClassName="bg-[#3B82F6]"
                />
                {snap.swapTotalBytes > 0 && (
                  <div className="font-mono-tabular text-[11px] text-[#9CA3AF]">
                    Pagefile / Swap: {formatBytes(snap.swapUsedBytes)} /{" "}
                    {formatBytes(snap.swapTotalBytes)}
                  </div>
                )}
              </div>

              <div className="border-t border-[#2A2F3F] pt-3 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                  <HardDrive className="w-4 h-4 text-[#10B981]" />
                  <span>Mounted Volumes</span>
                </div>
                {snap.disks.map((d) => (
                  <div key={d.mountPoint} className="space-y-1">
                    <div className="flex justify-between font-mono-tabular text-xs">
                      <span className="text-[#F3F4F6]">
                        {d.mountPoint} {d.name ? `(${d.name})` : ""} · {d.fileSystem}
                      </span>
                      <span className="text-[#9CA3AF]">
                        {formatBytes(d.availableBytes)} free /{" "}
                        {formatBytes(d.totalBytes)}
                      </span>
                    </div>
                    <Progress
                      value={d.usedPercent}
                      indicatorClassName={
                        d.usedPercent > 85 ? "bg-[#F59E0B]" : "bg-[#10B981]"
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Processes Table */}
          <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2A2F3F] flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
                <Activity className="w-4 h-4 text-[#10B981]" />
                <span>Top Active Processes (Read-Only)</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-[#6B7280]">
                CPU % per logical core
              </span>
            </div>
            <div className="divide-y divide-[#2A2F3F]/60 font-mono-tabular text-xs">
              {snap.topProcesses.map((p) => (
                <div
                  key={`${p.pid}-${p.name}`}
                  className="px-4 py-2 flex items-center justify-between gap-4 hover:bg-[#1E222D]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#6B7280] w-14">#{p.pid}</span>
                    <span className="text-[#F3F4F6] truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-6 shrink-0">
                    <span className="text-[#10B981] w-16 text-right">
                      {p.cpuPercent.toFixed(1)}%
                    </span>
                    <span className="text-[#9CA3AF] w-24 text-right">
                      {formatBytes(p.memoryBytes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
