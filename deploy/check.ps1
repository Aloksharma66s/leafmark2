param([Parameter(Mandatory=$true)][string]$Url)
$ErrorActionPreference = 'Stop'
$base = $Url.TrimEnd('/')
$ready = Invoke-RestMethod "$base/api/health" -TimeoutSec 150
if (!$ready.ready) { throw 'The library is not ready.' }
if ($ready.edition -ne "leafmark-render-3.1") {throw 'Wrong deployment. Open the new Blueprint web service.'}
$opts = Invoke-RestMethod "$base/api/account-options" -TimeoutSec 30
$site = Invoke-WebRequest "$base/" -UseBasicParsing -TimeoutSec 30
if ($site.Content -notmatch 'Leafmark') {throw 'Unexpected frontend response.'}
Write-Host "Leafmark frontend and API responded. Registration: $($opts.signup). Mail: $($opts.mail). Google configured: $([bool]$opts.googleClientId)"
