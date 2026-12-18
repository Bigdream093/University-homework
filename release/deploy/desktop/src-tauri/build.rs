fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "get_settings",
            "test_server",
            "save_server",
            "get_saved_credentials",
            "login_with_saved_password",
            "save_credentials",
            "clear_credentials",
            "start_download",
            "pause_download",
            "resume_download",
            "cancel_download",
            "open_download_folder",
            "open_downloads_folder",
            "dismiss_download",
            "list_downloads",
            "list_completed_downloads",
            "open_completed_download_folder",
            "check_for_updates",
            "install_update",
            "open_external",
        ]),
    ))
    .expect("failed to build Tauri application");
}
