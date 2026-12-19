$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (Test-Path .env.preview) { throw 'Existing .env.preview left unchanged.' }
function New-LeafmarkSecret {
    $bytes = New-Object byte[] 32
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
}
@("DB_PASSWORD=$(New-LeafmarkSecret)", "MASTER_KEY=$(New-LeafmarkSecret)", "ADMIN_PASSWORD=$(New-LeafmarkSecret)") | Set-Content .env.preview -Encoding ascii
Write-Host 'Created local .env.preview. Keep it private. Run docker compose --env-file .env.preview -f compose.render.yaml up -d --build'
