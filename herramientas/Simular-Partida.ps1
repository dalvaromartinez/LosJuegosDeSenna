# Simula la llegada de resultados modificando SOLO la copia local datos/marcador.json.
# No toca la hoja de Google. Cada escenario reescribe el archivo a partir de datos/marcador.base.json.
#   en-curso   Terraforming Mars con dos marcadores y "cerrada": false  -> no debe animarse
#   cerrar     la misma partida completa y "cerrada": true             -> una animación (empate y cambio de líder)
#   bang       añade un Bang! ganado por el Renegado                    -> segunda animación
#   sin-marca  añade una Pocha sin marca de cierre                      -> se anima tras la regla de estabilidad
#   restaurar  vuelve a la copia de la hoja
param([Parameter(Mandatory)][ValidateSet('en-curso', 'cerrar', 'bang', 'sin-marca', 'restaurar')][string]$Escenario)

$datos = Join-Path (Split-Path -Parent $PSScriptRoot) 'datos'
$base = [IO.File]::ReadAllText((Join-Path $datos 'marcador.base.json'))

$tmParcial = '{ "id": "Terraforming Mars#3", "juego": "Terraforming Mars", "fecha": "2026-12-06", "estado": "OK", "cerrada": false, "marcadores": { "Varo": 80, "Andre": 74 } }'
$tmCompleta = '{ "id": "Terraforming Mars#3", "juego": "Terraforming Mars", "fecha": "2026-12-06", "estado": "OK", "cerrada": true, "marcadores": { "Coque": 55, "Digui": 60, "Chema": 74, "Andre": 74, "Varo": 80 } }'
$bang = '{ "id": "Bang!#6", "juego": "Bang!", "fecha": "2026-12-06", "estado": "OK", "cerrada": true, "bando": "Renegado", "participantes": ["Coque", "Digui", "Chema", "Andre", "Varo"], "ganadores": ["Digui"] }'
$pocha = '{ "id": "Pocha#3", "juego": "Pocha", "fecha": "2026-12-06", "estado": "OK", "marcadores": { "Coque": 210, "Digui": 120, "Chema": 150, "Andre": 150, "Varo": 90 } }'

$extra = switch ($Escenario) {
  'en-curso' { @($tmParcial) }
  'cerrar' { @($tmCompleta) }
  'bang' { @($tmCompleta, $bang) }
  'sin-marca' { @($tmCompleta, $bang, $pocha) }
  'restaurar' { @() }
}
$texto = $base
if ($extra.Count) {
  $i = $base.LastIndexOf(']')
  $texto = $base.Substring(0, $i).TrimEnd() + ",`n    " + ($extra -join ",`n    ") + "`n  " + $base.Substring($i)
}
$texto = $texto -replace '"generado": "[^"]*"', ('"generado": "' + (Get-Date).ToString('yyyy-MM-ddTHH:mm:ssK') + '"')
[IO.File]::WriteAllText((Join-Path $datos 'marcador.json'), $texto, [Text.UTF8Encoding]::new($false))
Write-Host "Escenario '$Escenario' escrito $(Get-Date -Format 'HH:mm:ss.fff')"
