import { Channel, invoke } from "@tauri-apps/api/core";
import type {
  AnalyzeReport,
  AppLeftover,
  CleanCategory,
  CleanRunSummary,
  CleanTargetRequest,
  CleanupMethod,
  CliBridgeStatus,
  InstalledApp,
  InstallerItem,
  OperationRecord,
  OptimizeTask,
  OptimizeTaskResult,
  PurgeArtifact,
  ScanProgress,
  SystemStatusSnapshot,
  WhitelistState,
} from "@/types/mole";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const moleApi = {
  async scanClean(onProgress?: (ev: ScanProgress) => void): Promise<CleanCategory[]> {
    if (!isTauriRuntime()) {
      return demoScanClean(onProgress);
    }
    const channel = new Channel<ScanProgress>();
    if (onProgress) {
      channel.onmessage = onProgress;
    }
    return invoke<CleanCategory[]>("scan_clean", { onProgress: channel });
  },

  async executeCleanTargets(
    commandName: string,
    targets: CleanTargetRequest[],
    method: CleanupMethod,
    dryRun: boolean,
  ): Promise<CleanRunSummary> {
    if (!isTauriRuntime()) {
      return {
        runId: `${commandName}-preview`,
        command: commandName,
        dryRun,
        method,
        freedBytes: targets.length * 142_600_000,
        processedItems: targets.length * 48,
        skippedItems: 2,
        failedItems: 0,
        notes: [
          dryRun
            ? "Browser preview mode: Dry-run simulation completed."
            : "Browser preview mode: Launch via Tauri Desktop for real filesystem execution.",
        ],
      };
    }
    return invoke<CleanRunSummary>("execute_clean_targets", {
      commandName,
      targets,
      method,
      dryRun,
    });
  },

  async scanPurge(onProgress?: (ev: ScanProgress) => void): Promise<PurgeArtifact[]> {
    if (!isTauriRuntime()) {
      return demoScanPurge(onProgress);
    }
    const channel = new Channel<ScanProgress>();
    if (onProgress) {
      channel.onmessage = onProgress;
    }
    return invoke<PurgeArtifact[]>("scan_purge", { onProgress: channel });
  },

  async scanInstallers(): Promise<InstallerItem[]> {
    if (!isTauriRuntime()) {
      return [
        {
          id: "inst-1",
          fileName: "Docker Desktop Installer.exe",
          path: "C:\\Users\\Admin\\Downloads\\Docker Desktop Installer.exe",
          sourceGroup: "Downloads",
          extension: "EXE Setup",
          sizeBytes: 618_442_240,
          modifiedDaysAgo: 42,
          defaultSelected: true,
        },
        {
          id: "inst-2",
          fileName: "rustup-init-x64.msi",
          path: "C:\\Users\\Admin\\Downloads\\rustup-init-x64.msi",
          sourceGroup: "Downloads",
          extension: "MSI",
          sizeBytes: 14_820_112,
          modifiedDaysAgo: 21,
          defaultSelected: true,
        },
      ];
    }
    return invoke<InstallerItem[]>("scan_installers");
  },

  async analyzeDisk(path?: string): Promise<AnalyzeReport> {
    if (!isTauriRuntime()) {
      return {
        path: path ?? "",
        parentPath: path ? "" : null,
        isOverview: !path,
        scanStatus: "complete",
        totalSize: 412_800_000_000,
        freeSpace: 198_400_000_000,
        totalFiles: 128_420,
        entries: [
          {
            name: "System (C:\\)",
            path: "C:\\",
            sizeBytes: 248_100_000_000,
            isDir: true,
            fileCount: 0,
            percentOfParent: 62.4,
            categoryHint: "149.2 GB free",
          },
          {
            name: "Projects (D:\\project)",
            path: "D:\\project",
            sizeBytes: 84_200_000_000,
            isDir: true,
            fileCount: 94_120,
            percentOfParent: 51.2,
            categoryHint: "Workspace",
          },
          {
            name: "AppData (Local)",
            path: "C:\\Users\\Admin\\AppData\\Local",
            sizeBytes: 49_800_000_000,
            isDir: true,
            fileCount: 31_880,
            percentOfParent: 30.3,
            categoryHint: "Caches & App State",
          },
          {
            name: "Downloads",
            path: "C:\\Users\\Admin\\Downloads",
            sizeBytes: 18_400_000_000,
            isDir: true,
            fileCount: 642,
            percentOfParent: 11.2,
            categoryHint: "Review Downloads",
          },
        ],
        largeFiles: [
          {
            name: "ubuntu-24.04-desktop-amd64.iso",
            path: "C:\\Users\\Admin\\Downloads\\ubuntu-24.04-desktop-amd64.iso",
            sizeBytes: 5_980_000_000,
            isDir: false,
            fileCount: 1,
            percentOfParent: 3.6,
            categoryHint: "Large File",
          },
        ],
      };
    }
    return invoke<AnalyzeReport>("analyze_disk", { path: path ?? null });
  },

  async getInstalledApps(): Promise<InstalledApp[]> {
    if (!isTauriRuntime()) {
      return [
        {
          id: "Docker Desktop",
          name: "Docker Desktop",
          version: "4.38.0",
          publisher: "Docker Inc.",
          installDate: "20260914",
          installLocation: "C:\\Program Files\\Docker\\Docker",
          uninstallString: "\"C:\\Program Files\\Docker\\Docker\\Docker Desktop Installer.exe\" uninstall",
          source: "Registry (x64)",
          estimatedSizeBytes: 2_840_000_000,
        },
        {
          id: "JetBrains RustRover",
          name: "JetBrains RustRover 2026.2",
          version: "262.1140",
          publisher: "JetBrains s.r.o.",
          installDate: "20261002",
          installLocation: "C:\\Program Files\\JetBrains\\RustRover",
          uninstallString: "\"C:\\Program Files\\JetBrains\\RustRover\\bin\\Uninstall.exe\"",
          source: "Registry (x64)",
          estimatedSizeBytes: 1_960_000_000,
        },
      ];
    }
    return invoke<InstalledApp[]>("get_installed_apps");
  },

  async inspectAppLeftovers(
    appName: string,
    installLocation: string | null,
  ): Promise<AppLeftover[]> {
    if (!isTauriRuntime()) {
      return [];
    }
    return invoke<AppLeftover[]>("inspect_app_leftovers", {
      appName,
      installLocation,
    });
  },

  async launchAppUninstaller(
    appName: string,
    uninstallString: string,
    dryRun: boolean,
  ): Promise<string> {
    if (!isTauriRuntime()) {
      return `[Preview] Would run vendor uninstaller for ${appName}: ${uninstallString}`;
    }
    return invoke<string>("launch_app_uninstaller", {
      appName,
      uninstallString,
      dryRun,
    });
  },

  async getOptimizeTasks(): Promise<OptimizeTask[]> {
    if (!isTauriRuntime()) {
      return [
        {
          id: "flush_dns",
          category: "Network Cache Refresh",
          name: "Flush DNS resolver cache",
          description: "Clears stale local DNS records via `ipconfig /flushdns`.",
          actionDetail: "ipconfig /flushdns",
          requiresAdmin: false,
          recommended: true,
        },
        {
          id: "explorer_thumbcache",
          category: "Shell & Explorer Cache",
          name: "Prune unlocked Explorer thumbnail caches",
          description: "Removes unlocked `thumbcache_*.db` files in Explorer LocalAppData.",
          actionDetail: "%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer\\thumbcache_*.db",
          requiresAdmin: false,
          recommended: true,
        },
      ];
    }
    return invoke<OptimizeTask[]>("get_optimize_tasks");
  },

  async executeOptimize(taskIds: string[], dryRun: boolean): Promise<OptimizeTaskResult[]> {
    if (!isTauriRuntime()) {
      return taskIds.map((id) => ({
        id,
        name: id,
        dryRun,
        succeeded: true,
        skipped: false,
        message: dryRun ? "Preview: ready to execute bounded maintenance task." : "Task completed.",
      }));
    }
    return invoke<OptimizeTaskResult[]>("execute_optimize", { taskIds, dryRun });
  },

  async getSystemStatus(): Promise<SystemStatusSnapshot> {
    if (!isTauriRuntime()) {
      return {
        hostName: "WORKSTATION-WIN11",
        osName: "Windows",
        osVersion: "11 Pro (26100)",
        cpuBrand: "AMD Ryzen 9 / Intel Core Ultra",
        uptimeSeconds: 312_400,
        healthScore: 93,
        healthLabel: "Optimal",
        cpuUsagePercent: 22.4,
        logicalCores: 16,
        perCoreUsage: [34, 18, 29, 12, 41, 15, 22, 19, 27, 14, 16, 20, 31, 11, 17, 25],
        memoryUsedBytes: 17_600_000_000,
        memoryTotalBytes: 34_359_738_368,
        memoryPercent: 51.2,
        swapUsedBytes: 1_200_000_000,
        swapTotalBytes: 8_589_934_592,
        disks: [
          {
            name: "NVMe System",
            mountPoint: "C:\\",
            fileSystem: "NTFS",
            totalBytes: 512_000_000_000,
            availableBytes: 198_400_000_000,
            usedBytes: 313_600_000_000,
            usedPercent: 61.2,
          },
          {
            name: "Workspace",
            mountPoint: "D:\\",
            fileSystem: "NTFS",
            totalBytes: 1_000_000_000_000,
            availableBytes: 482_000_000_000,
            usedBytes: 518_000_000_000,
            usedPercent: 51.8,
          },
        ],
        networkRxBytes: 4_820_110_000,
        networkTxBytes: 912_440_000,
        topProcesses: [
          { pid: 4120, name: "Code.exe", cpuPercent: 11.2, memoryBytes: 1_420_000_000 },
          { pid: 8824, name: "cargo.exe", cpuPercent: 8.4, memoryBytes: 910_000_000 },
          { pid: 2912, name: "msedge.exe", cpuPercent: 4.1, memoryBytes: 1_180_000_000 },
        ],
        collectedAt: new Date().toISOString(),
      };
    }
    return invoke<SystemStatusSnapshot>("get_system_status");
  },

  async getOperationHistory(limit = 120): Promise<OperationRecord[]> {
    if (!isTauriRuntime()) {
      return [];
    }
    return invoke<OperationRecord[]>("get_operation_history", { limit });
  },

  async getWhitelistState(): Promise<WhitelistState> {
    if (!isTauriRuntime()) {
      return {
        filePath: "C:\\Users\\Admin\\.config\\mole\\whitelist.txt",
        entries: [],
        purgeRoots: ["D:\\project"],
      };
    }
    return invoke<WhitelistState>("get_whitelist_state");
  },

  async updateWhitelistState(
    entries: string[],
    purgeRoots: string[],
  ): Promise<WhitelistState> {
    if (!isTauriRuntime()) {
      return {
        filePath: "C:\\Users\\Admin\\.config\\mole\\whitelist.txt",
        entries,
        purgeRoots,
      };
    }
    return invoke<WhitelistState>("update_whitelist_state", {
      entries,
      purgeRoots,
    });
  },

  async checkMoleCli(): Promise<CliBridgeStatus> {
    if (!isTauriRuntime()) {
      return { available: false, binaryName: null, versionOutput: null };
    }
    return invoke<CliBridgeStatus>("check_mole_cli");
  },

  async runMoleCliPreset(preset: string): Promise<string> {
    if (!isTauriRuntime()) {
      return "Mole CLI bridge requires running inside the Tauri desktop host.";
    }
    return invoke<string>("run_mole_cli_preset", { preset });
  },
};

