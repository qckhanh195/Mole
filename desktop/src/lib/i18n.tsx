import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { CleanupMethod } from "@/types/mole";

export type Language = "vi" | "en";
export type ThemeMode = "dark" | "light" | "system";

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  animationsEnabled: boolean;
  defaultDryRun: boolean;
  defaultCleanupMethod: CleanupMethod;
  statusIntervalMs: number;
}

const STORAGE_KEY = "mole_desktop_settings_v1";

const DEFAULT_SETTINGS: AppSettings = {
  language: "vi",
  theme: "dark",
  animationsEnabled: true,
  defaultDryRun: true,
  defaultCleanupMethod: "recycle_bin",
  statusIntervalMs: 3500,
};

const TRANSLATIONS = {
  en: {
    nav: {
      groupCleanup: "Cleanup",
      groupInspect: "Inspect & Maintain",
      groupSafety: "System & Safety",
      clean: "Deep Clean",
      purge: "Dev Purge",
      installers: "Installers",
      analyze: "Disk Analyzer",
      uninstall: "App Uninstaller",
      optimize: "Optimize",
      status: "System Status",
      history: "History & Rules",
      settings: "Settings",
      free: "free",
      engineReady: "Rust Native Engine",
      cliLinked: "mo CLI linked",
      standalone: "Standalone",
    },
    topbar: {
      sampling: "Sampling system metrics…",
      recycleBin: "Recycle Bin",
      permanent: "Permanent",
      dryRun: "Dry-Run Preview",
      liveExec: "Live Execution",
      switchTheme: "Toggle Light / Dark theme",
      switchLang: "Switch language",
    },
    common: {
      rescan: "Rescan",
      files: "files",
      all: "All",
      selected: "selected",
      working: "Working…",
      scanAgain: "Scan again",
      backToList: "Back to review list",
      add: "Add",
      save: "Save Configuration",
    },
    clean: {
      title: "Deep Clean",
      subtitle:
        "Inspect rebuildable user caches, browser HTTP caches, crash dumps, and toolchain scratch files.",
      strataCaption:
        "Move the pointer across the storage strata to inspect sectors, or start a system scan.",
      scanningTitle: "Scanning cache directories…",
      simulatingTitle: "Simulating dry-run cleanup…",
      cleaningTitle: "Cleaning selected cache targets…",
      filesMeasured: "files measured",
      found: "found",
      reclaimableLabel: "Selected reclaimable space",
      acrossCategories: "categories selected",
      emptyGroup: "No reclaimable cache files were detected in this group.",
      redownloadBadge: "Redownload / Rebuild",
      adminBadge: "Admin Required",
      targetRoots: "Target roots",
      sampleFiles: "Sample files",
      donePreviewTitle: "Dry-run preview complete",
      doneLiveTitle: "Cleanup complete",
      donePreviewSub: "Verified reclaimable volume (zero files deleted)",
      doneRecycleSub: "Moved safely to Windows Recycle Bin",
      donePermSub: "Permanently removed from disk",
      processed: "Processed",
      retained: "Retained / In-use",
      runId: "Run ID",
      inspectLog: "Inspect operations.log",
      footerGuard: "Protected by PathGuard & whitelist.txt",
      ctaScan: "Scan System Caches",
      ctaPreview: "Preview Clean",
      ctaRecycle: "Recycle Selected",
      ctaPermanent: "Clean Permanently",
    },
    purge: {
      title: "Dev Purge",
      subtitle:
        "Reclaim heavy build outputs (node_modules, target, .venv, .gradle). Projects active in the last 7 days stay unselected by default.",
      idleTitle: "Scan developer workspaces",
      idleDesc:
        "Mole verifies parent manifests (package.json, Cargo.toml, pyproject.toml) before listing an artifact directory, and never touches .git trees.",
      selectedLabel: "Selected build artifacts",
      filterPlaceholder: "Filter project or ecosystem…",
      noMatch: "No matching project artifacts found.",
      activeBadge: "Active",
      idleBadge: "Idle",
      donePreview: "Purge preview complete",
      doneLive: "Artifacts purged",
      guardNote: "7-day activity guard enabled",
      ctaScan: "Scan Project Artifacts",
      ctaPreview: "Preview Purge",
      ctaPurge: "Purge Selected",
    },
    installers: {
      title: "Installer Packages",
      subtitle:
        "Find setup archives (.msi, .exe setups, .msix, .iso) in Downloads, Desktop, Scoop, and WinGet caches. Selected items move to the Recycle Bin.",
      idleTitle: "Locate leftover setup files",
      idleDesc:
        "Installers older than 14 days are pre-selected; recent downloads stay unchecked so active setups are never interrupted.",
      scanning: "Scanning Downloads, Desktop, Scoop & WinGet caches…",
      selectedSize: "Selected installer size",
      empty:
        "No leftover installer files (>= 256 KB) found in Downloads, Desktop, or package caches.",
      old: "old",
      donePreview: "Installer preview complete",
      doneLive: "Installers moved to Recycle Bin",
      footerNote: "Always routed to Recycle Bin for safe recovery",
      ctaScan: "Find Installers",
      ctaPreview: "Preview Recycle",
      ctaRecycle: "Recycle Installers",
    },
    analyze: {
      title: "Disk Analyzer",
      subtitle:
        "Interactive disk explorer with proportional bars, directory drill-down, and Recycle Bin cleanup.",
      availAcross: "Available across drives",
      overview: "Overview",
      up: "Up",
      pathPlaceholder: "Overview (or enter folder path, e.g. D:\\project)…",
      inspect: "Inspect",
      tabDirs: "Directories & Items",
      tabLarge: "Large Files >= 20 MB",
      measured: "Measured",
      partial: "Partial (bounded depth)",
      measuring: "Measuring directory tree in parallel…",
      empty: "No entries found in this view.",
    },
    uninstall: {
      title: "App Uninstaller",
      subtitle:
        "Registered Windows applications with native app icons, official vendor uninstaller launch, and exact-match leftover inspection.",
      searchPlaceholder: "Search installed apps…",
      loading: "Querying Windows Registry & extracting app icons…",
      empty: "No matching installed applications.",
      unknownPub: "Unknown publisher",
      estSize: "Estimated size",
      unreported: "Unreported in Registry",
      installFolder: "Install folder",
      vendorCmd: "Vendor uninstaller",
      associatedFolders: "Verified associated folders",
      noLeftovers:
        "No separate exact-name AppData folders detected (shared vendor roots like Steam/Microsoft stay protected).",
      selectPrompt:
        "Select an installed application to inspect its uninstaller and leftovers.",
      previewVendor: "Preview Vendor Uninstaller",
      runVendor: "Run Vendor Uninstaller",
      previewLeftovers: "Preview Leftover Recycle",
      recycleLeftovers: "Recycle Leftover Folders (Post-Uninstall)",
    },
    optimize: {
      title: "System Optimize",
      subtitle:
        "Explicit, bounded maintenance tasks that show their exact command or target before execution.",
      target: "Target",
      tasksSelected: "bounded maintenance tasks selected",
      ctaPreview: "Preview Maintenance",
      ctaRun: "Run Maintenance",
    },
    status: {
      title: "System Status",
      subtitle:
        "Read-only hardware health dashboard for CPU cores, memory pressure, disk volumes, network counters, and top processes.",
      liveWatch: "Auto-refresh",
      sample: "Sample",
      collecting: "Collecting hardware telemetry…",
      uptime: "Uptime",
      coresActive: "logical cores active",
      cpuTitle: "CPU Utilization",
      memTitle: "Physical Memory",
      volumesTitle: "Mounted Volumes",
      procTitle: "Top Active Processes (Read-Only)",
      procHint: "CPU % per logical core",
    },
    history: {
      title: "History & Protection Rules",
      subtitle:
        "Audit operations.log, manage protected paths in whitelist.txt, configure Dev Purge roots, and bridge to mo CLI.",
      tabHistory: "Operation Log",
      tabWhitelist: "Whitelist & Roots",
      tabCli: "mo CLI Bridge",
      emptyHistory:
        "No live operations recorded yet in operations.log. Dry-run previews never modify files or pollute history.",
      protectPath: "Protect path",
      wlTitle: "Protected Whitelist (whitelist.txt)",
      wlDesc:
        "Full directory paths or * wildcards (e.g. *\\JetBrains\\*). Protects all descendants across every cleanup command.",
      wlPlaceholder: "Add path or wildcard pattern…",
      wlEmpty:
        "No custom whitelist overrides added yet (built-in OS & credential protections are always active).",
      rootsTitle: "Dev Purge Project Roots (purge_paths.txt)",
      rootsDesc:
        "Directories scanned up to 5 levels deep for rebuildable build artifacts (node_modules, target, .venv).",
      rootsPlaceholder: "e.g. D:\\project or C:\\Users\\Admin\\GitHub…",
      savedMsg: "Saved whitelist.txt and purge_paths.txt cleanly.",
      cliTitle: "Mole CLI (mo) Bridge",
      cliConnected: "Connected",
      cliMissing: "Not installed in PATH",
      cliDesc:
        "Mole runs natively in Rust without needing the CLI. If mo is installed, you can run read-only JSON & dry-run commands here.",
      cliEmpty: "Select a read-only CLI preset above to inspect raw mo output.",
    },
    settings: {
      title: "Settings",
      subtitle:
        "Customize theme appearance, interface language, motion effects, and default cleanup safety preferences.",
      appearanceSection: "Appearance & Language",
      themeLabel: "Color theme",
      themeDesc: "Switch between high-contrast Obsidian Dark, Daylight Light, or follow Windows system theme.",
      themeDark: "Dark",
      themeLight: "Light",
      themeSystem: "System",
      langLabel: "Interface language",
      langDesc: "Choose English or Vietnamese across all views and controls.",
      animLabel: "Scan & cleanup animations",
      animDesc: "Show radar sweep while scanning, shredder sweep while deleting, and smooth byte counters.",
      safetySection: "Default Safety Behavior",
      defaultDryRunLabel: "Start with Dry-Run Preview enabled",
      defaultDryRunDesc: "When enabled, Mole boots in preview-only mode until you switch to Live Execution in the top bar.",
      defaultMethodLabel: "Default removal routing",
      defaultMethodDesc: "Prefer Windows Recycle Bin for easy recovery, or Permanent deletion.",
      telemetrySection: "Telemetry & Storage",
      refreshRateLabel: "System Status auto-refresh interval",
      refreshRateDesc: "How frequently CPU, RAM, disk, and process metrics update when viewing System Status.",
      resetBtn: "Restore Default Settings",
      resetDone: "Settings restored to defaults.",
    },
  },
  vi: {
    nav: {
      groupCleanup: "Dọn dẹp",
      groupInspect: "Phân tích & Bảo trì",
      groupSafety: "Hệ thống & An toàn",
      clean: "Dọn rác sâu",
      purge: "Dọn dự án Dev",
      installers: "Bộ cài đặt",
      analyze: "Phân tích ổ đĩa",
      uninstall: "Gỡ ứng dụng",
      optimize: "Tối ưu hệ thống",
      status: "Trạng thái máy",
      history: "Lịch sử & Bảo vệ",
      settings: "Cài đặt",
      free: "trống",
      engineReady: "Nhân Rust Native",
      cliLinked: "Đã nối mo CLI",
      standalone: "Độc lập",
    },
    topbar: {
      sampling: "Đang đo thông số hệ thống…",
      recycleBin: "Thùng rác",
      permanent: "Xoá vĩnh viễn",
      dryRun: "Xem thử (Dry-Run)",
      liveExec: "Thực thi thật",
      switchTheme: "Đổi giao diện Sáng / Tối",
      switchLang: "Đổi ngôn ngữ Anh / Việt",
    },
    common: {
      rescan: "Quét lại",
      files: "tệp",
      all: "Tất cả",
      selected: "đã chọn",
      working: "Đang xử lý…",
      scanAgain: "Quét lại",
      backToList: "Quay lại danh sách",
      add: "Thêm",
      save: "Lưu cấu hình",
    },
    clean: {
      title: "Dọn rác chuyên sâu",
      subtitle:
        "Quét bộ nhớ đệm người dùng, cache trình duyệt, tệp ghi lỗi (crash dumps) và bộ đệm công cụ lập trình.",
      strataCaption:
        "Di chuột trên bề mặt khối lưu trữ để kiểm tra phân vùng, hoặc bấm bắt đầu quét hệ thống.",
      scanningTitle: "Đang quét đa luồng các thư mục đệm…",
      simulatingTitle: "Đang mô phỏng dọn dẹp (Dry-Run)…",
      cleaningTitle: "Đang dọn dẹp các mục đã chọn…",
      filesMeasured: "tệp đã đo",
      found: "phát hiện",
      reclaimableLabel: "Dung lượng có thể giải phóng",
      acrossCategories: "danh mục đã chọn",
      emptyGroup: "Không phát hiện tệp rác nào trong nhóm này.",
      redownloadBadge: "Tự tạo lại / Tải lại",
      adminBadge: "Cần quyền Admin",
      targetRoots: "Thư mục đích",
      sampleFiles: "Tệp mẫu",
      donePreviewTitle: "Hoàn tất xem thử (Dry-Run)",
      doneLiveTitle: "Dọn dẹp hoàn tất!",
      donePreviewSub: "Dung lượng kiểm chứng (không có tệp nào bị xoá)",
      doneRecycleSub: "Đã chuyển an toàn vào Thùng rác Windows",
      donePermSub: "Đã xoá vĩnh viễn khỏi ổ đĩa",
      processed: "Đã xử lý",
      retained: "Giữ lại / Đang mở",
      runId: "Mã phiên",
      inspectLog: "Xem nhật ký operations.log",
      footerGuard: "Bảo vệ bởi PathGuard & whitelist.txt",
      ctaScan: "Quét Rác Hệ Thống",
      ctaPreview: "Xem thử dọn dẹp",
      ctaRecycle: "Chuyển vào Thùng rác",
      ctaPermanent: "Xoá vĩnh viễn",
    },
    purge: {
      title: "Dọn thư mục Build (Dev Purge)",
      subtitle:
        "Thu hồi dung lượng lớn từ node_modules, target, .venv, .gradle. Các dự án vừa code trong 7 ngày qua sẽ tự động bỏ chọn.",
      idleTitle: "Quét thư mục dự án lập trình",
      idleDesc:
        "Mole đối chiếu tệp cấu hình gốc (package.json, Cargo.toml, pyproject.toml) trước khi liệt kê và tuyệt đối không chạm vào .git.",
      selectedLabel: "Dung lượng build đã chọn",
      filterPlaceholder: "Tìm theo tên dự án hoặc công nghệ…",
      noMatch: "Không tìm thấy thư mục build nào khớp bộ lọc.",
      activeBadge: "Hoạt động",
      idleBadge: "Không dùng",
      donePreview: "Hoàn tất xem thử Dev Purge",
      doneLive: "Đã dọn sạch thư mục build",
      guardNote: "Đang bật bảo vệ dự án hoạt động < 7 ngày",
      ctaScan: "Quét Dự Án Dev",
      ctaPreview: "Xem thử Purge",
      ctaPurge: "Dọn các mục đã chọn",
    },
    installers: {
      title: "Dọn bộ cài đặt thừa",
      subtitle:
        "Tìm các gói cài đặt (.msi, .exe setup, .msix, .iso) trong Downloads, Desktop, Scoop và WinGet để chuyển vào Thùng rác.",
      idleTitle: "Tìm tệp cài đặt còn sót lại",
      idleDesc:
        "Các bộ cài cũ hơn 14 ngày được chọn sẵn; tệp mới tải gần đây được giữ nguyên để tránh gián đoạn cài đặt.",
      scanning: "Đang quét Downloads, Desktop, Scoop & WinGet…",
      selectedSize: "Tổng dung lượng bộ cài đã chọn",
      empty:
        "Không có tệp cài đặt thừa (>= 256 KB) trong Downloads, Desktop hoặc bộ đệm.",
      old: "trước",
      donePreview: "Hoàn tất xem thử bộ cài đặt",
      doneLive: "Đã đưa bộ cài đặt vào Thùng rác",
      footerNote: "Luôn chuyển qua Thùng rác để khôi phục khi cần",
      ctaScan: "Tìm Bộ Cài Đặt",
      ctaPreview: "Xem thử chuyển Thùng rác",
      ctaRecycle: "Đưa vào Thùng rác",
    },
    analyze: {
      title: "Phân tích dung lượng ổ đĩa",
      subtitle:
        "Khám phá cây thư mục trực quan với thanh tỷ lệ dung lượng, đi sâu từng thư mục và xoá nhanh vào Thùng rác.",
      availAcross: "Tổng dung lượng trống",
      overview: "Tổng quan",
      up: "Lên 1 cấp",
      pathPlaceholder: "Tổng quan (hoặc nhập đường dẫn như D:\\project)…",
      inspect: "Phân tích",
      tabDirs: "Thư mục & Mục con",
      tabLarge: "Tệp lớn >= 20 MB",
      measured: "Đã đo",
      partial: "Một phần (giới hạn độ sâu)",
      measuring: "Đang đo dung lượng cây thư mục đa luồng…",
      empty: "Không có dữ liệu trong thư mục này.",
    },
    uninstall: {
      title: "Gỡ cài đặt ứng dụng",
      subtitle:
        "Danh sách phần mềm Windows kèm logo gốc, khởi chạy trình gỡ cài đặt chính hãng và quét thư mục rác còn sót.",
      searchPlaceholder: "Tìm tên ứng dụng hoặc nhà phát hành…",
      loading: "Đang đọc Windows Registry & trích xuất logo ứng dụng…",
      empty: "Không tìm thấy ứng dụng nào phù hợp.",
      unknownPub: "Chưa rõ nhà phát hành",
      estSize: "Dung lượng ước tính",
      unreported: "Registry không ghi nhận",
      installFolder: "Thư mục cài đặt",
      vendorCmd: "Lệnh gỡ chính hãng",
      associatedFolders: "Thư mục dữ liệu liên kết chính xác",
      noLeftovers:
        "Không phát hiện thư mục AppData riêng lẻ (các thư mục dùng chung như Steam/Microsoft luôn được bảo vệ).",
      selectPrompt:
        "Chọn một ứng dụng bên trái để xem thông tin gỡ cài đặt và dữ liệu đi kèm.",
      previewVendor: "Xem thử lệnh gỡ cài đặt",
      runVendor: "Chạy trình gỡ cài đặt gốc",
      previewLeftovers: "Xem thử dọn thư mục sót",
      recycleLeftovers: "Đưa thư mục sót vào Thùng rác",
    },
    optimize: {
      title: "Tối ưu & Bảo trì hệ thống",
      subtitle:
        "Các tác vụ bảo trì an toàn, hiển thị rõ câu lệnh hoặc đường dẫn tác động trước khi thực thi.",
      target: "Mục tiêu",
      tasksSelected: "tác vụ bảo trì đang chọn",
      ctaPreview: "Xem thử bảo trì",
      ctaRun: "Thực thi bảo trì",
    },
    status: {
      title: "Trạng thái phần cứng",
      subtitle:
        "Bảng theo dõi sức khoẻ hệ thống thời gian thực: từng nhân CPU, RAM, phân vùng ổ đĩa, mạng và tiến trình.",
      liveWatch: "Tự làm mới",
      sample: "Đo ngay",
      collecting: "Đang thu thập thông số phần cứng…",
      uptime: "Hoạt động",
      coresActive: "luồng xử lý",
      cpuTitle: "Hiệu suất CPU",
      memTitle: "Bộ nhớ RAM vật lý",
      volumesTitle: "Phân vùng ổ đĩa",
      procTitle: "Tiến trình tiêu thụ tài nguyên cao (Chỉ đọc)",
      procHint: "% CPU theo từng luồng",
    },
    history: {
      title: "Lịch sử & Quy tắc bảo vệ",
      subtitle:
        "Tra cứu nhật ký operations.log, quản lý danh sách bảo vệ whitelist.txt, thư mục quét Dev Purge và cầu nối mo CLI.",
      tabHistory: "Nhật ký thao tác",
      tabWhitelist: "Whitelist & Thư mục Dev",
      tabCli: "Cầu nối mo CLI",
      emptyHistory:
        "Chưa có thao tác thực thi nào trong operations.log. Chế độ Xem thử (Dry-Run) không xoá tệp và không ghi rác lịch sử.",
      protectPath: "Bảo vệ đường dẫn",
      wlTitle: "Danh sách bảo vệ (whitelist.txt)",
      wlDesc:
        "Đường dẫn đầy đủ hoặc ký tự đại diện * (vd: *\\JetBrains\\*). Bảo vệ toàn bộ thư mục con trên mọi tính năng dọn dẹp.",
      wlPlaceholder: "Nhập đường dẫn hoặc mẫu wildcard…",
      wlEmpty:
        "Chưa có đường dẫn tuỳ chỉnh (các lớp bảo vệ hệ điều hành & mật khẩu trình duyệt luôn bật sẵn).",
      rootsTitle: "Thư mục gốc quét Dev Purge (purge_paths.txt)",
      rootsDesc:
        "Các thư mục chứa mã nguồn được quét tối đa 5 cấp để tìm node_modules, target, .venv.",
      rootsPlaceholder: "vd: D:\\project hoặc C:\\Users\\Admin\\GitHub…",
      savedMsg: "Đã lưu whitelist.txt và purge_paths.txt thành công.",
      cliTitle: "Cầu nối Mole CLI (mo)",
      cliConnected: "Đã kết nối",
      cliMissing: "Chưa cài trong PATH",
      cliDesc:
        "Ứng dụng chạy trực tiếp bằng nhân Rust độc lập. Nếu máy có cài thêm mo CLI, bạn có thể chạy nhanh các lệnh JSON tại đây.",
      cliEmpty: "Chọn một lệnh mẫu phía trên để xem kết quả từ mo CLI.",
    },
    settings: {
      title: "Cài đặt",
      subtitle:
        "Tuỳ chỉnh giao diện Sáng / Tối, ngôn ngữ hiển thị, hiệu ứng chuyển động và chế độ an toàn mặc định.",
      appearanceSection: "Giao diện & Ngôn ngữ",
      themeLabel: "Chế độ màu giao diện",
      themeDesc: "Chuyển đổi giữa giao diện Tối (Obsidian), Sáng (Daylight) hoặc tự động đồng bộ theo Windows.",
      themeDark: "Tối",
      themeLight: "Sáng",
      themeSystem: "Theo hệ thống",
      langLabel: "Ngôn ngữ hiển thị",
      langDesc: "Hỗ trợ đầy đủ Tiếng Việt và Tiếng Anh trên toàn bộ phân hệ.",
      animLabel: "Hiệu ứng khi Quét & Xoá",
      animDesc: "Hiển thị sóng radar khi quét, hiệu ứng quét dọn khi xoá và bộ đếm dung lượng mượt mà.",
      safetySection: "An toàn mặc định khi khởi động",
      defaultDryRunLabel: "Bật sẵn chế độ Xem thử (Dry-Run) khi mở app",
      defaultDryRunDesc: "Giúp kiểm tra trước dung lượng an toàn cho tới khi bạn gạt sang Thực thi thật trên thanh công cụ.",
      defaultMethodLabel: "Phương thức xoá mặc định",
      defaultMethodDesc: "Ưu tiên chuyển vào Thùng rác Windows để dễ khôi phục, hoặc xoá vĩnh viễn.",
      telemetrySection: "Giám sát hệ thống",
      refreshRateLabel: "Chu kỳ tự làm mới Trạng thái máy",
      refreshRateDesc: "Tần suất cập nhật biểu đồ CPU, RAM, ổ đĩa và danh sách tiến trình.",
      resetBtn: "Khôi phục cài đặt gốc",
      resetDone: "Đã khôi phục toàn bộ cài đặt về mặc định.",
    },
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)["en"];

interface SettingsContextValue {
  settings: AppSettings;
  resolvedTheme: "dark" | "light";
  t: TranslationDict;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      language: parsed.language === "en" || parsed.language === "vi" ? parsed.language : "vi",
      theme:
        parsed.theme === "dark" || parsed.theme === "light" || parsed.theme === "system"
          ? parsed.theme
          : "dark",
      animationsEnabled:
        typeof parsed.animationsEnabled === "boolean" ? parsed.animationsEnabled : true,
      defaultDryRun:
        typeof parsed.defaultDryRun === "boolean" ? parsed.defaultDryRun : true,
      defaultCleanupMethod:
        parsed.defaultCleanupMethod === "permanent" ? "permanent" : "recycle_bin",
      statusIntervalMs:
        typeof parsed.statusIntervalMs === "number" && parsed.statusIntervalMs >= 1000
          ? parsed.statusIntervalMs
          : 3500,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(loadStoredSettings);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true,
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: "dark" | "light" =
    settings.theme === "system" ? (systemDark ? "dark" : "light") : settings.theme;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.classList.toggle("dark", resolvedTheme === "dark");
    root.dataset.animations = settings.animationsEnabled ? "on" : "off";
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings, resolvedTheme]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      resolvedTheme,
      t: TRANSLATIONS[settings.language] as unknown as TranslationDict,
      updateSettings: (patch) =>
        setSettings((prev) => ({ ...prev, ...patch })),
      resetSettings: () => setSettings(DEFAULT_SETTINGS),
    }),
    [settings, resolvedTheme],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error("useSettings must be used inside SettingsProvider");
  }
  return ctx;
}
