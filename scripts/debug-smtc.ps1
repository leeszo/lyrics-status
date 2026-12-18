<#
  debug-smtc.ps1 - lista TODAS as sessoes de midia do Windows (SMTC).

  Use para descobrir o SourceAppUserModelId exato de um player antes de
  adiciona-lo como fonte em Ajustes. O app so transmite o que estiver na
  allowlist do config.json; este script e apenas diagnostico e nao altera nada.

  Uso:
    powershell -ExecutionPolicy Bypass -File scripts\debug-smtc.ps1
#>

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]

function Await($WinRtTask, $ResultType) {
    $specific = $asTaskGeneric.MakeGenericMethod($ResultType)
    $task = $specific.Invoke($null, @($WinRtTask))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]

$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) `
             ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

$rows = @()
foreach ($s in $mgr.GetSessions()) {
    try {
        $props = Await ($s.TryGetMediaPropertiesAsync()) `
                       ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $pb = $s.GetPlaybackInfo()
        $rows += [pscustomobject]@{
            Fonte   = [string]$s.SourceAppUserModelId
            Estado  = [string]$pb.PlaybackStatus
            Faixa   = [string]$props.Title
            Artista = [string]$props.Artist
        }
    } catch {
        $rows += [pscustomobject]@{
            Fonte   = [string]$s.SourceAppUserModelId
            Estado  = 'indisponivel'
            Faixa   = ''
            Artista = ''
        }
    }
}

if ($rows.Count -eq 0) {
    Write-Host 'Nenhuma sessao de midia ativa. De play em algo e rode de novo.' -ForegroundColor Yellow
} else {
    $rows | Format-Table -AutoSize
    Write-Host ''
    Write-Host 'Copie o valor em "Fonte" para o campo ID do app em Ajustes.' -ForegroundColor Cyan
}
