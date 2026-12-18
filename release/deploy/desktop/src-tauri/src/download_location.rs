use serde::Serialize;
use std::path::Path;

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Location {
    Selected,
    Folder,
}

fn reveal_with(
    file: &Path,
    select: impl FnOnce(&Path) -> bool,
    open: impl FnOnce(&Path) -> bool,
) -> Result<Location, String> {
    if select(file) {
        return Ok(Location::Selected);
    }
    if file.parent().is_some_and(open) {
        return Ok(Location::Folder);
    }
    Err("无法打开下载文件夹".into())
}

#[cfg(target_os = "windows")]
pub fn reveal(file: &Path) -> Result<Location, String> {
    reveal_with(file, windows_location::select, windows_location::open)
}

#[cfg(not(target_os = "windows"))]
pub fn reveal(file: &Path) -> Result<Location, String> {
    reveal_with(
        file,
        |_| false,
        |folder| {
            std::process::Command::new("xdg-open")
                .arg(folder)
                .spawn()
                .is_ok()
        },
    )
}

#[cfg(target_os = "windows")]
mod windows_location {
    use std::{iter::once, os::windows::ffi::OsStrExt, path::Path, ptr::null_mut};
    use windows::{
        core::{w, PCWSTR},
        Win32::{
            Foundation::RPC_E_CHANGED_MODE,
            System::Com::{
                CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED,
            },
            UI::{
                Shell::{SHOpenFolderAndSelectItems, SHParseDisplayName, ShellExecuteW},
                WindowsAndMessaging::SW_SHOWNORMAL,
            },
        },
    };

    fn wide(path: &Path) -> Vec<u16> {
        path.as_os_str().encode_wide().chain(once(0)).collect()
    }

    pub(super) fn select(path: &Path) -> bool {
        let name = wide(path);
        // The application can run this command on a thread whose COM apartment
        // is already initialized. Only balance our own successful initialization.
        unsafe {
            let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            if com.is_err() && com != RPC_E_CHANGED_MODE {
                return false;
            }
            let mut item = null_mut();
            let parsed = SHParseDisplayName(PCWSTR(name.as_ptr()), None, &mut item, 0, None);
            let selected = parsed.is_ok()
                && !item.is_null()
                && SHOpenFolderAndSelectItems(item, None, 0).is_ok();
            if !item.is_null() {
                CoTaskMemFree(Some(item.cast()));
            }
            if com.is_ok() {
                CoUninitialize();
            }
            selected
        }
    }

    pub(super) fn open(path: &Path) -> bool {
        let name = wide(path);
        // Pass only a directory path, not a command line with special characters.
        // ShellExecuteW documents a return value > 32 on successful invocation.
        unsafe {
            ShellExecuteW(
                None,
                w!("open"),
                PCWSTR(name.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            )
            .0 as isize
                > 32
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn selection_uses_the_exact_path_for_original_and_numbered_copy() {
        for name in [
            "城市规划原理-成绩汇总.xlsx",
            "城市规划原理-成绩汇总 (2).xlsx",
        ] {
            let path = Path::new("文件夹，测试 (1)").join(name);
            assert_eq!(
                reveal_with(
                    &path,
                    |selected| selected == path,
                    |_| panic!("already selected")
                ),
                Ok(Location::Selected)
            );
        }
    }

    #[test]
    fn failed_selection_opens_only_the_actual_parent() {
        let parent = Path::new("保存目录，测试 (3)");
        let path = parent.join("成绩 (2).xlsx");
        assert_eq!(
            reveal_with(&path, |_| false, |folder| folder == parent),
            Ok(Location::Folder)
        );
        assert_eq!(
            reveal_with(&path, |_| false, |_| false),
            Err("无法打开下载文件夹".into())
        );
    }
}
