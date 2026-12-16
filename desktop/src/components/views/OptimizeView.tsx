import { useEffect, useState } from "react";
import { CheckCircle2, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { moleApi } from "@/lib/api";
import type { OptimizeTask, OptimizeTaskResult } from "@/types/mole";

interface OptimizeViewProps {
  dryRun: boolean;
}

export function OptimizeView({ dryRun }: OptimizeViewProps) {
  const [tasks, setTasks] = useState<OptimizeTask[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<OptimizeTaskResult[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    void (async () => {
      const list = await moleApi.getOptimizeTasks();
      setTasks(list);
      setSelectedIds(new Set(list.filter((t) => t.recommended).map((t) => t.id)));
    })();
  }, []);

  const handleRun = async () => {
    setRunning(true);
    try {
      const out = await moleApi.executeOptimize(Array.from(selectedIds), dryRun);
      setResults(out);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="h-full flex flex-col justify-between">
      <div className="pb-4">
        <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
          System Optimize
        </h1>
        <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
          Explicit, bounded maintenance tasks that show their exact command or target before execution. No third-party app upgrades or hidden registry tweaks.
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
        {tasks.map((task) => {
          const checked = selectedIds.has(task.id);
          const result = results.find((r) => r.id === task.id);
          return (
            <div
              key={task.id}
              className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 space-y-2.5"
            >
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(v) => {
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        if (v) next.add(task.id);
                        else next.delete(task.id);
                        return next;
                      });
                    }}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-medium text-[#F3F4F6]">
                        {task.name}
                      </span>
                      <Badge variant="muted">{task.category}</Badge>
                    </div>
                    <p className="text-xs text-[#9CA3AF] mt-1">{task.description}</p>
                    <div className="font-mono-tabular text-[11px] text-[#6B7280] mt-1.5">
                      Target: {task.actionDetail}
                    </div>
                  </div>
                </div>
              </label>

              {result && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs flex items-center gap-2 font-mono-tabular ${
                    result.dryRun
                      ? "bg-[#3B82F6]/10 text-[#60A5FA] border border-[#3B82F6]/30"
                      : result.succeeded
                        ? "bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30"
                        : "bg-[#F59E0B]/10 text-[#FBBF24] border border-[#F59E0B]/30"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{result.message}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <footer className="pt-4 mt-2 border-t border-[#2A2F3F] flex items-center justify-between">
        <div className="text-xs text-[#9CA3AF] font-mono-tabular flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5 text-[#10B981]" />
          <span>{selectedIds.size} bounded maintenance tasks selected</span>
        </div>
        <Button
          variant={dryRun ? "pillBlue" : "pill"}
          size="lg"
          disabled={selectedIds.size === 0 || running}
          onClick={() => void handleRun()}
        >
          {dryRun
            ? `Preview Maintenance (${selectedIds.size})`
            : `Run Maintenance (${selectedIds.size})`}
        </Button>
      </footer>
    </div>
  );
}
