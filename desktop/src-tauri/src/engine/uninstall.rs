use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use rayon::prelude::*;

use crate::error::MoleError;
use crate::models::{AppLeftover, InstalledApp};
use crate::safety::{is_whitelisted, measure_path_bytes, SafetyContext};

#[cfg(windows)]
mod win_icon {
    use std::ffi::c_void;
    use std::fs;
    use std::os::windows::ffi::OsStrExt;
    use std::path::{Path, PathBuf};

    use base64::Engine;

    type Hicon = isize;
    type Hbitmap = isize;
    type Hdc = isize;
    type Hgdiobj = isize;

    #[repr(C)]
    struct IconInfo {
        f_icon: i32,
        x_hotspot: u32,
        y_hotspot: u32,
        hbm_mask: Hbitmap,
        hbm_color: Hbitmap,
    }

    #[repr(C)]
    #[derive(Default)]
    struct Bitmap {
        bm_type: i32,
        bm_width: i32,
        bm_height: i32,
        bm_width_bytes: i32,
        bm_planes: u16,
        bm_bits_pixel: u16,
        bm_bits: *mut c_void,
    }

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [u32; 1],
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ExtractIconExW(
            lpsz_file: *const u16,
            n_icon_index: i32,
            phicon_large: *mut Hicon,
            phicon_small: *mut Hicon,
            n_icons: u32,
        ) -> u32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetIconInfo(hicon: Hicon, piconinfo: *mut IconInfo) -> i32;
        fn DestroyIcon(hicon: Hicon) -> i32;
        fn GetDC(hwnd: isize) -> Hdc;
        fn ReleaseDC(hwnd: isize, hdc: Hdc) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn GetObjectW(h: Hgdiobj, c: i32, pv: *mut c_void) -> i32;
        fn GetDIBits(
            hdc: Hdc,
            hbm: Hbitmap,
            start: u32,
            c_lines: u32,
            lpv_bits: *mut c_void,
            lpbmi: *mut BitmapInfo,
            usage: u32,
        ) -> i32;
        fn DeleteObject(ho: Hgdiobj) -> i32;
    }

    pub fn resolve_app_icon_data_url(
        display_icon: Option<&str>,
        install_location: Option<&str>,
        uninstall_string: Option<&str>,
    ) -> Option<String> {
        if let Some(raw_icon) = display_icon {
            if let Some((path, index)) = parse_icon_reference(raw_icon) {
                if let Some(url) = extract_icon_from_path(&path, index) {
                    return Some(url);
                }
            }
        }

        if let Some(loc) = install_location {
            let dir = Path::new(loc);
            if dir.is_dir() {
                if let Some(exe_or_ico) = find_primary_binary_in_dir(dir) {
                    if let Some(url) = extract_icon_from_path(&exe_or_ico, 0) {
                        return Some(url);
                    }
                }
            }
        }

        if let Some(uninst) = uninstall_string {
            if let Some((path, _)) = parse_icon_reference(uninst) {
                let fname = path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or_default()
                    .to_lowercase();
                if !fname.contains("msiexec") && !fname.contains("cmd.exe") {
                    if let Some(url) = extract_icon_from_path(&path, 0) {
                        return Some(url);
                    }
                }
            }
        }

        None
    }

    pub fn parse_icon_reference(raw: &str) -> Option<(PathBuf, i32)> {
        let trimmed = raw.trim().trim_start_matches('@');
        if trimmed.is_empty() {
            return None;
        }

        // Handle `"C:\Path\App.exe",0` or `C:\Path\App.exe,-101`
        let (path_part, index) = if let Some(stripped) = trimmed.strip_prefix('"') {
            if let Some(end_quote) = stripped.find('"') {
                let p = &stripped[..end_quote];
                let rest = stripped[end_quote + 1..].trim();
                let idx = rest
                    .strip_prefix(',')
                    .and_then(|s| s.trim().parse::<i32>().ok())
                    .unwrap_or(0);
                (p, idx)
            } else {
                (stripped, 0)
            }
        } else if let Some((left, right)) = trimmed.rsplit_once(',') {
            if let Ok(idx) = right.trim().parse::<i32>() {
                (left.trim(), idx)
            } else {
                (trimmed, 0)
            }
        } else {
            // Unquoted command line like `C:\Program Files\App\Uninstall.exe /S`
            let lower = trimmed.to_lowercase();
            if let Some(pos) = lower.find(".exe") {
                (&trimmed[..pos + 4], 0)
            } else if let Some(pos) = lower.find(".ico") {
                (&trimmed[..pos + 4], 0)
            } else {
                (trimmed, 0)
            }
        };

        let p = PathBuf::from(path_part.trim().trim_matches('"'));
        if p.exists() {
            Some((p, index))
        } else {
            None
        }
    }

    fn find_primary_binary_in_dir(dir: &Path) -> Option<PathBuf> {
        let entries = fs::read_dir(dir).ok()?;
        let mut fallback_exe: Option<(u64, PathBuf)> = None;
        for entry in entries.flatten().take(40) {
            let p = entry.path();
            if !p.is_file() {
                continue;
            }
            let ext = p
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or_default()
                .to_lowercase();
            if ext == "ico" || ext == "png" {
                return Some(p);
            }
            if ext == "exe" {
                let stem = p
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or_default()
                    .to_lowercase();
                if stem.contains("unins") || stem.contains("crash") || stem.contains("helper") {
                    continue;
                }
                let size = entry.metadata().map_or(0, |m| m.len());
                if fallback_exe.as_ref().is_none_or(|(best, _)| size > *best) {
                    fallback_exe = Some((size, p));
                }
            }
        }
        fallback_exe.map(|(_, p)| p)
    }

    pub fn extract_icon_from_path(path: &Path, icon_index: i32) -> Option<String> {
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or_default()
            .to_lowercase();

        if ext == "png" {
            let bytes = fs::read(path).ok()?;
            if bytes.len() <= 256 * 1024 {
                let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                return Some(format!("data:image/png;base64,{b64}"));
            }
        }

        let wide: Vec<u16> = path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();

        let mut hicon_large: Hicon = 0;
        let mut hicon_small: Hicon = 0;

        // SAFETY: `wide` is null-terminated UTF-16 and output pointers are valid stack locals.
        let extracted = unsafe {
            ExtractIconExW(
                wide.as_ptr(),
                icon_index,
                &mut hicon_large,
                &mut hicon_small,
                1,
            )
        };

        let target_hicon = if hicon_large != 0 {
            if hicon_small != 0 {
                // SAFETY: Release unused small icon handle immediately.
                unsafe {
                    DestroyIcon(hicon_small);
                }
            }
            hicon_large
        } else if hicon_small != 0 {
            hicon_small
        } else {
            let _ = extracted;
            return None;
        };

        let png_bytes = hicon_to_png_bytes(target_hicon);

        // SAFETY: Always destroy extracted HICON handle.
        unsafe {
            DestroyIcon(target_hicon);
        }

        let bytes = png_bytes?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        Some(format!("data:image/png;base64,{b64}"))
    }

    fn hicon_to_png_bytes(hicon: Hicon) -> Option<Vec<u8>> {
        let mut icon_info = IconInfo {
            f_icon: 0,
            x_hotspot: 0,
            y_hotspot: 0,
            hbm_mask: 0,
            hbm_color: 0,
        };

        // SAFETY: `hicon` is valid and `icon_info` is writable.
        if unsafe { GetIconInfo(hicon, &mut icon_info) } == 0 {
            return None;
        }

        let result = read_icon_bitmaps(&icon_info);

        // SAFETY: `GetIconInfo` allocates new GDI bitmaps that caller must delete.
        unsafe {
            if icon_info.hbm_color != 0 {
                DeleteObject(icon_info.hbm_color);
            }
            if icon_info.hbm_mask != 0 {
                DeleteObject(icon_info.hbm_mask);
            }
        }

        let (width, height, rgba) = result?;
        let mut png_buf = Vec::with_capacity(2048);
        {
            let mut encoder = png::Encoder::new(&mut png_buf, width, height);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            let mut writer = encoder.write_header().ok()?;
            writer.write_image_data(&rgba).ok()?;
        }
        Some(png_buf)
    }

    fn read_icon_bitmaps(icon_info: &IconInfo) -> Option<(u32, u32, Vec<u8>)> {
        if icon_info.hbm_color == 0 {
            return None;
        }

        let mut bmp = Bitmap::default();
        // SAFETY: Query BITMAP header dimensions from `hbm_color`.
        let got = unsafe {
            GetObjectW(
                icon_info.hbm_color,
                std::mem::size_of::<Bitmap>() as i32,
                (&mut bmp as *mut Bitmap).cast::<c_void>(),
            )
        };
        if got == 0 || bmp.bm_width <= 0 || bmp.bm_height <= 0 || bmp.bm_width > 512 || bmp.bm_height > 512 {
            return None;
        }

        let w = bmp.bm_width as u32;
        let h = bmp.bm_height as u32;
        let pixel_count = (w * h) as usize;
        let mut bgra = vec![0_u8; pixel_count * 4];

        let mut bmi = BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                bi_width: bmp.bm_width,
                bi_height: -bmp.bm_height, // Top-down DIB
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: 0, // BI_RGB
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0],
        };

        // SAFETY: Screen DC borrowed briefly for `GetDIBits` and always released.
        let hdc = unsafe { GetDC(0) };
        if hdc == 0 {
            return None;
        }

        // SAFETY: Buffer `bgra` has exact `w * h * 4` byte capacity for 32-bit top-down scanlines.
        let lines = unsafe {
            GetDIBits(
                hdc,
                icon_info.hbm_color,
                0,
                h,
                bgra.as_mut_ptr().cast::<c_void>(),
                &mut bmi,
                0,
            )
        };

        let mut mask_bgra = vec![0_u8; pixel_count * 4];
        let mut has_mask = false;
        if lines != 0 && icon_info.hbm_mask != 0 {
            let mut mask_bmi = BitmapInfo {
                bmi_header: BitmapInfoHeader {
                    bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                    bi_width: bmp.bm_width,
                    bi_height: -bmp.bm_height,
                    bi_planes: 1,
                    bi_bit_count: 32,
                    bi_compression: 0,
                    bi_size_image: 0,
                    bi_x_pels_per_meter: 0,
                    bi_y_pels_per_meter: 0,
                    bi_clr_used: 0,
                    bi_clr_important: 0,
                },
                bmi_colors: [0],
            };
            // SAFETY: Same dimensions for mask bitmap.
            let mask_lines = unsafe {
                GetDIBits(
                    hdc,
                    icon_info.hbm_mask,
                    0,
                    h,
                    mask_bgra.as_mut_ptr().cast::<c_void>(),
                    &mut mask_bmi,
                    0,
                )
            };
            has_mask = mask_lines != 0;
        }

        // SAFETY: Release borrowed screen DC.
        unsafe {
            ReleaseDC(0, hdc);
        }

        if lines == 0 {
            return None;
        }

        let any_alpha = bgra.chunks_exact(4).any(|px| px[3] != 0);
        let mut rgba = Vec::with_capacity(pixel_count * 4);
        for (idx, px) in bgra.chunks_exact(4).enumerate() {
            let b = px[0];
            let g = px[1];
            let r = px[2];
            let a = if any_alpha {
                px[3]
            } else if has_mask {
                let m = mask_bgra[idx * 4];
                if m == 0 { 255 } else { 0 }
            } else {
                255
            };
            rgba.extend_from_slice(&[r, g, b, a]);
        }

        Some((w, h, rgba))
    }
}

