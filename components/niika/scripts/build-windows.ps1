# Optional bootstrap. PortableBuilder owns validation, compilation and packaging.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('arm64', 'x64')]
    [string]$Arch,
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$WebView2Package,
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$CompilerPackage,
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$Output
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$temp = $null
try {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
        throw 'Run this script on Windows.'
    }
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not [IO.File]::Exists($csc)) {
        $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
    }
    if (-not [IO.File]::Exists($csc)) { throw '.NET Framework csc.exe was not found.' }

    $root = Split-Path -Parent $PSScriptRoot
    $source = Join-Path $PSScriptRoot 'PortableBuilder.cs'
    $path = Join-Path ([IO.Path]::GetTempPath()) ('Niika-' + [guid]::NewGuid().ToString('N'))
    $temp = (New-Item -ItemType Directory -Path $path).FullName
    $builder = Join-Path $temp 'PortableBuilder.exe'
    $options = @(
        '/nologo', '/langversion:5', '/codepage:65001', '/target:exe', '/optimize+',
        "/out:$builder", '/reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Web.Extensions.dll',
        $source
    )
    & $csc @options
    if ($LASTEXITCODE -ne 0) { throw "Bootstrap compiler exited with code $LASTEXITCODE." }

    & $builder $root $WebView2Package $CompilerPackage $Arch $Output
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
} finally {
    if ($null -ne $temp) {
        try {
            [IO.File]::Delete((Join-Path $temp 'PortableBuilder.exe'))
            [IO.Directory]::Delete($temp, $false)
        } catch {
            Write-Warning "Check temporary directory $temp. $($_.Exception.Message)"
        }
    }
}
exit 0
