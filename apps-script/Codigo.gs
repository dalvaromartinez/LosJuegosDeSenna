/**
 * PROPUESTA · NO DESPLEGADA. No se ha añadido a la hoja ni se ha publicado.
 *
 * Servicio de solo lectura para el marcador de «Los Juegos de la Senna».
 * Se vincularía a la hoja (Extensiones › Apps Script) y se implementaría como aplicación web:
 *   Ejecutar como: el propietario · Quién tiene acceso: cualquier usuario.
 * Así la web de GitHub Pages lee un JSON con SOLO los campos autorizados y el documento
 * conserva sus permisos actuales (no hay que compartirlo ni publicarlo en la web).
 *
 * Campos que entrega: jugadores, reglas (puntos por puesto y por bando), y por partida:
 * id, juego, fecha, estado, cerrada (si existe la casilla), marcadores o bando/participantes/ganadores.
 * NO entrega: roles de Bang!, invitados ni notas. El rendimiento lo recalcula la web con
 * las mismas reglas (peso de posición y mínimo oficial salen de Juegos!G7 y G4).
 */
const HOJA_BANG = 'Bang! roles';
const ZONA = 'Europe/Madrid';
const SEGUNDOS_CACHE = 3; // varias pantallas abiertas comparten la misma lectura
const MODOS = { Tute: 'superviviente' }; // Tute: gana el menor número de puntos de derrota

function doGet() {
  const cache = CacheService.getScriptCache();
  let json = cache.get('marcador');
  if (!json) {
    json = JSON.stringify(construirMarcador());
    cache.put('marcador', json, SEGUNDOS_CACHE);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function construirMarcador() {
  const ss = SpreadsheetApp.getActive();
  const jugadores = ss.getSheetByName('Jugadores').getRange('A2:A').getValues().flat().filter(String);
  const juegos = ss.getSheetByName('Juegos');
  const puntosPorPuesto = {};
  const modos = { ...MODOS };
  const rendimientoPorJuego = {};
  const registros = {};
  const opciones = juegos.getRange('L2:N101').getValues();
  const codigos = { 'Mayor marcador': 'marcador', 'Menor marcador': 'menor', 'Solo ganador (mayor)': 'ganador_mayor', 'Solo ganador (menor)': 'ganador_menor' };
  juegos.getRange('A2:E101').getValues().forEach((f, i) => {
    if (!f[0]) return;
    const [modo, rendimiento, registro] = opciones[i];
    if (i >= 6 && codigos[modo]) modos[f[0]] = codigos[modo];
    if (i >= 6) rendimientoPorJuego[f[0]] = rendimiento !== 'No';
    registros[f[0]] = registro || f[0];
    const tabla = f.slice(1, 5).map((v) => (v === '' ? 0 : Number(v)));
    while (tabla.length && tabla[tabla.length - 1] === 0) tabla.pop();
    puntosPorPuesto[f[0]] = tabla;
  });
  const puntosPorBando = {};
  const puntosPorBando6 = {};
  juegos.getRange('I2:K4').getValues().filter((f) => f[0]).forEach((f) => {
    puntosPorBando[f[0]] = Number(f[1]) || 0;
    puntosPorBando6[f[0]] = Number(f[2]) || 0;
  });

  const partidas = [];
  Object.keys(puntosPorPuesto).filter((nombre) => nombre !== 'Bang!').forEach((nombre) => {
    const hoja = ss.getSheetByName(registros[nombre]);
    if (!hoja) return;
    const valores = hoja.getDataRange().getValues();
    const cab = valores[0];
    const col = (t) => cab.indexOf(t);
    const cFecha = col('Fecha'), cEstado = col('Estado'), cCerrada = col('Cerrada');
    const cJug = jugadores.map((j) => [j, col(j)]).filter(([, c]) => c >= 0);
    if (cFecha < 0 || cEstado < 0 || cJug.length < 2) return;
    for (let i = 1; i < valores.length; i++) {
      const f = valores[i];
      if (!(f[cFecha] instanceof Date)) continue;
      const marcadores = {};
      cJug.forEach(([j, c]) => { if (typeof f[c] === 'number') marcadores[j] = f[c]; });
      const p = { id: `${nombre}#${i + 1}`, juego: nombre, fecha: fecha(f[cFecha]), estado: String(f[cEstado] || ''), marcadores };
      if (cCerrada >= 0) p.cerrada = f[cCerrada] === true;
      partidas.push(p);
    }
  });

  const bang = ss.getSheetByName(HOJA_BANG);
  if (bang) {
    const valores = bang.getDataRange().getValues();
    const cab = valores[0];
    const col = (t) => cab.indexOf(t);
    const cCerrada = col('Cerrada');
    const cJug = jugadores.map((j) => [j, col(j)]).filter(([, c]) => c >= 0);
    for (let i = 1; i < valores.length; i++) {
      const f = valores[i];
      if (!(f[col('Fecha')] instanceof Date)) continue;
      const p = {
        id: `Bang!#${i + 1}`, juego: 'Bang!', fecha: fecha(f[col('Fecha')]), estado: String(f[col('Estado')] || ''),
        bando: String(f[col('Bando ganador')] || ''),
        participantes: cJug.filter(([, c]) => f[c] !== '').map(([j]) => j),              // el rol no se envía
        ganadores: String(f[col('Ganadores registrados')] || '').split(',').map((s) => s.trim()).filter(Boolean)
      };
      if (cCerrada >= 0) p.cerrada = f[cCerrada] === true;
      partidas.push(p);
    }
  }

  const pesoPosicion = Number(juegos.getRange('G7').getValue());   // «Peso posición» (liga de rendimiento)
  const minimoOficial = Number(juegos.getRange('G4').getValue());  // «Mínimo general» (oficial)
  return { liga: ss.getName(), generado: new Date().toISOString(), jugadores, reglas: { puntosPorPuesto, puntosPorBando, puntosPorBando6, modos, rendimientoPorJuego, pesoPosicion, minimoOficial }, partidas };
}

function fecha(d) { return Utilities.formatDate(d, ZONA, 'yyyy-MM-dd'); }
