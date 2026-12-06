# Servidor estático de vista previa para el marcador (sin instalar nada).
# Uso:  powershell -ExecutionPolicy Bypass -File herramientas\Servir-Marcador.ps1 [-Puerto 8765]
# Extras de prueba:
#   /__sin-conexion?activar=1  -> datos/ responde 503 (simula un corte)
#   /__sin-conexion?activar=0  -> vuelve a servir los datos
param([int]$Puerto = 8765)

$raiz = Split-Path -Parent $PSScriptRoot
$tipos = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.woff2' = 'font/woff2'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'
  '.md' = 'text/plain; charset=utf-8'; '.ico' = 'image/x-icon'
}
$sinConexion = $false
$oyente = [System.Net.HttpListener]::new()
$oyente.Prefixes.Add("http://localhost:$Puerto/")
$oyente.Start()
Write-Host "Marcador en http://localhost:$Puerto/  (Ctrl+C para parar)"
try {
  while ($oyente.IsListening) {
    $ctx = $oyente.GetContext()
    $ruta = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
    $res = $ctx.Response
    $res.Headers['Cache-Control'] = 'no-store'
    try {
      if ($ruta -eq '/__sin-conexion') {
        $sinConexion = $ctx.Request.QueryString['activar'] -eq '1'
        $b = [Text.Encoding]::UTF8.GetBytes("sin-conexion=$sinConexion")
        $res.OutputStream.Write($b, 0, $b.Length); $res.Close(); continue
      }
      if ($sinConexion -and $ruta.StartsWith('/datos/')) { $res.StatusCode = 503; $res.Close(); continue }
      if ($ruta.EndsWith('/')) { $ruta += 'index.html' }
      $archivo = [IO.Path]::GetFullPath((Join-Path $raiz $ruta.TrimStart('/')))
      if (-not $archivo.StartsWith($raiz) -or -not (Test-Path $archivo -PathType Leaf)) { $res.StatusCode = 404; $res.Close(); continue }
      $ext = [IO.Path]::GetExtension($archivo).ToLower()
      $res.ContentType = $(if ($tipos.ContainsKey($ext)) { $tipos[$ext] } else { 'application/octet-stream' })
      $bytes = [IO.File]::ReadAllBytes($archivo)
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch { $res.StatusCode = 500 } finally { $res.Close() }
  }
} finally { $oyente.Stop() }