async function demoScanClean(onProgress?: (ev: ScanProgress) => void): Promise<CleanCategory[]> {
  const steps = [
    "User temporary files",
    "Google Chrome HTTP & Code cache",
    "VS Code & Cursor runtime caches",
    "npm & Yarn download caches",
  ];
  for (let i = 0; i < steps.length; i++) {
    onProgress?.({
      phase: steps[i],
      currentPath: `C:\\Users\\Admin\\AppData\\Local\\Temp\\chunk_${i}.tmp`,
      scannedFiles: (i + 1) * 412,
      discoveredBytes: (i + 1) * 580_000_000,
      percent: Math.round(((i + 1) / steps.length) * 100),
    });
    await new Promise((r) => setTimeout(r, 120));
  }
  return [
    {
      id: "user_temp",
      group: "User essentials",
      name: "User temporary files",
      description: "Scratch files and transient installers in %TEMP%",
      risk: "safe",
      sizeBytes: 1_284_500_000,
      fileCount: 1_842,
      targetPaths: ["C:\\Users\\Admin\\AppData\\Local\\Temp"],
      sampleFiles: ["C:\\Users\\Admin\\AppData\\Local\\Temp\\vite-cache-01.tmp"],
      preserveRoot: true,
      requiresAdmin: false,
      defaultSelected: true,
      skippedReason: null,
    },
    {
      id: "chrome_cache",
      group: "Browsers",
      name: "Google Chrome HTTP & Code cache",
      description: "Network cache, V8 bytecode cache, and GPU shader cache (preserves logins & cookies)",
      risk: "safe",
      sizeBytes: 942_100_000,
      fileCount: 3_110,
      targetPaths: ["C:\\Users\\Admin\\AppData\\Local\\Google\\Chrome\\User Data\\Default\\Cache\\Cache_Data"],
      sampleFiles: [],
      preserveRoot: true,
      requiresAdmin: false,
      defaultSelected: true,
      skippedReason: null,
    },
    {
      id: "npm_pnpm_cache",
      group: "Developer tools",
      name: "npm & Yarn download caches",
      description: "Cached registry tarballs in npm-cache and Yarn Cache",
      risk: "rebuildable",
      sizeBytes: 614_800_000,
      fileCount: 2_490,
      targetPaths: ["C:\\Users\\Admin\\AppData\\Local\\npm-cache\\_cacache"],
      sampleFiles: [],
      preserveRoot: true,
      requiresAdmin: false,
      defaultSelected: true,
      skippedReason: null,
    },
  ];
}

async function demoScanPurge(onProgress?: (ev: ScanProgress) => void): Promise<PurgeArtifact[]> {
  onProgress?.({
    phase: "Sizing GameRecommend/node_modules",
    currentPath: "D:\\project\\GameRecommend\\frontend\\node_modules",
    scannedFiles: 18420,
    discoveredBytes: 780_000_000,
    percent: 100,
  });
  return [
    {
      id: "purge-1",
      projectName: "GameRecommend",
      projectRoot: "D:\\project\\GameRecommend\\frontend",
      artifactName: "node_modules",
      ecosystem: "Node.js",
      path: "D:\\project\\GameRecommend\\frontend\\node_modules",
      sizeBytes: 682_400_000,
      fileCount: 24_120,
      modifiedDaysAgo: 38,
      recentActivity: false,
      defaultSelected: true,
    },
    {
      id: "purge-2",
      projectName: "KAlbum",
      projectRoot: "D:\\project\\KAlbum",
      artifactName: "target",
      ecosystem: "Rust / Cargo",
      path: "D:\\project\\KAlbum\\target",
      sizeBytes: 1_940_000_000,
      fileCount: 6_810,
      modifiedDaysAgo: 4,
      recentActivity: true,
      defaultSelected: false,
    },
  ];
}