#[cfg(windows)]
struct RawAppEntry {
    app: InstalledApp,
    display_icon: Option<String>,
}

#[cfg(windows)]
pub fn list_installed_apps() -> Result<Vec<InstalledApp>, MoleError> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};
    use winreg::RegKey;

    let hives = [
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            "Registry (x64)",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
            "Registry (x86)",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            "User Registry",
        ),
    ];

    let mut seen = HashSet::new();
    let mut raw_entries = Vec::new();

    for (root_hkey, subkey_path, source_label) in hives {
        let root = RegKey::predef(root_hkey);
        let Ok(uninstall_key) = root.open_subkey_with_flags(subkey_path, KEY_READ) else {
            continue;
        };

        for sub_name in uninstall_key.enum_keys().flatten() {
            let Ok(app_key) = uninstall_key.open_subkey_with_flags(&sub_name, KEY_READ) else {
                continue;
            };

            let sys_comp: u32 = app_key.get_value("SystemComponent").unwrap_or(0);
            if sys_comp == 1 {
                continue;
            }
            let release_type: String = app_key.get_value("ReleaseType").unwrap_or_default();
            if matches!(
                release_type.as_str(),
                "Security Update" | "UpdateRollup" | "Hotfix"
            ) {
                continue;
            }

            let name: String = app_key.get_value("DisplayName").unwrap_or_default();
            let trimmed_name = name.trim();
            if trimmed_name.is_empty() {
                continue;
            }

            let version: String = app_key.get_value("DisplayVersion").unwrap_or_default();
            let dedup_key = format!("{}::{}", trimmed_name.to_lowercase(), version.to_lowercase());
            if !seen.insert(dedup_key) {
                continue;
            }

            let publisher: String = app_key.get_value("Publisher").unwrap_or_default();
            let install_date: String = app_key.get_value("InstallDate").unwrap_or_default();
            let install_location: Option<String> = app_key
                .get_value::<String, _>("InstallLocation")
                .ok()
                .map(|s| s.trim().trim_matches('"').to_string())
                .filter(|s| !s.is_empty());
            let uninstall_string: Option<String> = app_key
                .get_value::<String, _>("UninstallString")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let display_icon: Option<String> = app_key
                .get_value::<String, _>("DisplayIcon")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            let est_kb: u64 = app_key
                .get_value::<u32, _>("EstimatedSize")
                .map_or(0, u64::from);
            let estimated_size_bytes = est_kb.saturating_mul(1024);

            raw_entries.push(RawAppEntry {
                app: InstalledApp {
                    id: sub_name,
                    name: trimmed_name.to_string(),
                    version,
                    publisher,
                    install_date,
                    install_location,
                    uninstall_string,
                    source: source_label.to_string(),
                    estimated_size_bytes,
                    icon_data_url: None,
                },
                display_icon,
            });
        }
    }

    let mut apps: Vec<InstalledApp> = raw_entries
        .into_par_iter()
        .map(|mut entry| {
            entry.app.icon_data_url = win_icon::resolve_app_icon_data_url(
                entry.display_icon.as_deref(),
                entry.app.install_location.as_deref(),
                entry.app.uninstall_string.as_deref(),
            );
            entry.app
        })
        .collect();

    apps.sort_by(|a, b| {
        b.estimated_size_bytes
            .cmp(&a.estimated_size_bytes)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(apps)
}

#[cfg(not(windows))]
pub fn list_installed_apps() -> Result<Vec<InstalledApp>, MoleError> {
    Ok(Vec::new())
}

/// Finds exact-name AppData leftovers tied specifically to `app_name` (never vendor-wide wildcards).
pub fn find_exact_app_leftovers(
    ctx: &SafetyContext,
    app_name: &str,
    install_location: Option<&str>,
) -> Result<Vec<AppLeftover>, MoleError> {
    let whitelist = ctx.load_whitelist()?;
    let clean_name = sanitize_exact_app_token(app_name);
    let mut leftovers = Vec::new();

    if clean_name.len() >= 4 {
        let mut bases: Vec<(&str, PathBuf)> = Vec::new();
        if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            bases.push(("AppData\\Local", local));
        }
        if let Some(roaming) = std::env::var_os("APPDATA").map(PathBuf::from) {
            bases.push(("AppData\\Roaming", roaming));
        }

        for (label, base) in bases {
            let exact_dir = base.join(&clean_name);
            if exact_dir.is_dir()
                && !is_protected_app_store(&exact_dir)
                && !is_whitelisted(&exact_dir, &whitelist)
            {
                let (bytes, _) = measure_path_bytes(&exact_dir);
                if bytes > 0 {
                    leftovers.push(AppLeftover {
                        app_name: app_name.to_string(),
                        location_kind: label.to_string(),
                        path: exact_dir.display().to_string(),
                        size_bytes: bytes,
                    });
                }
            }
        }
    }

    if let Some(loc) = install_location {
        let loc_path = PathBuf::from(loc);
        if loc_path.is_dir()
            && !is_protected_app_store(&loc_path)
            && !is_whitelisted(&loc_path, &whitelist)
        {
            let (bytes, _) = measure_path_bytes(&loc_path);
            if bytes > 0 {
                leftovers.push(AppLeftover {
                    app_name: app_name.to_string(),
                    location_kind: "Install Folder".to_string(),
                    path: loc_path.display().to_string(),
                    size_bytes: bytes,
                });
            }
        }
    }

    Ok(leftovers)
}

