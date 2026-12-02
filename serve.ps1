# Tiny local web server for Windows (no installs needed). Started by start-local.bat
$port = 8000
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
try { $listener.Start() } catch {
  Write-Host "Port $port is busy. Close other servers, or change `$port at the top of serve.ps1."; Read-Host "Press Enter to close"; exit
}
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.json'='application/json'; '.png'='image/png'; '.svg'='image/svg+xml'; '.ico'='image/x-icon' }
Write-Host "Askworx is running:"
Write-Host "  Public page : http://localhost:$port/"
Write-Host "  Admin panel : http://localhost:$port/admin/"
Write-Host "Keep this window open while testing. Press Ctrl+C to stop."
Start-Process "http://localhost:$port/"
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $p = $ctx.Request.Url.LocalPath
  $f = Join-Path $root ($p.TrimStart('/') -replace '/', '\')
  if (Test-Path $f -PathType Container) {
    if ($p.EndsWith('/')) { $f = Join-Path $f 'index.html' } else { $ctx.Response.Redirect($p + '/'); $ctx.Response.Close(); continue }
  }
  if ((Test-Path $f -PathType Leaf) -and $f.StartsWith($root)) {
    $ext = [IO.Path]::GetExtension($f).ToLower()
    $ctx.Response.ContentType = $(if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' })
    $bytes = [IO.File]::ReadAllBytes($f)
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  } else { $ctx.Response.StatusCode = 404 }
  $ctx.Response.Close()
}
