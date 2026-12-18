!macro NSIS_HOOK_POSTINSTALL
    Delete "$SMPROGRAMS\课程助手连接设置.lnk"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
    Delete "$SMPROGRAMS\课程助手连接设置.lnk"
!macroend
