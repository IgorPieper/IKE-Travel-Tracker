param(
    [string]$IdentityFile = (Join-Path $PSScriptRoot 'Store-Identity.json'),
    [string]$MakeAppxPath = '',
    [string]$OutputPath = ''
)
$ErrorActionPreference = 'Stop'
try {
    $identity = Get-Content -LiteralPath $IdentityFile -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($field in @('Name','Publisher','PublisherDisplayName')) {
        if ([string]::IsNullOrWhiteSpace($identity.$field)) {
            throw "Fill in $field in Store-Identity.json using Product identity in Microsoft Partner Center. See START-HERE.txt."
        }
    }
    if ($identity.Name -notmatch '^[A-Za-z0-9][A-Za-z0-9.-]{2,49}$' -or $identity.Name -match '\.\.') {
        throw 'Package Identity Name must be the exact valid value from Partner Center.'
    }
    if ($identity.Publisher -notmatch '^CN=') { throw 'Publisher must be the exact CN=... value from Partner Center.' }
    if (-not $MakeAppxPath) {
        $sdkRoot = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
        if (Test-Path -LiteralPath $sdkRoot) {
            $candidate = Get-ChildItem -LiteralPath $sdkRoot -Directory | Sort-Object Name -Descending |
                ForEach-Object { Join-Path $_.FullName 'x64\makeappx.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
            if ($candidate) { $MakeAppxPath = $candidate }
        }
    }
    if (-not $MakeAppxPath -or -not (Test-Path -LiteralPath $MakeAppxPath)) {
        throw 'Install Windows SDK (https://developer.microsoft.com/windows/downloads/windows-sdk/), then run this again. Only the packaging tools are needed. Python is not required.'
    }
    $payload = Join-Path $PSScriptRoot 'Package'
    [xml]$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AppxManifest.xml.template') -Raw -Encoding UTF8
    $manifest.Package.Identity.SetAttribute('Name', [string]$identity.Name)
    $manifest.Package.Identity.SetAttribute('Publisher', [string]$identity.Publisher)
    $manifest.Package.Properties.PublisherDisplayName = [string]$identity.PublisherDisplayName
    $settings = New-Object System.Xml.XmlWriterSettings
    $settings.Encoding = New-Object System.Text.UTF8Encoding($false)
    $settings.Indent = $true
    $writer = [System.Xml.XmlWriter]::Create((Join-Path $payload 'AppxManifest.xml'), $settings)
    try { $manifest.Save($writer) } finally { $writer.Dispose() }
    if (-not $OutputPath) {
        $output = Join-Path $PSScriptRoot 'Upload'
        New-Item -ItemType Directory -Force -Path $output | Out-Null
        $version = [string]$manifest.Package.Identity.Version
        $OutputPath = Join-Path $output "IKE-Travel-Tracker-$version-x64.msix"
    }
    $OutputPath = [IO.Path]::GetFullPath($OutputPath)
    if (Test-Path -LiteralPath $OutputPath) { throw "Output already exists: $OutputPath. Rename it before creating another package." }
    & $MakeAppxPath pack /d $payload /p $OutputPath /o
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx validation failed (exit $LASTEXITCODE)." }
    $hash = (Get-FileHash -LiteralPath $OutputPath -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText(($OutputPath + '.sha256'), $hash + '  ' + [IO.Path]::GetFileName($OutputPath) + [Environment]::NewLine)
    Write-Host "Created: $OutputPath" -ForegroundColor Green
    Write-Host 'Upload this MSIX in Partner Center. This is unsigned; the Store signs approved submissions.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
