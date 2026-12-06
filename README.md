# Marcador · Los Juegos de la Senna

Primera versión (6/12/2026, [TASK-18](../backlog/tasks/task-18%20-%20Crear-la-primera-versión-del-marcador-web-de-Los-Juegos-de-la-Senna.md)). Es una web estática para GitHub Pages: no necesita compilación ni dependencias. Lee la fuente cada pocos segundos y anima cada partida nueva una sola vez mientras la página está abierta. **No está publicada.** La vista previa usa una copia local de la hoja.

## Vista previa local

```powershell
powershell -ExecutionPolicy Bypass -File herramientas\Servir-Marcador.ps1
```

Abre `http://localhost:8765/`. Parámetros útiles: `?proyeccion` (escenario 16:9 sin pantalla completa), `?intervalo=1` (segundos entre lecturas), `?estabilidad=6`, `?reducido`, `?reiniciar` (borra lo guardado en el navegador).

Simular partidas con la página abierta. Solo cambia `datos/marcador.json` y nunca la hoja:

```powershell
powershell -ExecutionPolicy Bypass -File herramientas\Simular-Partida.ps1 -Escenario en-curso   # no se anima
powershell -ExecutionPolicy Bypass -File herramientas\Simular-Partida.ps1 -Escenario cerrar     # empate y cambio de líder
powershell -ExecutionPolicy Bypass -File herramientas\Simular-Partida.ps1 -Escenario bang       # gana el Renegado (+2)
powershell -ExecutionPolicy Bypass -File herramientas\Simular-Partida.ps1 -Escenario sin-marca  # Pocha sin casilla: regla de estabilidad
powershell -ExecutionPolicy Bypass -File herramientas\Simular-Partida.ps1 -Escenario restaurar
```

Corte de conexión: `http://localhost:8765/__sin-conexion?activar=1` (y `=0` para volver).

Teclas: **F**, proyección a pantalla completa; **M**, movimiento reducido; **L**, Liga de rendimiento; **R**, resultados; **U**, repetir la última escena de la vista abierta (ensayo).

## Archivos

| Archivo | Función |
| --- | --- |
| `index.html`, `estilo.css` | Marcador, columna lateral, resultados y rótulo inferior. Distribución para proyección (1920 × 1080 escalado) y para móvil. |
| `config.js` | URL de la fuente, intervalo, regla de estabilidad y **campos autorizados**. |
| `puntuacion.js` | Reglas de la hoja: puestos con empate compartido, puntos por puesto o por bando, Tute y Liga de rendimiento. |
| `marcador.js` | Lectura, detección de cierre, cola de escenas, respaldo sin conexión y escena de llegada. |
| `datos/marcador.json` | Copia local de los datos de exhibición propuestos (5 partidas del 5/12/2026). `marcador.base.json` es la copia que restaura el simulador. |
| `apps-script/Codigo.gs` | **Propuesta sin desplegar** de conexión directa de solo lectura. |
| `fuentes/` | Space Grotesk y JetBrains Mono (OFL), reutilizadas de FOR. |

## Reglas leídas en la hoja (6/12/2026, solo lectura)

- La pestaña oculta `Partidas` consolida cada pestaña de juego y `Bang! roles`. Una fila cuenta si su `Estado` es `OK`.
- **Juegos con marcador.** Puesto = jugadores con más puntos + 1. Los empatados comparten puesto y cobran los mismos puntos, y se salta el siguiente puesto (1, 2, 2, 4). Puntos según `Juegos`: Terraforming Mars 5/3/1/0,5; Pocha 3/1/0,5. Solo Terraforming Mars puntúa el 4.º.
- **Tute**: se anotan puntos de derrota (0–5). Gana quien tiene menos («superviviente»). Solo puntúa el ganador y no hay 2.º ni 3.º.
- **Bang!**: cada ganador cobra los puntos de su bando (Forajidos 1, Sheriff y ayudantes 1, Renegado 2) y suma una victoria.
- **Clasificación**: suma de puntos. Si hay empate, se comparte el puesto. En pantalla, el empate se ordena por victorias y después por el orden de `Jugadores`. Coincide con la hoja: Coque 7,5; Chema 4 y Andre 4 (2.º); Varo 3,5; Digui 1.

## Liga de rendimiento (vista «Rendimiento»)

Reglas tomadas de las columnas `R …` de cada pestaña de juego y de `Ranking rendimiento`:

- Solo se evalúan juegos con marcador que tengan puntos configurados. Bang! no entra.
- Cada partida reparte una **bolsa** igual a la suma de sus puntos por puesto: 9,5 en Terraforming Mars y 4,5 en Pocha. En Tute, la bolsa son sus puntos de victoria.
- Rendimiento = bolsa × (peso × cuota por puesto + (1 − peso) × cuota por marcador). El peso es `Juegos!G7` = 0,5.
  - La cuota por puesto reparte entre los empatados los puntos de los puestos que ocupan y los divide entre los puntos disponibles para N jugadores.
  - La cuota por marcador es el marcador entre la suma de marcadores, con corrección si hay negativos.
- La clasificación suma el rendimiento. Si hay empate, se comparte el puesto. La media es el rendimiento entre las partidas evaluadas. Es «oficial» con `Juegos!G4` = 10 partidas evaluadas.
- Coincide con la hoja con una diferencia menor de 10⁻⁹: Coque 4,33; Varo 3,25; Andre 2,86; Chema 2,38; Digui 1,19.

La escena de llegada se juega en la liga que está a la vista. La otra liga se actualiza en silencio y conserva sus flechas de subida y bajada. Si se ve la liga de rendimiento y llega un Bang!, la escena pasa al marcador de resultados.

## Detección de «partida cerrada»

- Con la casilla propuesta (`"cerrada": true`), la escena se lanza en la siguiente lectura. Si la partida está a medias (`false`), se indica en curso y no se anima.
- Sin casilla, la fila debe seguir idéntica durante `estabilidadMs` (60 s por defecto) antes de animarse. Así se evita animar mientras se escriben los marcadores uno a uno: la hoja da `OK` en cuanto hay dos.
- Al abrir la página no se reproduce nada. Solo se anima lo que llega con la página abierta y cada partida se anima una vez.

## Escena de llegada

Dura unos 19 s:

1. Velo y línea de luz. El rótulo «Partida cerrada» se revela con un barrido de máscara.
2. Las filas se separan y la partida nace de una rendija de luz.
3. Los resultados aparecen del último al primero, con contadores. El ganador recibe un barrido de luz, chispas y un sello.
4. Cada ficha de puntos (+5, +3…) viaja en arco hasta su fila y el total sube.
5. La tarjeta se guarda en «Última partida». Las filas viajan en arco a su nuevo puesto, con estela verde si suben y roja si bajan.
6. Si cambia el liderato, la cámara se acerca a la cabeza, la corona viaja del líder anterior al nuevo y aparece un rótulo inferior. Después se muestra el resumen de movimientos.

Con movimiento reducido se ve la tarjeta final quieta, la clasificación actualizada y un rótulo estático.

