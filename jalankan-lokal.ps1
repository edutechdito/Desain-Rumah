# Server lokal sederhana tanpa perlu Node.js atau Python
# Cara pakai: Klik kanan file ini -> Run with PowerShell
# Lalu buka browser di http://localhost:8080

param(
    [int]$Port = 8080
)

$Root = $PSScriptRoot
if (-not $Root) { $Root = (Get-Location).Path }

$MimeTypes = @{
    ".html"        = "text/html; charset=utf-8"
    ".css"         = "text/css; charset=utf-8"
    ".js"          = "application/javascript; charset=utf-8"
    ".mjs"         = "application/javascript; charset=utf-8"
    ".json"        = "application/json; charset=utf-8"
    ".webmanifest" = "application/manifest+json; charset=utf-8"
    ".svg"         = "image/svg+xml"
    ".png"         = "image/png"
    ".jpg"         = "image/jpeg"
    ".jpeg"        = "image/jpeg"
    ".ico"         = "image/x-icon"
}

$Listener = New-Object System.Net.HttpListener
$Prefix = "http://localhost:$Port/"
$Listener.Prefixes.Add($Prefix)

try {
    $Listener.Start()
    Write-Host "Rumah Design Studio Edutechdito berjalan di $Prefix" -ForegroundColor Cyan
    Write-Host "Tekan Ctrl+C untuk menghentikan server." -ForegroundColor Gray
    Start-Process $Prefix

    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        $Request = $Context.Request
        $Response = $Context.Response

        $RelPath = $Request.Url.AbsolutePath.TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }
        $RelPath = [System.Uri]::UnescapeDataString($RelPath).Replace('/', [System.IO.Path]::DirectorySeparatorChar)
        $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $RelPath))

        if ($FullPath.StartsWith($Root) -and (Test-Path $FullPath -PathType Leaf)) {
            $Ext = [System.IO.Path]::GetExtension($FullPath).ToLower()
            $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
            $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
            $Response.ContentType = $ContentType
            $Response.ContentLength64 = $Bytes.Length
            $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
        } else {
            $Response.StatusCode = 404
            $Msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
            $Response.OutputStream.Write($Msg, 0, $Msg.Length)
        }
        $Response.OutputStream.Close()
    }
}
finally {
    if ($Listener.IsListening) { $Listener.Stop() }
    $Listener.Close()
}
