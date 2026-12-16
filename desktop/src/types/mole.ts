export type CleanupMethod = "recycle_bin" | "permanent";
export type RiskLevel = "safe" | "rebuildable" | "review" | "protected";
export type ScanStatus = "complete" | "partial" | "unavailable";

export type ModuleKey =
  | "clean"
  | "purge"
  | "installers"
  | "analyze"
  | "uninstall"
  | "optimize"
  | "status"
  | "history"
  | "settings";

export interface ScanProgress {
  phase: string;
  currentPath: string;
  scannedFiles: number;
  discoveredBytes: number;
  percent: number;
}

export interface CleanCategory {
  id: string;
  group: string;
  name: string;
  description: string;
  risk: RiskLevel;
  sizeBytes: number;
  fileCount: number;
  targetPaths: string[];
  sampleFiles: string[];
  preserveRoot: boolean;
  requiresAdmin: boolean;
  defaultSelected: boolean;
  skippedReason: string | null;
}

export interface CleanTargetRequest {
  id: string;
  path: string;
  preserveRoot: boolean;
}

export interface CleanRunSummary {
  runId: string;
  command: string;
  dryRun: boolean;
  method: CleanupMethod;
  freedBytes: number;
  processedItems: number;
  skippedItems: number;
  failedItems: number;
  notes: string[];
}

export interface PurgeArtifact {
  id: string;
  projectName: string;
  projectRoot: string;
  artifactName: string;
  ecosystem: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  modifiedDaysAgo: number;
  recentActivity: boolean;
  defaultSelected: boolean;
}

export interface InstallerItem {
  id: string;
  fileName: string;
  path: string;
  sourceGroup: string;
  extension: string;
  sizeBytes: number;
  modifiedDaysAgo: number;
  defaultSelected: boolean;
}

export interface DiskEntry {
  name: string;
  path: string;
  sizeBytes: number;
  isDir: boolean;
  fileCount: number;
  percentOfParent: number;
  categoryHint: string | null;
}

export interface AnalyzeReport {
  path: string;
  parentPath: string | null;
  isOverview: boolean;
  scanStatus: ScanStatus;
  totalSize: number;
  freeSpace: number;
  totalFiles: number;
  entries: DiskEntry[];
  largeFiles: DiskEntry[];
}

export interface InstalledApp {
  id: string;
  name: string;
  version: string;
  publisher: string;
  installDate: string;
  installLocation: string | null;
  uninstallString: string | null;
  source: string;
  estimatedSizeBytes: number;
  iconDataUrl: string | null;
}

export interface AppLeftover {
  appName: string;
  locationKind: string;
  path: string;
  sizeBytes: number;
}

export interface OptimizeTask {
  id: string;
  category: string;
  name: string;
  description: string;
  actionDetail: string;
  requiresAdmin: boolean;
  recommended: boolean;
}

export interface OptimizeTaskResult {
  id: string;
  name: string;
  dryRun: boolean;
  succeeded: boolean;
  skipped: boolean;
  message: string;
}

export interface DiskVolumeMetric {
  name: string;
  mountPoint: string;
  fileSystem: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  usedPercent: number;
}

export interface ProcessMetric {
  pid: number;
  name: string;
  cpuPercent: number;
  memoryBytes: number;
}

export interface SystemStatusSnapshot {
  hostName: string;
  osName: string;
  osVersion: string;
  cpuBrand: string;
  uptimeSeconds: number;
  healthScore: number;
  healthLabel: string;
  cpuUsagePercent: number;
  logicalCores: number;
  perCoreUsage: number[];
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  memoryPercent: number;
  swapUsedBytes: number;
  swapTotalBytes: number;
  disks: DiskVolumeMetric[];
  networkRxBytes: number;
  networkTxBytes: number;
  topProcesses: ProcessMetric[];
  collectedAt: string;
}

export interface OperationRecord {
  timestamp: string;
  runId: string;
  command: string;
  action: string;
  sizeBytes: number;
  path: string;
  detail: string;
}

export interface WhitelistState {
  filePath: string;
  entries: string[];
  purgeRoots: string[];
}

export interface CliBridgeStatus {
  available: boolean;
  binaryName: string | null;
  versionOutput: string | null;
}
