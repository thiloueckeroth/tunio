# Kleiner Testserver, nur von diesem PC aus erreichbar.
param([int]$Port = 8765, [switch]$Open)
$root = $PSScriptRoot
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.png'='image/png'; '.webmanifest'='application/manifest+json' }
$l = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), $Port
$l.Start()
Write-Host "Beatbuster laeuft: http://127.0.0.1:$Port/  (Beenden: Fenster schliessen)"
if ($Open) { Start-Process "http://127.0.0.1:$Port/" }
while ($true) {
  $c = $l.AcceptTcpClient()
  try {
    $c.ReceiveTimeout = 2000; $c.SendTimeout = 5000
    $s = $c.GetStream()
    $r = New-Object System.IO.StreamReader $s
    $line = $r.ReadLine()
    while ($r.ReadLine()) { }
    $path = [Uri]::UnescapeDataString((($line -split ' ')[1] -split '\?')[0]).TrimStart('/')
    if (-not $path) { $path = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $path))
    $type = $types[[IO.Path]::GetExtension($file)]
    if ($type -and $file.StartsWith($root + '\') -and (Test-Path -LiteralPath $file -PathType Leaf)) { $code = '200 OK'; $body = [IO.File]::ReadAllBytes($file) }
    else { $code = '404 Not Found'; $type = 'text/plain'; $body = [Text.Encoding]::ASCII.GetBytes('404') }
    $h = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $code`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n")
    $s.Write($h, 0, $h.Length); $s.Write($body, 0, $body.Length)
  } catch { } finally { $c.Close() }
}
