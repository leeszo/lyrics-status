import { spawn } from 'child_process';

/**
 * Windows System Media Transport Controls reader.
 *
 * Enumerates EVERY media session the OS knows about and returns them raw.
 * Filtering by source app is done in sources.js — the OS layer never decides
 * what is allowed to become a Discord status.
 *
 * The AsTask bridge is required to properly await WinRT IAsyncOperation from a
 * console process; plain .GetResults() polling times out.
 */

const PS_SCRIPT = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
    })[0]

function Await($WinRtTask, $ResultType) {
    $specific = $asTaskGeneric.MakeGenericMethod($ResultType)
    $task = $specific.Invoke($null, @($WinRtTask))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) \`
             ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

$sessions = @()
if ($null -ne $mgr) {
    foreach ($s in $mgr.GetSessions()) {
        try {
            $props = Await ($s.TryGetMediaPropertiesAsync()) \`
                           ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            $pb = $s.GetPlaybackInfo()
            $tl = $s.GetTimelineProperties()

            $lastUpdated = 0
            try { $lastUpdated = $tl.LastUpdatedTime.ToUnixTimeMilliseconds() } catch { }

            $sessions += [pscustomobject]@{
                sourceApp     = [string]$s.SourceAppUserModelId
                title         = [string]$props.Title
                artist        = [string]$props.Artist
                albumTitle    = [string]$props.AlbumTitle
                playbackStatus= [string]$pb.PlaybackStatus
                isPlaying     = ($pb.PlaybackStatus.ToString() -eq 'Playing')
                positionMs    = [long]$tl.Position.TotalMilliseconds
                durationMs    = [long]$tl.EndTime.TotalMilliseconds
                lastUpdatedMs = [long]$lastUpdated
            }
        } catch {
            # A session can die between GetSessions() and TryGetMediaPropertiesAsync().
            # Skipping it keeps the remaining sessions readable.
        }
    }
}

[pscustomobject]@{ sessions = @($sessions) } | ConvertTo-Json -Compress -Depth 4
`.trim();

const ENCODED_SCRIPT = Buffer.from(PS_SCRIPT, 'utf16le').toString('base64');
const PS_TIMEOUT_MS = 5_000;

// ── PowerShell runner ─────────────────────────────────────────────────────────

function runPowerShell() {
  return new Promise((resolve, reject) => {
    const proc = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-EncodedCommand',
      ENCODED_SCRIPT,
    ], { windowsHide: true });

    // Force UTF-8 so non-ASCII titles/artists survive the pipe
    proc.stdout.setEncoding('utf8');
    proc.stderr.setEncoding('utf8');

    let stdout = '';
    let stderr = '';
    let settled = false;

    // A hung WinRT call would otherwise stall the poll loop forever.
    const killTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill();
      reject(new Error(`PowerShell timed out after ${PS_TIMEOUT_MS}ms`));
    }, PS_TIMEOUT_MS);

    proc.stdout.on('data', (d) => (stdout += d));
    proc.stderr.on('data', (d) => (stderr += d));

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      if (code !== 0) {
        reject(new Error(`PowerShell exited ${code}: ${stderr.trim()}`));
      } else {
        resolve(stdout.trim());
      }
    });

    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      reject(err);
    });
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Every SMTC session currently registered with Windows.
 * Returns [] (never throws) when nothing is playing or the call fails at parse.
 *
 * @returns {Promise<Array<{
 *   sourceApp: string,
 *   title: string,
 *   artist: string,
 *   albumTitle: string,
 *   isPlaying: boolean,
 *   positionMs: number,
 *   durationMs: number,
 *   lastUpdatedMs: number,
 * }>>}
 */
export async function getMediaSessions() {
  let raw;
  try {
    raw = await runPowerShell();
  } catch (err) {
    throw new Error(`SMTC error: ${err.message}`);
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }

  const list = Array.isArray(data?.sessions) ? data.sessions : [];
  const out = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const sourceApp = typeof item.sourceApp === 'string' ? item.sourceApp : '';
    if (!sourceApp) continue;

    const positionMs = Number(item.positionMs);
    const durationMs = Number(item.durationMs);
    const lastUpdatedMs = Number(item.lastUpdatedMs);

    out.push({
      sourceApp,
      title: typeof item.title === 'string' ? item.title : '',
      artist: typeof item.artist === 'string' ? item.artist : '',
      albumTitle: typeof item.albumTitle === 'string' ? item.albumTitle : '',
      isPlaying: item.isPlaying === true,
      positionMs: Number.isFinite(positionMs) ? Math.max(0, positionMs) : 0,
      durationMs: Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0,
      lastUpdatedMs: Number.isFinite(lastUpdatedMs) ? lastUpdatedMs : 0,
    });
  }

  return out;
}