$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Install Docker Desktop and start it first.' }
docker info | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop with Linux containers, then retry.' }
function New-LeafmarkSecret {
  $bytes = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()
}
if (!(Test-Path .env)) {
  $existing = docker volume ls --filter "label=com.docker.compose.project=folio-pro" --format "{{.Name}}"
  if ($LASTEXITCODE -ne 0) { throw 'Could not check for existing Docker volumes.' }
  if ($existing) { throw 'Existing library detected. Copy your original .env into this folder before starting. Do not regenerate the master key.' }
  Get-Content .env.example | ForEach-Object {
    if ($_.EndsWith('=GENERATE')) { $_.Replace('GENERATE',(New-LeafmarkSecret)) } else { $_ }
  } | Set-Content -Encoding ascii .env
  Write-Host 'Created .env. Back it up securely. ADMIN_PASSWORD is the first admin password.'
}
if (Select-String -Quiet -Path .env -Pattern '=GENERATE$') { throw 'Replace GENERATE values or remove your unused template copy and run again.' }
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Invalid Compose configuration. Check .env.' }
docker compose up --build -d
if ($LASTEXITCODE -ne 0) { throw 'Start failed. Run docker compose logs --tail 80 api web db minio qdrant' }
foreach ($attempt in 1..60) {
  try {
    $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 3
    if ($health.ready) {
      Write-Host 'Leafmark is ready on http://127.0.0.1:3000'
      Start-Process 'http://127.0.0.1:3000'
      exit 0
    }
  } catch { Start-Sleep -Seconds 2 }
}
throw 'Check docker compose ps and docker compose logs web api.'
