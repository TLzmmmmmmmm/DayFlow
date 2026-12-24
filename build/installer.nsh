# One-click, per-user upgrades. Read before the old uninstaller removes its registration.
!macro customInit
  Var /GLOBAL dayflowPriorVersion
  ReadRegStr $dayflowPriorVersion HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
!macroend

!macro customInstall
  # Normal installs and later upgrades use electron-builder's KeepShortcuts.
  ${If} $dayflowPriorVersion == "0.1.0"
  ${AndIfNot} ${isNoDesktopShortcut}
  ${AndIfNot} ${FileExists} "$newDesktopLink"
    ClearErrors
    CreateShortCut "$newDesktopLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
    IfErrors dayflowShortcutFailed
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
    Goto dayflowShortcutDone
    dayflowShortcutFailed:
      DetailPrint "Unable to add DayFlow desktop shortcut"
      ClearErrors
    dayflowShortcutDone:
  ${EndIf}
!macroend
