# Compile only the shortcut macros. No product install, uninstall, real Desktop or registry access.
param([Parameter(Mandatory)][string]$Output)
$ErrorActionPreference='Stop'
$root=(New-Item -ItemType Directory -Path $Output).FullName
$cache=Join-Path $env:LOCALAPPDATA 'electron-builder\Cache'
$compiler=(Get-ChildItem $cache -Recurse -Filter makensis.exe | Where-Object FullName -NotMatch '\\Bin\\' | Select-Object -First 1).FullName
$plugins=(Get-ChildItem $cache -Recurse -Filter WinShell.dll | Where-Object FullName -Match 'x86-unicode' | Select-Object -First 1).DirectoryName
$template=Get-Content node_modules/app-builder-lib/templates/nsis/include/installer.nsh -Raw
$macro=[regex]::Match($template,'(?s)!macro addDesktopLink keepShortcuts.*?!macroend').Value
if(!$macro){throw 'Missing desktop macro'}
$custom=Get-Content build/installer.nsh -Raw
if($custom -notmatch 'ReadRegStr \$dayflowPriorVersion HKCU "\$\{UNINSTALL_REGISTRY_KEY\}" "DisplayVersion"'){throw 'Unexpected version source'}
$script=@'
Unicode True
SilentInstall silent
RequestExecutionLevel user
OutFile "ShortcutCheck.exe"
!include LogicLib.nsh
!addplugindir "@PLUGINS@"
!define APP_ID "com.tlzmmmmmmmm.dayflow"
!define APP_DESCRIPTION "DayFlow isolated check"
!define isNoDesktopShortcut '"0" == "1"'
Var newDesktopLink
Var oldDesktopLink
Var appExe
Var keepShortcuts
Var /GLOBAL dayflowPriorVersion
@STANDARD@
@CUSTOM@
Function LegacyShortcut
  !insertmacro customInstall
FunctionEnd
Section
  StrCpy $appExe "$EXEPATH"
  StrCpy $keepShortcuts "false"
  StrCpy $dayflowPriorVersion ""
  StrCpy $newDesktopLink "$EXEDIR\fresh.lnk"
  StrCpy $oldDesktopLink "$newDesktopLink"
  !insertmacro addDesktopLink $keepShortcuts
  Call LegacyShortcut
  StrCpy $keepShortcuts "true"
  StrCpy $dayflowPriorVersion "0.1.1"
  StrCpy $newDesktopLink "$EXEDIR\kept.lnk"
  StrCpy $oldDesktopLink "$newDesktopLink"
  CreateShortCut "$newDesktopLink" "$appExe" "preserve"
  !insertmacro addDesktopLink $keepShortcuts
  Call LegacyShortcut
  StrCpy $newDesktopLink "$EXEDIR\deleted.lnk"
  StrCpy $oldDesktopLink "$newDesktopLink"
  !insertmacro addDesktopLink $keepShortcuts
  Call LegacyShortcut
  StrCpy $dayflowPriorVersion "0.1.0"
  StrCpy $newDesktopLink "$EXEDIR\legacy.lnk"
  StrCpy $oldDesktopLink "$newDesktopLink"
  !insertmacro addDesktopLink $keepShortcuts
  Call LegacyShortcut
SectionEnd
'@
$script.Replace('@PLUGINS@',$plugins).Replace('@STANDARD@',$macro).Replace('@CUSTOM@',$custom.Substring($custom.IndexOf('!macro customInstall'))) | Set-Content "$root\check.nsi" -Encoding utf8
& $compiler /V2 "$root\check.nsi"
if($LASTEXITCODE){throw 'NSIS compile failed'}
$p=Start-Process -FilePath "$root\ShortcutCheck.exe" -WindowStyle Hidden -PassThru -Wait
if($p.ExitCode){throw 'Shortcut check process failed'}
$shell=New-Object -ComObject WScript.Shell
foreach($name in 'fresh','kept','deleted','legacy'){
  $path="$root\$name.lnk"
  if((Test-Path $path) -ne ($name -ne 'deleted')){throw "$name existence mismatch"}
  if(Test-Path $path){
    $link=$shell.CreateShortcut($path)
    if($link.TargetPath -ne "$root\ShortcutCheck.exe"){throw "$name target"}
    if($name -eq 'kept' -and $link.Arguments -ne 'preserve'){throw 'Overwrote kept shortcut'}
  }
  "$name PASS (macro simulation)"
}
if((Get-ChildItem $root -Filter *.lnk).Count -ne 3){throw 'Unexpected link count'}
