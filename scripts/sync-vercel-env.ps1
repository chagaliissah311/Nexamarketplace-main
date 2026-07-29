$ErrorActionPreference = 'Continue'

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
  Write-Host "Node.js not found"
  exit 1
}

$vercelGlobal = (Get-Command vercel -ErrorAction SilentlyContinue).Source
if (-not $vercelGlobal) {
  Write-Host "Vercel CLI not found in PATH"
  exit 1
}

$vc = Join-Path (Split-Path $vercelGlobal) 'node_modules\vercel\dist\vc.js'
$envFile = Join-Path $PSScriptRoot '..\.env'
if (-not (Test-Path $envFile)) {
  Write-Host "Missing $envFile"
  exit 1
}

$lines = Get-Content -Path $envFile
$entries = @()
foreach ($raw in $lines) {
  $line = $raw.Trim()
  if (-not $line -or $line.StartsWith('#')) { continue }
  $idx = $line.IndexOf('=')
  if ($idx -lt 0) { continue }
  $key = $line.Substring(0, $idx).Trim()
  $value = $line.Substring($idx + 1).Trim()
  if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
    $value = $value.Substring(1, $value.Length - 2)
  }
  if (-not $key -or $key.StartsWith('#')) { continue }
  $entries += @{ key = $key; value = $value }
}

$environments = @('production', 'preview', 'development')

foreach ($entry in $entries) {
  if ($entry.value -match 'replace_with_|your_|example\.com|dummy|placeholder|changeme|test_') {
    Write-Host "SKIP $($entry.key)"
    continue
  }

  foreach ($env in $environments) {
    $output = & $node $vc env add $entry.key $env --value $entry.value --force --yes --non-interactive --scope issah-s-projects 2>&1
    if ($LASTEXITCODE -eq 0) {
      Write-Host "OK   $($entry.key) $env"
    } else {
      Write-Host "FAIL $($entry.key) $env"
      Write-Host $output
    }
  }
}
