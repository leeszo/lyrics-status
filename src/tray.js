import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getConfigDir } from './config.js';
import { probeBaseUrl } from './instance.js';

// Windows system tray icon (best effort). Implemented with a tiny hidden
// PowerShell script using the built-in NotifyIcon so the app keeps a visible
// "segundo plano" entry with Abrir / Sair while the console is minimized or
// the app window is closed. If PowerShell is unavailable the app still works.

const TRAY_SCRIPT = String.raw`param(
  [string]$BaseUrl,
  [int]$AppPid,
  [string]$IconSource
)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$icon = $null
try {
  if (Test-Path -LiteralPath $IconSource -PathType Leaf) {
    if ([System.IO.Path]::GetExtension($IconSource) -ieq '.ico') {
      $icon = New-Object System.Drawing.Icon($IconSource)
    } else {
      $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($IconSource)
    }
  }
} catch {}
if (-not $icon) {
  try { $icon = [System.Drawing.SystemIcons]::Application } catch {}
}

$notify = New-Object System.Windows.Forms.NotifyIcon
if ($icon) { $notify.Icon = $icon }
$notify.Text = 'Lyrics Status'
$notify.Visible = $true

function Open-AppWindow {
  try {
    Invoke-RestMethod -Method Post -Uri ($BaseUrl + '/api/open-window') -TimeoutSec 3 | Out-Null
  } catch {}
}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$miOpen = New-Object System.Windows.Forms.ToolStripMenuItem
$miOpen.Text = 'Abrir Lyrics Status'
$miOpen.Add_Click({ Open-AppWindow })
[void]$menu.Items.Add($miOpen)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$miQuit = New-Object System.Windows.Forms.ToolStripMenuItem
$miQuit.Text = 'Sair do Lyrics Status'
$miQuit.Add_Click({
  try {
    Invoke-RestMethod -Method Post -Uri ($BaseUrl + '/api/quit') -TimeoutSec 3 | Out-Null
  } catch {}
  $notify.Visible = $false
  $notify.Dispose()
  [System.Windows.Forms.Application]::Exit()
})
[void]$menu.Items.Add($miQuit)
$notify.ContextMenuStrip = $menu
$notify.Add_DoubleClick({ Open-AppWindow })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.Add_Tick({
  if (-not (Get-Process -Id $AppPid -ErrorAction SilentlyContinue)) {
    $timer.Stop()
    $notify.Visible = $false
    $notify.Dispose()
    [System.Windows.Forms.Application]::Exit()
  }
})
$timer.Start()
[System.Windows.Forms.Application]::Run()
`;

export function isTraySupported() {
  return process.platform === 'win32' && process.env.LYRICS_STATUS_NO_TRAY !== '1';
}

export function resolveTrayIconSource() {
  const asset = join(process.cwd(), 'assets', 'icon.ico');
  if (existsSync(asset)) return asset;
  return process.execPath;
}

export function buildTrayArgs(scriptPath, url, pid, iconSource) {
  return [
    '-NoProfile',
    '-NonInteractive',
    '-WindowStyle',
    'Hidden',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-BaseUrl',
    url,
    '-AppPid',
    String(pid),
    '-IconSource',
    iconSource,
  ];
}

/** Spawn the tray helper. Returns true when the process was launched. */
export function startTray({ url, pid = process.pid } = {}) {
  if (!isTraySupported() || !url) return false;
  try {
    const dir = getConfigDir();
    mkdirSync(dir, { recursive: true });
    const scriptPath = join(dir, 'tray.ps1');
    writeFileSync(scriptPath, TRAY_SCRIPT, 'utf8');
    // Note: detached PowerShell exits its NotifyIcon loop right away on
    // Windows; a normal hidden child with unref() stays alive while the app
    // runs and exits on its own when the app process goes away.
    const child = spawn(
      'powershell.exe',
      buildTrayArgs(scriptPath, probeBaseUrl(url), pid, resolveTrayIconSource()),
      { detached: false, stdio: 'ignore', windowsHide: true }
    );
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
