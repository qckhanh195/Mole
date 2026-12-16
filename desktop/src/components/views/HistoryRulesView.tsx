import { useEffect, useState } from "react";
import { History, Plus, Save, ShieldCheck, Terminal, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { moleApi } from "@/lib/api";
import { formatBytes, truncateMiddle } from "@/lib/format";
import type {
  CliBridgeStatus,
  OperationRecord,
  WhitelistState,
} from "@/types/mole";

export function HistoryRulesView() {
  const [section, setSection] = useState<"history" | "whitelist" | "cli">("history");
  const [records, setRecords] = useState<OperationRecord[]>([]);
  const [wlState, setWlState] = useState<WhitelistState | null>(null);
  const [entries, setEntries] = useState<string[]>([]);
  const [purgeRoots, setPurgeRoots] = useState<string[]>([]);
  const [newRule, setNewRule] = useState("");
  const [newPurgeRoot, setNewPurgeRoot] = useState("");
  const [cliStatus, setCliStatus] = useState<CliBridgeStatus | null>(null);
  const [cliOutput, setCliOutput] = useState<string>("");
  const [cliRunning, setCliRunning] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reloadAll = async () => {
    setError(null);
    try {
      const [hist, wl, cli] = await Promise.all([
        moleApi.getOperationHistory(150),
        moleApi.getWhitelistState(),
        moleApi.checkMoleCli(),
      ]);
      setRecords(hist);
      setWlState(wl);
      setEntries(wl.entries);
      setPurgeRoots(wl.purgeRoots);
      setCliStatus(cli);
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    void reloadAll();
  }, []);

  const handleSaveRules = async (nextEntries = entries, nextRoots = purgeRoots) => {
    setError(null);
    setSavedNotice(null);
    try {
      const updated = await moleApi.updateWhitelistState(nextEntries, nextRoots);
      setWlState(updated);
      setEntries(updated.entries);
      setPurgeRoots(updated.purgeRoots);
      setSavedNotice("Saved whitelist.txt and purge_paths.txt cleanly.");
    } catch (err) {
      setError(String(err));
    }
  };

  const handleProtectFromHistory = async (path: string) => {
    if (entries.includes(path)) return;
    const next = [...entries, path];
    setEntries(next);
    await handleSaveRules(next, purgeRoots);
    setSection("whitelist");
  };

  const handleRunCliPreset = async (preset: string) => {
    setCliRunning(true);
    setError(null);
    try {
      const out = await moleApi.runMoleCliPreset(preset);
      setCliOutput(out || "(empty stdout)");
    } catch (err) {
      setCliOutput(String(err));
    } finally {
      setCliRunning(false);
    }
  };

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#F3F4F6] tracking-tight">
            History &amp; Protection Rules
          </h1>
          <p className="text-[13.5px] text-[#9CA3AF] mt-0.5">
            Audit `operations.log`, manage protected paths in `whitelist.txt`, configure Dev Purge roots, and bridge to `mo` CLI.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-[#2A2F3F] bg-[#181B24] p-1">
          <button
            type="button"
            onClick={() => setSection("history")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs cursor-pointer transition-colors ${
              section === "history"
                ? "bg-[#222634] text-[#F3F4F6] font-medium"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            <History className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Operation Log ({records.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection("whitelist")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs cursor-pointer transition-colors ${
              section === "whitelist"
                ? "bg-[#222634] text-[#F3F4F6] font-medium"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Whitelist &amp; Roots</span>
          </button>
          <button
            type="button"
            onClick={() => setSection("cli")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs cursor-pointer transition-colors ${
              section === "cli"
                ? "bg-[#222634] text-[#F3F4F6] font-medium"
                : "text-[#9CA3AF] hover:text-[#F3F4F6]"
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-[#3B82F6]" />
            <span>mo CLI Bridge</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#F87171]">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#10B981]">
          {savedNotice}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {section === "history" && (
          <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] overflow-hidden">
            {records.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#9CA3AF]">
                No live operations recorded yet in `%USERPROFILE%\.config\mole\operations.log`. Dry-run previews never modify files or pollute history.
              </div>
            ) : (
              <div className="divide-y divide-[#2A2F3F]/60 font-mono-tabular text-xs">
                {records.map((rec, idx) => (
                  <div
                    key={`${rec.timestamp}-${idx}`}
                    className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-[#1E222D]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant={
                            rec.action === "recycled" || rec.action === "removed" || rec.action === "rebuilt"
                              ? "safe"
                              : rec.action === "skipped"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {rec.action}
                        </Badge>
                        <span className="text-[#F3F4F6] font-medium">
                          {rec.command}
                        </span>
                        <span className="text-[#6B7280]">{rec.timestamp}</span>
                        {rec.sizeBytes > 0 && (
                          <span className="text-[#10B981]">
                            {formatBytes(rec.sizeBytes)}
                          </span>
                        )}
                      </div>
                      <div className="text-[#9CA3AF] truncate">
                        {truncateMiddle(rec.path, 82)}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleProtectFromHistory(rec.path)}
                    >
                      Protect path
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section === "whitelist" && (
          <div className="grid grid-cols-12 gap-4">
            {/* Whitelist Column */}
            <div className="col-span-12 lg:col-span-6 rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 space-y-3">
              <div>
                <div className="text-sm font-semibold text-[#F3F4F6]">
                  Protected Whitelist (`whitelist.txt`)
                </div>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Full directory paths or `*` wildcards (e.g. `*\JetBrains\*`). Protects all descendants across every cleanup command.
                </p>
                {wlState && (
                  <div className="font-mono-tabular text-[11px] text-[#6B7280] mt-1">
                    {wlState.filePath}
                  </div>
                )}
              </div>

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = newRule.trim();
                  if (!val || entries.includes(val)) return;
                  setEntries([...entries, val]);
                  setNewRule("");
                }}
              >
                <Input
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  placeholder="Add path or wildcard pattern…"
                  className="font-mono-tabular text-xs"
                />
                <Button type="submit" variant="secondary" size="sm">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </Button>
              </form>

              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {entries.length === 0 ? (
                  <div className="text-xs text-[#6B7280] py-3">
                    No custom whitelist overrides added yet (built-in OS &amp; credential protections are always active).
                  </div>
                ) : (
                  entries.map((rule) => (
                    <div
                      key={rule}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2F3F] bg-[#12151D] px-3 py-1.5 font-mono-tabular text-xs"
                    >
                      <span className="text-[#F3F4F6] truncate">{rule}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEntries(entries.filter((item) => item !== rule))
                        }
                        className="text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Purge Scan Roots Column */}
            <div className="col-span-12 lg:col-span-6 rounded-xl border border-[#2A2F3F] bg-[#181B24] p-4 space-y-3">
              <div>
                <div className="text-sm font-semibold text-[#F3F4F6]">
                  Dev Purge Project Roots (`purge_paths.txt`)
                </div>
                <p className="text-xs text-[#9CA3AF] mt-0.5">
                  Directories scanned up to 5 levels deep for rebuildable build artifacts (`node_modules`, `target`, `.venv`).
                </p>
              </div>

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = newPurgeRoot.trim();
                  if (!val || purgeRoots.includes(val)) return;
                  setPurgeRoots([...purgeRoots, val]);
                  setNewPurgeRoot("");
                }}
              >
                <Input
                  value={newPurgeRoot}
                  onChange={(e) => setNewPurgeRoot(e.target.value)}
                  placeholder="e.g. D:\project or C:\Users\Admin\GitHub…"
                  className="font-mono-tabular text-xs"
                />
                <Button type="submit" variant="secondary" size="sm">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </Button>
              </form>

              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {purgeRoots.map((root) => (
                  <div
                    key={root}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#2A2F3F] bg-[#12151D] px-3 py-1.5 font-mono-tabular text-xs"
                  >
                    <span className="text-[#F3F4F6] truncate">{root}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPurgeRoots(purgeRoots.filter((item) => item !== root))
                      }
                      className="text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleSaveRules()}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Configuration</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {section === "cli" && (
          <div className="rounded-xl border border-[#2A2F3F] bg-[#181B24] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#F3F4F6]">
                    Mole CLI (`mo`) Bridge
                  </span>
                  {cliStatus?.available ? (
                    <Badge variant="safe">Connected ({cliStatus.binaryName})</Badge>
                  ) : (
                    <Badge variant="muted">Not installed in PATH</Badge>
                  )}
                </div>
                <p className="text-xs text-[#9CA3AF] mt-1">
                  Mole Desktop runs natively in Rust without needing the CLI. If `mo` is installed (`scoop install mole`), you can run read-only JSON &amp; dry-run commands here.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { key: "version", label: "mo --version" },
                { key: "status_json", label: "mo status --json" },
                { key: "analyze_json", label: "mo analyze --json" },
                { key: "history_json", label: "mo history --json" },
                { key: "clean_dry_run", label: "mo clean --dry-run" },
              ].map((btn) => (
                <Button
                  key={btn.key}
                  variant="secondary"
                  size="sm"
                  disabled={cliRunning}
                  className="font-mono-tabular"
                  onClick={() => void handleRunCliPreset(btn.key)}
                >
                  {btn.label}
                </Button>
              ))}
            </div>

            <pre className="rounded-lg border border-[#2A2F3F] bg-[#0F1117] p-4 font-mono-tabular text-xs text-[#9CA3AF] overflow-x-auto max-h-72 whitespace-pre-wrap">
              {cliOutput ||
                cliStatus?.versionOutput ||
                "Select a read-only CLI preset above to inspect raw `mo` output."}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
