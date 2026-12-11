!macro NSIS_HOOK_POSTINSTALL
    CreateShortCut "$SMPROGRAMS\课程助手连接设置.lnk" "$INSTDIR\course-assistant.exe" "--connection-settings"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
    Delete "$SMPROGRAMS\课程助手连接设置.lnk"
!macroend
