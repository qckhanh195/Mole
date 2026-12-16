import { useEffect, useMemo, useState } from "react";
import { ExternalLink, PackageMinus, RefreshCw, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moleApi } from "@/lib/api";
import { formatBytes, truncateMiddle } from "@/lib/format";
import type { AppLeftover, InstalledApp } from "@/types/mole";

interface UninstallerViewProps {
  dryRun: boolean;
}

export function UninstallerView({ dryRun }: UninstallerViewProps) {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedApp, setSelectedApp] = useState<InstalledApp | null>(null);
  const [leftovers, setLeftovers] = useState<AppLeftover[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadApps = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await moleApi.getInstalledApps();
      setApps(list);
      if (list.length > 0 && !selectedApp) {
        await handleSelectApp(list[0]);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectApp = async (app: InstalledApp) => {
    setSelectedApp(app);
    setNotice(null);
    try {
      const found = await moleApi.inspectAppLeftovers(app.name, app.installLocation);
      setLeftovers(found);
    } catch {
      setLeftovers([]);
    }
  };

  useEffect(() => {
    void loadApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.publisher.toLowerCase().includes(q) ||
        a.version.toLowerCase().includes(q),
    );
  }, [apps, query]);

  const handleRunVendorUninstaller = async () => {
    if (!selectedApp?.uninstallString) return;
    setError(null);
    try {
      const msg = await moleApi.launchAppUninstaller(
        selectedApp.name,
        selectedApp.uninstallString,
        dryRun,
      );
      setNotice(msg);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleRecycleLeftovers = async () => {
    if (leftovers.length === 0) return;
    setError(null);
    try {
      const res = await moleApi.executeCleanTargets(
        "uninstall-leftovers",
        leftovers.map((l) => ({ id: l.appName, path: l.path, preserveRoot: false })),
        "recycle_bin",
        dryRun,
      );
      setNotice(
        dryRun
          ? `[Dry-Run] Verified ${formatBytes(res.freedBytes)} of exact app folders eligible for Recycle Bin.`
          : `Moved ${formatBytes(res.freedBytes)} of leftover folders to Recycle Bin.`,
      );
      if (!dryRun && selectedApp) {
        await handleSelectApp(selectedApp);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            App Uninstaller
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Registered Windows applications with official vendor uninstaller launch and exact-match leftover inspection.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-2.5" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search installed apps…"
              className="pl-9"
            />
          </div>
          <Button variant="secondary" size="sm" onClick={() => void loadApps()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#F87171]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#10B981]">
          {notice}
        </div>
      )}

      {/* Split Pane */}
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-4">
        {/* Left Inventory */}
        <div className="col-span-7 rounded-xl border border-[#2A2F3F] bg-[#181B24] overflow-y-auto divide-y divide-[#2A2F3F]/60">
          {loading ? (
            <div className="p-8 text-center font-mono-tabular text-xs text-[#9CA3AF]">
              Querying Windows Registry uninstall hives…
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9CA3AF]">
              No matching installed applications.
            </div>
          ) : (
            filtered.map((app) => {
              const active = selectedApp?.id === app.id && selectedApp?.name === app.name;
              return (
                <button
                  key={`${app.source}-${app.id}-${app.name}`}
                  type="button"
                  onClick={() => void handleSelectApp(app)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active ? "bg-[#222634]" : "hover:bg-[#1E222D]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-[#F3F4F6] truncate">
                      {app.name}
                    </div>
                    <div className="text-xs text-[#9CA3AF] truncate">
                      {app.publisher || "Unknown publisher"}{" "}
                      {app.version ? `· v${app.version}` : ""}
                    </div>
                  </div>
                  <div className="text-right font-mono-tabular shrink-0">
                    <div className="text-xs font-semibold text-[#F3F4F6]">
                      {app.estimatedSizeBytes > 0
                        ? formatBytes(app.estimatedSizeBytes)
                        : "—"}
                    </div>
                    <div className="text-[10.5px] text-[#6B7280]">{app.source}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail & Leftovers */}
        <div className="col-span-5 rounded-xl border border-[#2A2F3F] bg-[#181B24] p-5 flex flex-col justify-between overflow-y-auto">
          {selectedApp ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-semibold text-[#F3F4F6]">
                    {selectedApp.name}
                  </h2>
                  {selectedApp.version && (
                    <Badge variant="muted" className="font-mono-tabular">
                      {selectedApp.version}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  {selectedApp.publisher || "Publisher not listed"}
                </p>
              </div>

              <div className="space-y-2 border-t border-[#2A2F3F] pt-3 text-xs font-mono-tabular">
                <div>
                  <span className="text-[#6B7280]">Estimated size: </span>
                  <span className="text-[#F3F4F6]">
                    {selectedApp.estimatedSizeBytes > 0
                      ? formatBytes(selectedApp.estimatedSizeBytes)
                      : "Unreported in Registry"}
                  </span>
                </div>
                {selectedApp.installLocation && (
                  <div>
                    <div className="text-[#6B7280]">Install folder:</div>
                    <div className="text-[#9CA3AF] break-all mt-0.5">
                      {selectedApp.installLocation}
                    </div>
                  </div>
                )}
                {selectedApp.uninstallString && (
                  <div>
                    <div className="text-[#6B7280]">Vendor uninstaller:</div>
                    <div className="text-[#9CA3AF] break-all mt-0.5">
                      {truncateMiddle(selectedApp.uninstallString, 85)}
                    </div>
                  </div>
                )}
              </div>

              {/* Exact-match associated folders */}
              <div className="space-y-2 border-t border-[#2A2F3F] pt-3">
                <div className="text-xs font-medium text-[#F3F4F6]">
                  Verified associated folders ({leftovers.length})
                </div>
                {leftovers.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">
                    No separate exact-name AppData folders detected (shared vendor folders like Steam/Microsoft are protected).
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {leftovers.map((item) => (
                      <div
                        key={item.path}
                        className="rounded-lg border border-[#2A2F3F] bg-[#12151D] p-2.5 text-xs font-mono-tabular"
                      >
                        <div className="flex justify-between">
                          <span className="text-[#9CA3AF]">{item.locationKind}</span>
                          <span className="text-[#10B981]">
                            {formatBytes(item.sizeBytes)}
                          </span>
                        </div>
                        <div className="text-[#6B7280] truncate mt-0.5">
                          {truncateMiddle(item.path, 52)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="my-auto text-center text-xs text-[#9CA3AF] space-y-2">
              <PackageMinus className="w-6 h-6 text-[#6B7280] mx-auto" />
              <div>Select an installed application to inspect its uninstaller and leftovers.</div>
            </div>
          )}

          {selectedApp && (
            <div className="pt-4 border-t border-[#2A2F3F] space-y-2">
              <Button
                variant={dryRun ? "secondary" : "primary"}
                className="w-full"
                disabled={!selectedApp.uninstallString}
                onClick={() => void handleRunVendorUninstaller()}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>
                  {dryRun ? "Preview Vendor Uninstaller" : "Run Vendor Uninstaller"}
                </span>
              </Button>
              {leftovers.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => void handleRecycleLeftovers()}
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>
                    {dryRun
                      ? "Preview Leftover Recycle"
                      : "Recycle Leftover Folders (Post-Uninstall)"}
                  </span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
