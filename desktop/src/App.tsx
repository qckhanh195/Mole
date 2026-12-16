import { useEffect, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { DeepCleanView } from "@/components/views/DeepCleanView";
import { DevPurgeView } from "@/components/views/DevPurgeView";
import { DiskAnalyzerView } from "@/components/views/DiskAnalyzerView";
import { HistoryRulesView } from "@/components/views/HistoryRulesView";
import { InstallersView } from "@/components/views/InstallersView";
import { OptimizeView } from "@/components/views/OptimizeView";
import { SystemStatusView } from "@/components/views/SystemStatusView";
import { UninstallerView } from "@/components/views/UninstallerView";
import { moleApi } from "@/lib/api";
import type {
  CleanupMethod,
  CliBridgeStatus,
  ModuleKey,
  SystemStatusSnapshot,
} from "@/types/mole";

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleKey>("clean");
  // Safe-by-default: start with Dry-Run Preview ON and Recycle Bin routing ON
  const [dryRun, setDryRun] = useState<boolean>(true);
  const [cleanupMethod, setCleanupMethod] = useState<CleanupMethod>("recycle_bin");
  const [status, setStatus] = useState<SystemStatusSnapshot | null>(null);
  const [cliStatus, setCliStatus] = useState<CliBridgeStatus | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [sys, cli] = await Promise.all([
          moleApi.getSystemStatus(),
          moleApi.checkMoleCli(),
        ]);
        setStatus(sys);
        setCliStatus(cli);
      } catch {
        // Non-fatal startup telemetry probe
      }
    })();
  }, []);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0F1117] text-[#F3F4F6]">
      <Sidebar
        active={activeModule}
        onSelect={setActiveModule}
        status={status}
        cliStatus={cliStatus}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          dryRun={dryRun}
          onDryRunChange={setDryRun}
          cleanupMethod={cleanupMethod}
          onCleanupMethodChange={setCleanupMethod}
          status={status}
        />

        <main className="flex-1 min-h-0 px-7 py-5 overflow-hidden">
          {activeModule === "clean" && (
            <DeepCleanView
              dryRun={dryRun}
              cleanupMethod={cleanupMethod}
              onOpenHistory={() => setActiveModule("history")}
            />
          )}
          {activeModule === "purge" && (
            <DevPurgeView dryRun={dryRun} cleanupMethod={cleanupMethod} />
          )}
          {activeModule === "installers" && <InstallersView dryRun={dryRun} />}
          {activeModule === "analyze" && <DiskAnalyzerView dryRun={dryRun} />}
          {activeModule === "uninstall" && <UninstallerView dryRun={dryRun} />}
          {activeModule === "optimize" && <OptimizeView dryRun={dryRun} />}
          {activeModule === "status" && (
            <SystemStatusView
              initialStatus={status}
              onStatusUpdated={setStatus}
            />
          )}
          {activeModule === "history" && <HistoryRulesView />}
        </main>
      </div>
    </div>
  );
}