fn sanitize_exact_app_token(name: &str) -> String {
    let base = name.split(" (").next().unwrap_or(name).trim();
    base.chars()
        .filter(|c| !matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'))
        .collect::<String>()
        .trim()
        .to_string()
}

fn is_protected_app_store(path: &Path) -> bool {
    let lower = path.display().to_string().to_lowercase();
    const SHARED_VENDORS: &[&str] = &[
        "\\steam",
        "\\epic games",
        "\\microsoft",
        "\\windows",
        "\\packages",
        "\\google",
        "\\apple",
        "\\mozilla",
    ];
    SHARED_VENDORS
        .iter()
        .any(|tok| lower.ends_with(tok) || lower.contains(&format!("{tok}\\")))
}

pub fn trigger_vendor_uninstaller(
    ctx: &SafetyContext,
    app_name: &str,
    uninstall_cmd: &str,
    dry_run: bool,
) -> Result<String, MoleError> {
    let trimmed = uninstall_cmd.trim();
    if trimmed.is_empty() {
        return Err(MoleError::InvalidInput(format!(
            "No vendor uninstaller registered for `{app_name}`"
        )));
    }

    if dry_run {
        return Ok(format!(
            "[Dry-Run Preview] Would launch registered uninstaller for `{app_name}`: {trimmed}"
        ));
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| {
                MoleError::CommandFailed(format!(
                    "Failed to start uninstaller for `{app_name}`: {e}"
                ))
            })?;
    }

    ctx.append_operation_log(
        "uninstall-gui",
        "uninstall",
        "uninstalled",
        0,
        Path::new(trimmed),
        &format!("launched vendor uninstaller for {app_name}"),
    );

    Ok(format!(
        "Launched vendor uninstaller for `{app_name}`. After it finishes, rescan leftovers to recycle remaining folders."
    ))
}

#[cfg(all(test, windows))]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn extracts_native_png_icon_from_windows_explorer_exe() {
        let explorer = Path::new(r"C:\Windows\explorer.exe");
        if explorer.exists() {
            let data_url = win_icon::extract_icon_from_path(explorer, 0).unwrap();
            assert!(data_url.starts_with("data:image/png;base64,"));
            assert!(data_url.len() > 200);
        }
    }
}
