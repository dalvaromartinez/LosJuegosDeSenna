/* Marcador · Los Juegos de la Senna
   Lectura periódica de la fuente, detección de partidas cerradas, escena de llegada
   (una sola vez por resultado nuevo con la página abierta) y respaldo sin conexión.
   Sin librerías: el patrón de elemento compartido sigue la idea de GSAP Flip y
   reveal.js Auto-Animate, resuelto con la Web Animations API, como en FOR. */
(function () {
  'use strict';
  const C = window.MARCADOR_CONFIG;
  const P = window.Puntuacion;
  const q = new URLSearchParams(location.search);
  const INTERVALO = Number(q.get('intervalo')) * 1000 || C.intervaloMs;
  const ESTABILIDAD = q.has('estabilidad') ? Number(q.get('estabilidad')) * 1000 : C.estabilidadMs;
  const CLAVE = 'ljs-marcador:' + C.fuente.url + ':';
  const CAMPOS = C.campos;

  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app'), camara = $('#camara'), fondo = $('#fondo'), filas = $('#filas');
  const escena = $('#escena'), lienzo = $('#chispas'), conexion = $('#conexion');
  let CEL = null; // celebraciones por partida y cierre de jornada (celebraciones.js)
  const COLORES = ['#FFB547', '#4EA8FF', '#3DDC97', '#FF6B8B', '#B57CFF', '#5CE1E6', '#C7F464', '#FF8A5B'];
  const CORONA = '<svg class="corona" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 18h18l1-11-5.5 4L12 4 7.5 11 2 7l1 11Zm0 2h18v2H3z"/></svg>';

  const cargar = (k, def = null) => { try { const v = localStorage.getItem(CLAVE + k); return v ? JSON.parse(v) : def; } catch { return def; } };
  const guardar = (k, v) => { try { localStorage.setItem(CLAVE + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
  if (q.has('reiniciar')) Object.keys(localStorage).filter((k) => k.startsWith(CLAVE)).forEach((k) => localStorage.removeItem(k));

  const S = {
    datos: null,
    vistas: null,                          // ids ya incorporados al marcador en esta página
    encoladas: new Set(), cola: [], ocupado: false,
    observadas: new Map(),                 // id -> { firma, desde } (regla de estabilidad)
    ultimaLectura: null,
    llegadas: new Map(cargar('llegadas', [])),
    ultimaId: cargar('ultimaId'),
    mov: new Map(cargar('mov', [])),
    movRend: new Map(cargar('movRend', [])),
    firmaPintada: '',
    historial: []                          // escenas reproducidas en esta página (para pruebas)
  };

  /* ---------- Utilidades ---------- */
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, dec = 2, fijo = false) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: dec, minimumFractionDigits: fijo ? dec : 0 });
  const fecha = (f) => { const [a, m, d] = String(f).split('-'); return d ? `${d}/${m}/${a}` : String(f); };
  const hora = (d, seg) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: seg ? '2-digit' : undefined });
  const reducido = () => document.body.classList.contains('reducido');
  const proy = () => document.body.classList.contains('proyeccion');
  const color = (nombre) => { const i = (S.datos?.jugadores || []).indexOf(nombre); return COLORES[(i >= 0 ? i : [...nombre].reduce((a, c) => a + c.charCodeAt(0), 0)) % COLORES.length]; };
  const iniciales = (n) => n.slice(0, 2);
  const valido = (d) => d && Array.isArray(d.partidas) && Array.isArray(d.jugadores) && d.reglas && typeof d.reglas === 'object';
  const animar = (el, frames, opt) => reducido() || !el ? Promise.resolve() : el.animate(frames, { fill: 'forwards', easing: 'cubic-bezier(.16,.84,.24,1)', ...opt }).finished.catch(() => {});

  function escala() { return proy() ? Number(document.body.style.getPropertyValue('--k')) || 1 : 1; }
  /* Caja de un elemento en el sistema de coordenadas de la escena (px de pantalla o del escenario 1920×1080). */
  function caja(el) {
    const r = el.getBoundingClientRect();
    if (!proy()) return { x: r.left, y: r.top, w: r.width, h: r.height };
    const a = app.getBoundingClientRect(), k = escala();
    return { x: (r.left - a.left) / k, y: (r.top - a.top) / k, w: r.width / k, h: r.height / k };
  }
  const centro = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

  /* ---------- Partidas mostradas y clasificación ---------- */
  function mostradas() {
    if (!S.datos) return [];
    const validas = S.datos.partidas.filter((p) => P.valida(p, S.datos.reglas) && p.cerrada !== false);
    const lista = S.vistas ? validas.filter((p) => S.vistas.has(p.id)) : validas;
    return lista;
  }
  const clasif = (partidas) => P.clasificacion(partidas, S.datos.jugadores, S.datos.reglas);

  /* Dos ligas con su propia tabla, misma escena: resultados (puntos) y rendimiento. */
  const LIGAS = {
    resultados: {
      id: 'resultados', vista: 'marcador', cont: filas, ultima: '#ultima', mov: 'mov', unidad: 'pts', dec: 2,
      clasif: (ps) => clasif(ps),
      valores: (p) => new Map(P.resultado(p, S.datos.reglas).map((r) => [r.nombre, r.puntos])),
      permitido: () => CAMPOS.puntos,
      incluye: () => true
    },
    rendimiento: {
      id: 'rendimiento', vista: 'rendimiento', cont: $('#filas-rend'), ultima: '#ultima-rend', mov: 'movRend', unidad: 'rend.', dec: 2, fijo: true,
      clasif: (ps) => P.clasificacionRendimiento(ps, S.datos.jugadores, S.datos.reglas),
      valores: (p) => P.rendimiento(p, S.datos.reglas) || new Map(),
      permitido: () => CAMPOS.rendimiento,
      incluye: (p) => P.evaluable(p, S.datos.reglas)
    }
  };
  const vistaActual = () => ($('#vista-rendimiento').hidden ? ($('#vista-resultados').hidden ? 'marcador' : 'resultados') : 'rendimiento');
  const ligaDeVista = () => (vistaActual() === 'rendimiento' && CAMPOS.rendimiento ? LIGAS.rendimiento : LIGAS.resultados);
  function porLlegada(lista) {
    return lista.map((p, i) => ({ p, i })).sort((a, b) =>
      String(a.p.fecha).localeCompare(String(b.p.fecha)) || (a.p.hora || '').localeCompare(b.p.hora || '') || (S.llegadas.get(a.p.id) || 0) - (S.llegadas.get(b.p.id) || 0) || a.i - b.i).map((x) => x.p);
  }

  /* ---------- Lectura de la fuente ---------- */
  async function leer() {
    try {
      const sep = C.fuente.url.includes('?') ? '&' : '?';
      const r = await fetch(C.fuente.url + sep + '_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = await r.json();
      if (!valido(d)) throw new Error('Formato no válido');
      S.ultimaLectura = new Date();
      guardar('ultimo', { datos: d, t: S.ultimaLectura.toISOString() });
      estadoConexion('directo');
      procesar(d);
    } catch (e) {
      estadoConexion('pendiente', e);
    } finally {
      setTimeout(leer, INTERVALO);
    }
  }

  function procesar(d) {
    S.datos = d;
    const reglas = d.reglas, ahora = Date.now();
    const validas = d.partidas.filter((p) => P.valida(p, reglas));
    if (!S.vistas) {
      /* Al abrir la página no se reproduce nada: lo ya cerrado entra directamente en el marcador. */
      S.vistas = new Set(validas.filter((p) => p.cerrada !== false).map((p) => p.id));
    }
    const enCurso = [];
    for (const p of validas) {
      if (S.vistas.has(p.id) || S.encoladas.has(p.id)) continue;
      if (p.cerrada === true) { encolar(p); continue; }
      if (p.cerrada === false) { enCurso.push({ p }); continue; }
      const firma = JSON.stringify([p.marcadores, p.ganadores, p.bando, p.participantes]);
      const o = S.observadas.get(p.id);
      if (!o || o.firma !== firma) { S.observadas.set(p.id, { firma, desde: ahora }); enCurso.push({ p, falta: ESTABILIDAD }); }
      else if (ahora - o.desde >= ESTABILIDAD) encolar(p);
      else enCurso.push({ p, falta: ESTABILIDAD - (ahora - o.desde) });
    }
    for (const p of d.partidas) if (!P.valida(p, reglas) && p.juego && !S.vistas.has(p.id)) enCurso.push({ p });
    pintarEnCurso(enCurso);
    if (!S.ocupado) pintarTodo();
    siguiente();
    CEL.actualizar();
  }

  function encolar(p) { S.encoladas.add(p.id); S.cola.push(p.id); }

  async function siguiente() {
    /* Con la jornada cerrada (secuencia o tablas) las partidas nuevas esperan a que se reabra. */
    if (S.ocupado || !S.cola.length || CEL.bloquea()) return;
    const id = S.cola.shift();
    const p = S.datos.partidas.find((x) => x.id === id);
    if (!p || !P.valida(p, S.datos.reglas)) { S.encoladas.delete(id); return siguiente(); }
    S.ocupado = true;
    const previas = mostradas();
    S.llegadas.set(id, Date.now()); guardar('llegadas', [...S.llegadas].slice(-300));
    /* La escena se juega en la liga que se está viendo; la otra liga se actualiza en silencio. */
    let L = ligaDeVista();
    if (!L.incluye(p)) L = LIGAS.resultados;
    for (const otra of Object.values(LIGAS)) {
      if (otra === L || !otra.incluye(p)) continue;
      const m = movimientos(otra.clasif(previas), otra.clasif([...previas, p]));
      S[otra.mov] = m; guardar(otra.mov, [...m]);
    }
    try { await reproducir(p, L.clasif(previas), L.clasif([...previas, p]), L); } catch (e) { console.error(e); limpiarEscena(); }
    S.vistas.add(id);
    S.encoladas.delete(id); // solo ahora: mientras dura la escena, el sondeo no puede volver a encolarla
    S.ultimaId = id; guardar('ultimaId', id);
    S.ocupado = false;
    pintarTodo(true);
    CEL.actualizar();
    setTimeout(siguiente, 700);
  }

  /* ---------- Pintado ---------- */
  function estadoConexion(estado) {
    conexion.dataset.estado = estado;
    const t = conexion.querySelector('span');
    let aviso = $('#aviso');
    if (estado === 'directo') {
      t.textContent = 'En directo · ' + hora(S.ultimaLectura, true);
      aviso?.remove();
    } else if (estado === 'pendiente') {
      const cuando = S.ultimaLectura ? hora(S.ultimaLectura) : null;
      t.textContent = cuando ? `Sin conexión · último válido ${cuando}` : 'Sin conexión';
      if (!aviso) { aviso = document.createElement('p'); aviso.id = 'aviso'; aviso.className = 'aviso'; aviso.setAttribute('role', 'alert'); $('.cabecera').after(aviso); }
      aviso.textContent = cuando
        ? `Sin conexión con la hoja. Se muestra el último marcador válido, leído a las ${cuando}. Pendiente de actualizar: se pondrá al día solo al volver la conexión.`
        : 'Sin conexión con la hoja y sin marcador guardado. Se mostrará en cuanto vuelva la conexión.';
    }
  }

  function pintarEnCurso(lista) {
    const el = $('#en-curso');
    if (!lista.length) { el.hidden = true; return; }
    const x = lista[0];
    el.hidden = false;
    el.textContent = x.falta != null
      ? `Comprobando cierre · ${x.p.juego} · ${Math.ceil(x.falta / 1000)} s`
      : `Partida en curso · ${x.p.juego}` + (lista.length > 1 ? ` (+${lista.length - 1})` : '');
  }

  function crearFila(nombre) {
    const n = document.createElement('div');
    n.className = 'fila jugador';
    n.setAttribute('role', 'row');
    n.dataset.jugador = nombre;
    n.style.setProperty('--color', color(nombre));
    n.innerHTML = `<span role="cell" class="c-puesto"></span><span role="cell" class="c-mov"></span>
      <span role="cell" class="c-jugador"><span class="ficha">${esc(iniciales(nombre))}</span><span class="nombre">${esc(nombre)}</span></span>
      <span role="cell" class="c-num c-pj"></span><span role="cell" class="c-num c-v"></span><span role="cell" class="c-num c-pod"></span>
      <span role="cell" class="c-pts"></span>`;
    return n;
  }

  function rellenar(n, e, m, L = LIGAS.resultados) {
    n.querySelector('.c-puesto').textContent = e.puesto;
    const mov = n.querySelector('.c-mov');
    mov.className = 'c-mov';
    if (m === 'nuevo') { mov.textContent = 'NEW'; mov.classList.add('mov-sube'); mov.title = 'Entra en la clasificación'; }
    else if (m > 0) { mov.textContent = '▲' + m; mov.classList.add('mov-sube'); mov.title = `Sube ${m}`; }
    else if (m < 0) { mov.textContent = '▼' + -m; mov.classList.add('mov-baja'); mov.title = `Baja ${-m}`; }
    else { mov.textContent = ''; mov.title = ''; }
    n.querySelector('.c-pj').textContent = e.partidas;
    if (L.id === 'rendimiento') {
      n.querySelector('.c-v').textContent = fmt(e.media, 2, true);
      const of = n.querySelector('.c-pod');
      of.textContent = e.oficial ? '✓' : '–';
      of.title = e.oficial ? 'Oficial' : `Aún no oficial: ${e.partidas} de ${S.datos.reglas.minimoOficial} evaluadas`;
    } else {
      n.querySelector('.c-v').textContent = e.victorias;
      n.querySelector('.c-pod').textContent = e.victorias + e.segundos + e.terceros;
    }
    const pts = n.querySelector('.c-pts');
    pts.textContent = fmt(e.puntos, L.dec, L.fijo);
    pts.dataset.valor = e.puntos;
    const lider = e.puesto === 1 && e.puntos > 0;
    n.classList.toggle('lider', lider);
    const cj = n.querySelector('.c-jugador');
    const corona = cj.querySelector('.corona');
    if (lider && !corona) cj.insertAdjacentHTML('beforeend', CORONA);
    if (!lider && corona) corona.remove();
    n.setAttribute('aria-label', `${e.puesto}.º ${e.nombre}, ${fmt(e.puntos, L.dec)} ${L.id === 'rendimiento' ? 'de rendimiento' : 'puntos'}`);
  }

  function pintarTabla(lista, mov, L = LIGAS.resultados) {
    mov = mov || S[L.mov];
    const filas = L.cont;
    const existentes = new Map([...filas.children].filter((n) => n.dataset.jugador).map((n) => [n.dataset.jugador, n]));
    filas.querySelector('.vacio')?.remove();
    lista.forEach((e, i) => {
      const n = existentes.get(e.nombre) || crearFila(e.nombre);
      existentes.delete(e.nombre);
      rellenar(n, e, mov.get(e.nombre), L);
      if (filas.children[i] !== n) filas.insertBefore(n, filas.children[i] || null);
    });
    existentes.forEach((n) => n.remove());
    if (!lista.length) filas.innerHTML = `<p class="vacio">${L.id === 'rendimiento' ? 'Todavía no hay partidas evaluadas.' : 'Todavía no hay partidas cerradas.'}</p>`;
  }

  /* Resultado de la partida con el valor que cobra cada jugador en la liga L. */
  function resultadoLiga(p, L) {
    const v = L.valores(p);
    return P.resultado(p, S.datos.reglas).map((r) => ({ ...r, valor: v.get(r.nombre) ?? 0 }));
  }

  function htmlLineas(p, L = LIGAS.resultados) {
    const res = resultadoLiga(p, L);
    const bang = P.esBang(p);
    const cab = bang && CAMPOS.bando ? `<span class="bando">Ganan · ${esc(p.bando)}</span>` : '';
    const lineas = res.map((r) => {
      const puesto = bang || r.puesto == null ? (r.gana ? '✓' : '–') : (CAMPOS.puesto ? r.puesto + '.º' : '');
      const nombre = bang && !CAMPOS.ganadores ? '' : esc(r.nombre);
      return `<li class="linea${r.gana ? ' gana' : ''}" data-jugador="${esc(r.nombre)}" style="--color:${color(r.nombre)}">
        <span class="l-puesto">${puesto}</span>
        <span class="l-nombre"><span class="ficha">${esc(iniciales(r.nombre))}</span>${nombre}</span>
        <span class="l-marcador" data-valor="${r.marcador ?? ''}">${!bang && CAMPOS.marcador ? fmt(r.marcador) : ''}</span>
        <span class="l-puntos${r.valor > 0 ? ' cobra' : ''}" data-puntos="${r.valor}">${L.permitido() ? (r.valor > 0 ? '+' + fmt(r.valor, L.dec, L.fijo) : '0') : ''}</span>
      </li>`;
    }).join('');
    return `${cab}<ol class="lineas">${lineas}</ol>`;
  }

  function ganadoresTexto(p) {
    const res = P.resultado(p, S.datos.reglas).filter((r) => r.gana);
    if (P.esBang(p)) return [CAMPOS.bando ? p.bando : '', CAMPOS.ganadores ? res.map((r) => r.nombre).join(', ') : ''].filter(Boolean).join(' · ');
    return res.map((r) => r.nombre).join(' / ') + (CAMPOS.marcador && res[0] ? ` · ${fmt(res[0].marcador)}` : '');
  }

  function ultimaPartida(vis) {
    const orden = porLlegada(vis);
    return orden[orden.length - 1];
  }

  function pintarUltima(vis, L = LIGAS.resultados) {
    const p = ultimaPartida(vis.filter(L.incluye));
    const meta = L.id === 'rendimiento' && p ? ` · bolsa ${fmt([...L.valores(p).values()].reduce((a, v) => a + v, 0))}` : '';
    $(L.ultima).innerHTML = p
      ? `<div class="ultima-juego">${esc(p.juego)}</div><div class="ultima-meta">${fecha(p.fecha)}${meta}</div>${htmlLineas(p, L)}`
      : `<p class="vacio">${L.id === 'rendimiento' ? 'Sin partidas evaluadas.' : 'Sin partidas.'}</p>`;
  }

  function pintarReglasRend() {
    const r = S.datos.reglas;
    const peso = Math.round((r.pesoPosicion ?? .5) * 100);
    const sin = Object.entries(r.puntosPorPuesto || {}).filter(([j, t]) => j !== 'Bang!' && !(t || []).some((v) => v > 0)).map(([j]) => j);
    $('#reglas-rend').innerHTML = `<ul>
      <li>Cada partida con marcador reparte una <b>bolsa</b> igual a la suma de sus puntos por puesto.</li>
      <li><b>${peso} %</b> de la bolsa según el puesto (empates repartidos) y <b>${100 - peso} %</b> según la proporción del marcador.</li>
      <li>Tute: el superviviente se lleva la parte de puesto; el resto, según los puntos de derrota que le faltan.</li>
      <li>Bang! no entra en esta liga.</li>
      <li>Es oficial con <b>${r.minimoOficial ?? '—'}</b> partidas evaluadas.</li>
      ${sin.length ? `<li class="aviso-regla">Sin puntos configurados, no se evalúan: ${esc(sin.join(', '))}.</li>` : ''}
    </ul>`;
  }

  function pintarJornada(vis) {
    const ultimaFecha = vis.map((p) => p.fecha).sort().pop();
    $('#t-jornada').lastChild.textContent = ultimaFecha ? `Jornada · ${fecha(ultimaFecha)}` : 'Jornada';
    $('#jornada').innerHTML = porLlegada(vis.filter((p) => p.fecha === ultimaFecha)).reverse()
      .map((p) => `<li><span class="j-juego">${esc(p.juego)}</span><span class="j-gana">${esc(ganadoresTexto(p))}</span></li>`).join('');
  }

  function pintarResultados(vis) {
    const orden = porLlegada(vis).reverse();
    let html = '', grupo = null;
    for (const p of orden) {
      if (p.fecha !== grupo) { grupo = p.fecha; html += `<h3 class="fecha-grupo">${fecha(grupo)}</h3>`; }
      html += `<article class="panel tarjeta-resultado"><h3>${esc(p.juego)}</h3><div class="ultima-meta">${fecha(p.fecha)}</div>${htmlLineas(p)}</article>`;
    }
    $('#resultados').innerHTML = html || '<p class="vacio">Todavía no hay partidas cerradas.</p>';
  }

  function pintarTicker(vis, cl) {
    const ultimaFecha = vis.map((p) => p.fecha).sort().pop();
    const items = porLlegada(vis.filter((p) => p.fecha === ultimaFecha)).reverse().map((p) => `<span><b>${esc(p.juego)}</b> · ${P.esBang(p) ? 'ganan ' : 'gana '}${esc(ganadoresTexto(p))}</span>`);
    if (cl[0]) items.unshift(`<span><b>Líder</b> · ${esc(cl.filter((e) => e.puesto === 1).map((e) => e.nombre).join(' / '))} · ${fmt(cl[0].puntos)} pts</span>`);
    const pista = $('#ticker');
    pista.innerHTML = items.join('');
    pista.style.setProperty('--ticker-dur', Math.max(20, items.length * 7) + 's');
  }

  function pintarTodo(forzar) {
    if (!S.datos) return;
    const vis = mostradas();
    const firma = JSON.stringify([vis, CAMPOS, S.ultimaId]);
    if (!forzar && firma === S.firmaPintada) return;
    S.firmaPintada = firma;
    const cl = clasif(vis);
    pintarTabla(cl, S.mov, LIGAS.resultados);
    pintarUltima(vis, LIGAS.resultados);
    pintarJornada(vis);
    pintarResultados(vis);
    pintarTicker(vis, cl);
    $('#pestana-rend').hidden = !CAMPOS.rendimiento;
    if (CAMPOS.rendimiento) {
      pintarTabla(LIGAS.rendimiento.clasif(vis), S.movRend, LIGAS.rendimiento);
      pintarUltima(vis, LIGAS.rendimiento);
      pintarReglasRend();
    }
    pintarSubtitulo();
  }

  function pintarSubtitulo() {
    if (!S.datos) return;
    const vis = mostradas();
    $('#subtitulo').textContent = vistaActual() === 'rendimiento'
      ? `Liga de rendimiento · ${vis.filter(LIGAS.rendimiento.incluye).length} partidas evaluadas`
      : `Clasificación general · ${vis.length} partidas`;
  }

  /* ---------- Chispas (canvas) ---------- */
  const chispas = { ctx: lienzo.getContext('2d'), lista: [], activo: false };
  function ajustarLienzo() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = proy() ? 1920 : innerWidth, h = proy() ? 1080 : innerHeight;
    lienzo.width = w * dpr; lienzo.height = h * dpr;
    lienzo.style.width = w + 'px'; lienzo.style.height = h + 'px';
    chispas.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function estallido(x, y, colores, n = 50, fuerza = 1) {
    if (reducido()) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (2 + Math.random() * 6) * fuerza;
      chispas.lista.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * fuerza, vida: 1, dec: .012 + Math.random() * .02, t: 1 + Math.random() * 2.2, c: colores[i % colores.length] });
    }
    if (!chispas.activo) { chispas.activo = true; requestAnimationFrame(pasoChispas); }
  }
  function pasoChispas() {
    const { ctx, lista } = chispas;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.globalCompositeOperation = 'lighter';
    for (const c of lista) {
      const px = c.x, py = c.y;
      c.vx *= .975; c.vy = c.vy * .975 + .14; c.x += c.vx; c.y += c.vy; c.vida -= c.dec;
      ctx.strokeStyle = c.c; ctx.globalAlpha = Math.max(0, c.vida); ctx.lineWidth = c.t;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
    chispas.lista = lista.filter((c) => c.vida > 0);
    ctx.globalAlpha = 1;
    if (chispas.lista.length) requestAnimationFrame(pasoChispas);
    else { chispas.activo = false; ctx.clearRect(0, 0, lienzo.width, lienzo.height); }
  }

  /* ---------- Cámara con paralaje (patrón de la escena 72 de FOR) ---------- */
  let camActual = { s: 1, x: 0, y: 0 };
  function camaraA(dest, dur, origen) {
    if (reducido()) return Promise.resolve();
    if (origen) camara.style.transformOrigin = origen;
    const de = camActual; camActual = { s: 1, x: 0, y: 0, ...dest };
    const t = (c, f) => `translate(${c.x * f}px, ${c.y * f}px) scale(${1 + (c.s - 1) * f})`;
    fondo.animate([{ transform: t(de, .4) }, { transform: t(camActual, .4) }], { duration: dur, fill: 'forwards', easing: 'cubic-bezier(.65,0,.25,1)' });
    return camara.animate([{ transform: t(de, 1) }, { transform: t(camActual, 1) }], { duration: dur, fill: 'forwards', easing: 'cubic-bezier(.65,0,.25,1)' }).finished.catch(() => {});
  }

  function contar(el, de, a, dur, dec = 2) {
    if (!el) return Promise.resolve();
    if (reducido() || dur <= 0) { el.textContent = fmt(a, dec); return Promise.resolve(); }
    return new Promise((ok) => {
      const t0 = performance.now();
      const paso = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = fmt(k < 1 ? Math.round((de + (a - de) * e) * (dec ? 10 : 1)) / (dec ? 10 : 1) : a, dec);
        k < 1 ? requestAnimationFrame(paso) : ok();
      };
      requestAnimationFrame(paso);
    });
  }

  function barrido(dentro, dur = 900) {
    const b = document.createElement('div');
    b.className = 'barrido';
    dentro.appendChild(b);
    return animar(b, [{ left: '-40%' }, { left: '110%' }], { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)' }).then(() => b.remove());
  }

  function tercio(etiqueta, texto) {
    let t = escena.querySelector('.tercio');
    if (!t) { t = document.createElement('div'); t.className = 'tercio'; t.innerHTML = '<b></b><span></span>'; escena.appendChild(t); animar(t, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 600 }); }
    t.querySelector('b').textContent = etiqueta;
    const s = t.querySelector('span');
    s.textContent = texto;
    animar(s, [{ opacity: 0, transform: 'translateY(.6em)' }, { opacity: 1, transform: 'none' }], { duration: 400 });
    return t;
  }

  function movimientos(antes, despues) {
    const pa = new Map(antes.map((e) => [e.nombre, e.puesto]));
    return new Map(despues.map((e) => [e.nombre, pa.has(e.nombre) ? pa.get(e.nombre) - e.puesto : 'nuevo']));
  }

  function resumenMovimientos(mov) {
    const t = [...mov].filter(([, d]) => d !== 0).sort((a, b) => (b[1] === 'nuevo' ? 99 : Math.abs(b[1])) - (a[1] === 'nuevo' ? 99 : Math.abs(a[1])))
      .map(([n, d]) => d === 'nuevo' ? `${n} entra` : `${n} ${d > 0 ? '▲' : '▼'}${Math.abs(d)}`);
    return t.length ? t.join('  ·  ') : 'Sin cambios de posición';
  }

  /* Añade con 0 puntos a quien juega por primera vez, para que tenga fila antes de cobrar. */
  function conNuevos(antes, res) {
    const lista = antes.map((e) => ({ ...e }));
    for (const r of res) if (!lista.some((e) => e.nombre === r.nombre)) lista.push({ nombre: r.nombre, partidas: 0, victorias: 0, segundos: 0, terceros: 0, puntos: 0, media: 0, oficial: false, puesto: lista.length + 1 });
    return lista;
  }

  function limpiarEscena() {
    escena.innerHTML = '';
    document.body.classList.remove('en-escena');
    document.querySelectorAll(".ultima").forEach((u) => { u.style.visibility = ""; });
    for (const L of Object.values(LIGAS)) for (const n of L.cont.children) { n.getAnimations().forEach((a) => a.cancel()); n.classList.remove("implicado", "sube", "baja"); n.style.zIndex = ""; }
    camara.getAnimations().forEach((a) => a.cancel()); fondo.getAnimations().forEach((a) => a.cancel());
    camActual = { s: 1, x: 0, y: 0 }; camara.style.transformOrigin = '';
  }

  /* ---------- Escena de llegada ---------- */
  async function reproducir(p, antes, despues, L = LIGAS.resultados) {
    S.historial.push({ id: p.id, inicio: new Date().toISOString() });
    mostrarVista(L.vista);
    const res = resultadoLiga(p, L);
    const mov = movimientos(antes, despues);
    S[L.mov] = mov; guardar(L.mov, [...mov]);
    if (!proy()) { L.cont.closest('.panel-tabla').scrollIntoView({ block: 'start', behavior: reducido() ? 'auto' : 'smooth' }); await esperar(reducido() ? 0 : 450); }
    pintarTabla(conNuevos(antes, res), new Map(), L);
    if (reducido()) return escenaReducida(p, res, despues, mov, L);
    return escenaCompleta(p, res, antes, despues, mov, L);
  }

  function crearTarjeta(p, L = LIGAS.resultados) {
    const t = document.createElement('div');
    t.className = 'esc-tarjeta';
    const res = resultadoLiga(p, L);
    const ganan = res.filter((r) => r.gana).map((r) => r.nombre);
    const sello = P.esBang(p) ? (CAMPOS.bando ? `Ganan ${p.bando}` : 'Ganan') : (ganan.length > 1 ? 'Empate en cabeza' : `Gana ${ganan[0]}`);
    t.innerHTML = `<div class="t-kicker">PARTIDA CERRADA${L.id === 'rendimiento' ? ' · RENDIMIENTO' : ''}</div><div class="t-juego">${esc(p.juego)}</div><div class="t-meta">${fecha(p.fecha)} · ${res.length} jugadores</div>${htmlLineas(p, L)}<div class="sello">${esc(sello)}</div>`;
    return t;
  }

  async function escenaCompleta(p, res, antes, despues, mov, L) {
    const filas = L.cont, vistaEl = L.cont.closest('.vista'), ultimaEl = $(L.ultima);
    document.body.classList.add('en-escena');
    const implicados = new Set(res.map((r) => r.nombre));
    for (const n of filas.children) n.classList.toggle('implicado', implicados.has(n.dataset.jugador));
    ajustarLienzo();

    /* 1 · Alerta: velo, línea de luz y rótulo con barrido de máscara (dirección A de FOR). */
    escena.innerHTML = `<div class="esc-velo"></div><div class="esc-linea"></div>
      <div class="esc-rotulo"><span>PARTIDA CERRADA</span><b>${esc(p.juego)}</b></div>`;
    const velo = $('.esc-velo', escena), linea = $('.esc-linea', escena), rotulo = $('.esc-rotulo', escena);
    camaraA({ s: .94 }, 1100);
    animar(velo, [{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    barrido(escena, 1100);
    await animar(rotulo, [
      { clipPath: 'inset(0 100% 0 0)', transform: 'translate(-50%,-50%) scale(1.1)' },
      { clipPath: 'inset(0 0% 0 0)', transform: 'translate(-50%,-50%) scale(1)' }], { duration: 700 });
    await esperar(800);

    /* 2 · El marcador abre espacio: las filas se separan y la partida nace de una rendija de luz. */
    animar(rotulo, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%,-90%)' }], { duration: 350 });
    const lista = [...filas.children];
    const mitad = lista.length / 2;
    lista.forEach((n, i) => animar(n, [{ transform: 'none' }, { transform: `translateY(${i < mitad ? -1.6 : 1.6}em)` }], { duration: 650, easing: 'cubic-bezier(.65,0,.25,1)' }));
    await animar(linea, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420 });
    const tarjeta = crearTarjeta(p, L);
    const lineasT = [...tarjeta.querySelectorAll('.linea')];
    lineasT.forEach((l) => { l.style.opacity = 0; const m = l.querySelector('.l-marcador'); if (m.dataset.valor !== '' && CAMPOS.marcador) m.textContent = '0'; l.querySelector('.l-puntos').style.opacity = 0; });
    const bandoEl = tarjeta.querySelector('.bando'); if (bandoEl) bandoEl.style.opacity = 0;
    escena.appendChild(tarjeta);
    animar(linea, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 200 });
    await animar(tarjeta, [{ clipPath: 'inset(50% 0 50% 0 round 1em)' }, { clipPath: 'inset(0% 0 0% 0 round 1em)' }], { duration: 650 });

    /* 3 · Revelado: de la última posición a la primera; el ganador recibe luz y chispas. */
    for (let i = lineasT.length - 1; i >= 0; i--) {
      const l = lineasT[i], r = res[i];
      if (i === 0 && lineasT.length > 1) await esperar(450); // suspense antes del primero
      animar(l, [{ opacity: 0, transform: 'translateX(1.6em)' }, { opacity: 1, transform: 'none' }], { duration: 420 }).then(() => { l.style.opacity = 1; });
      if (r.marcador != null && CAMPOS.marcador) contar(l.querySelector('.l-marcador'), 0, r.marcador, 700, 0);
      await esperar(r.gana ? 600 : 380);
    }
    if (bandoEl) await animar(bandoEl, [{ opacity: 0, transform: 'scale(1.4)' }, { opacity: 1, transform: 'none' }], { duration: 450 });
    const sello = tarjeta.querySelector('.sello');
    animar(sello, [{ opacity: 0, transform: 'rotate(-6deg) scale(1.8)' }, { opacity: 1, transform: 'rotate(-6deg) scale(1)' }], { duration: 380, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    for (const [i, l] of lineasT.entries()) {
      if (!res[i].gana) continue;
      barrido(l, 800);
      const b = centro(caja(l));
      estallido(b.x, b.y, ['#FFC83D', '#FFE9A8', '#FF9F1C', color(res[i].nombre)], 60, 1.1);
    }
    lineasT.forEach((l) => animar(l.querySelector('.l-puntos'), [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 350, delay: 250 }));
    await esperar(900);
    /* 3b · Foto de victoria de quien gana. */
    await CEL.victoria(p, res);
    await esperar(300);

    /* 4 · Los puntos viajan a su fila (elemento compartido: cada ficha conserva color e identidad). */
    lista.forEach((n) => animar(n, [{ transform: getComputedStyle(n).transform }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.65,0,.25,1)' }));
    camaraA({ s: 1 }, 700);
    animar(velo, [{ opacity: 1 }, { opacity: .45 }], { duration: 600 });
    ultimaEl.style.visibility = 'hidden';
    const lat = vistaEl.querySelector('.lateral');
    const anchoLateral = lat.getBoundingClientRect().width;
    const bt = caja(tarjeta);
    let destinoTarjeta;
    if (anchoLateral > 0 && getComputedStyle(vistaEl).gridTemplateColumns.split(' ').length > 1) {
      const bl = caja(lat); const k = Math.min(1, (bl.w - 10) / bt.w);
      destinoTarjeta = `translate(calc(-50% + ${centro(bl).x - centro(bt).x}px), calc(-50% + ${bl.y + (bt.h * k) / 2 - centro(bt).y}px)) scale(${k})`;
    } else {
      const k = .82; const vh = proy() ? 1080 : innerHeight;
      destinoTarjeta = `translate(-50%, calc(-50% + ${vh - (bt.h * k) / 2 - 16 - centro(bt).y}px)) scale(${k})`;
    }
    await animar(tarjeta, [{ transform: 'translate(-50%,-50%)' }, { transform: destinoTarjeta }], { duration: 750, easing: 'cubic-bezier(.65,0,.25,1)' });
    lista.forEach((n) => { n.getAnimations().forEach((a) => a.cancel()); });

    const totales = new Map(antes.map((e) => [e.nombre, e.puntos]));
    const vuelos = res.map((r, i) => {
      if (!(r.valor > 0) || !L.permitido()) return null;
      const fila = filas.querySelector(`[data-jugador="${CSS.escape(r.nombre)}"]`);
      if (!fila) return null;
      const o = caja(lineasT[i].querySelector('.l-puntos')), d = caja(fila.querySelector('.c-pts'));
      const f = document.createElement('div');
      f.className = 'ficha-vuelo'; f.textContent = '+' + fmt(r.valor, L.dec, L.fijo); f.style.setProperty('--color', color(r.nombre));
      f.style.left = o.x + 'px'; f.style.top = o.y + 'px';
      escena.appendChild(f);
      const dx = d.x + d.w - o.x - f.offsetWidth, dy = d.y + d.h / 2 - o.y - f.offsetHeight / 2;
      const alto = -Math.max(60, Math.abs(dx) * .25);
      return esperar(i * 160).then(() => animar(f, [
        { transform: 'translate(0,0) scale(1)' },
        { transform: `translate(${dx * .5}px, ${dy * .5 + alto}px) scale(1.25)`, offset: .45 },
        { transform: `translate(${dx}px, ${dy}px) scale(.7)`, opacity: 1 }], { duration: 850, easing: 'cubic-bezier(.45,0,.25,1)' })
      ).then(() => {
        f.remove();
        fila.classList.remove('destello'); void fila.offsetWidth; fila.classList.add('destello');
        const de = totales.get(r.nombre) || 0;
        contar(fila.querySelector('.c-pts'), de, de + r.valor, 600);
        const c = centro(d); estallido(c.x, c.y, [color(r.nombre), '#FFFFFF'], 18, .55);
      });
    });
    await Promise.all(vuelos);
    await esperar(800);

    /* 5 · Recomposición: la tarjeta se guarda en «Última partida» y cada fila viaja en arco a su puesto. */
    const bu = caja(ultimaEl);
    const bt2 = caja(tarjeta);
    animar(tarjeta, [{ opacity: 1 }, { opacity: 0, transform: `translate(calc(-50% + ${centro(bu).x - centro(bt2).x}px), calc(-50% + ${centro(bu).y - centro(bt2).y}px)) scale(.5)` }], { duration: 650, composite: 'replace' });
    animar(velo, [{ opacity: .45 }, { opacity: 0 }], { duration: 700 });
    const primero = new Map([...filas.children].map((n) => [n.dataset.jugador, caja(n).y]));
    pintarTabla(despues, mov, L);
    pintarUltima([...mostradas(), p], L);
    ultimaEl.style.visibility = '';
    let duracionMax = 0;
    const flips = [...filas.children].map((n) => {
      const y0 = primero.get(n.dataset.jugador); if (y0 == null) return null;
      const dy = y0 - caja(n).y; if (Math.abs(dy) < 1) return null;
      const m = mov.get(n.dataset.jugador), sube = m === 'nuevo' || m > 0;
      n.classList.add(sube ? 'sube' : 'baja');
      n.style.zIndex = sube ? 3 : 1; n.style.position = 'relative';
      const dur = 1000 + Math.min(900, Math.abs(dy) * 1.2); duracionMax = Math.max(duracionMax, dur);
      return animar(n, [
        { transform: `translate(0, ${dy}px) scale(1)` },
        { transform: `translate(${sube ? -1.4 : .9}em, ${dy * .45}px) scale(${sube ? 1.05 : .97})`, offset: .5 },
        { transform: 'none' }], { duration: dur, easing: 'cubic-bezier(.65,0,.25,1)' });
    });
    await Promise.all(flips);
    for (const n of filas.children) { n.getAnimations().forEach((a) => a.cancel()); n.style.zIndex = ''; }

    /* 6 · Liderato: la corona viaja si cambia el líder; la cámara se acerca a la cabeza. */
    const lideresAntes = antes.filter((e) => e.puesto === 1 && e.puntos > 0).map((e) => e.nombre);
    const lideres = despues.filter((e) => e.puesto === 1).map((e) => e.nombre);
    const cambia = lideres.some((n) => !lideresAntes.includes(n)) || lideresAntes.some((n) => !lideres.includes(n));
    const cabeza = filas.children[0];
    const bc = caja(cabeza), bcam = caja(camara);
    await camaraA({ s: 1.06 }, 800, `${centro(bc).x - bcam.x}px ${centro(bc).y - bcam.y}px`);
    if (cambia && lideresAntes.length) {
      const viejo = filas.querySelector(`[data-jugador="${CSS.escape(lideresAntes[0])}"] .ficha`);
      const nuevas = lideres.map((n) => filas.querySelector(`[data-jugador="${CSS.escape(n)}"] .corona`)).filter(Boolean);
      nuevas.forEach((c) => { c.style.opacity = 0; });
      if (viejo && nuevas[0]) {
        const o = caja(viejo), d = caja(nuevas[0]);
        const cv = document.createElement('div'); cv.className = 'corona-vuelo'; cv.innerHTML = CORONA;
        cv.style.left = o.x + 'px'; cv.style.top = (o.y - 20) + 'px';
        escena.appendChild(cv);
        await animar(cv, [{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${(d.x - o.x) / 2}px, ${(d.y - o.y) / 2 - 90}px) rotate(-200deg) scale(1.5)`, offset: .5 },
          { transform: `translate(${d.x - o.x - 8}px, ${d.y - o.y + 12}px) rotate(-360deg) scale(.6)` }], { duration: 1100, easing: 'cubic-bezier(.45,0,.25,1)' });
        cv.remove();
      }
      nuevas.forEach((c) => { c.style.opacity = ''; });
      const c = centro(caja(cabeza));
      estallido(c.x, c.y, ['#FFC83D', '#FFE9A8', '#FF9F1C', '#FFFFFF'], 110, 1.4);
      barrido(cabeza, 1000);
      tercio('Nuevo líder', `${lideres.join(' / ')} · ${fmt(despues[0].puntos, L.dec, L.fijo)} ${L.unidad}`);
    } else {
      barrido(cabeza, 1000);
      tercio(lideres.length > 1 ? 'Liderato compartido' : 'Sigue líder', `${lideres.join(' / ')} · ${fmt(despues[0].puntos, L.dec, L.fijo)} ${L.unidad}`);
    }
    await esperar(2600);
    tercio('Movimientos', resumenMovimientos(mov));
    camaraA({ s: 1 }, 900);
    await esperar(3200);
    const t = escena.querySelector('.tercio');
    await animar(t, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: 450 });
    t.remove();
    /* 7 · Remate: foto triste de quien queda último. */
    await CEL.ultimo(p);
    limpiarEscena();
  }

  async function escenaReducida(p, res, despues, mov, L) {
    document.body.classList.add('en-escena');
    escena.innerHTML = '<div class="esc-velo" style="opacity:1"></div>';
    const tarjeta = crearTarjeta(p, L);
    tarjeta.querySelector('.sello').style.opacity = 1;
    escena.appendChild(tarjeta);
    await esperar(4000);
    await CEL.victoria(p, res);
    escena.innerHTML = '';
    pintarTabla(despues, mov, L);
    pintarUltima([...mostradas(), p], L);
    const lideres = despues.filter((e) => e.puesto === 1).map((e) => e.nombre);
    tercio('Clasificación', `Líder: ${lideres.join(' / ')} · ${resumenMovimientos(mov)}`);
    await esperar(4500);
    escena.innerHTML = '';
    await CEL.ultimo(p);
    limpiarEscena();
  }

  /* ---------- Vistas, proyección, movimiento ---------- */
  function mostrarVista(v) {
    if (v === 'rendimiento' && !CAMPOS.rendimiento) v = 'marcador';
    $('#vista-marcador').hidden = v !== 'marcador';
    $('#vista-rendimiento').hidden = v !== 'rendimiento';
    $('#vista-resultados').hidden = v !== 'resultados';
    document.querySelectorAll('.pestanas button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vista === v)));
    pintarSubtitulo();
  }
  document.querySelectorAll('.pestanas button').forEach((b) => b.addEventListener('click', () => mostrarVista(b.dataset.vista)));

  function ajustarEscala() {
    document.body.style.setProperty('--k', Math.min(innerWidth / 1920, innerHeight / 1080));
    if (proy() || document.body.classList.contains('en-escena')) ajustarLienzo();
  }
  function proyeccion(activar) {
    document.body.classList.toggle('proyeccion', activar);
    ajustarEscala();
    if (activar && !q.has('proyeccion') && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!activar && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !q.has('proyeccion')) proyeccion(false); });
  addEventListener('resize', ajustarEscala);
  $('#btn-proyeccion').addEventListener('click', () => proyeccion(!proy()));

  function movimiento(red) {
    document.body.classList.toggle('reducido', red);
    $('#btn-movimiento').setAttribute('aria-pressed', String(red));
    $('#btn-movimiento').textContent = red ? 'Movimiento reducido' : 'Movimiento';
    guardar('reducido', red);
  }
  $('#btn-movimiento').addEventListener('click', () => movimiento(!reducido()));
  const prefRed = cargar('reducido');
  movimiento(q.has('reducido') || (prefRed ?? matchMedia('(prefers-reduced-motion: reduce)').matches));

  async function repetirUltima() {
    if (S.ocupado || !S.datos) return;
    const L = ligaDeVista();
    const vis = mostradas(); const p = ultimaPartida(vis.filter(L.incluye)); if (!p) return;
    S.ocupado = true;
    const resto = vis.filter((x) => x.id !== p.id);
    try { await reproducir(p, L.clasif(resto), L.clasif([...resto, p]), L); } catch (e) { console.error(e); limpiarEscena(); }
    S.ocupado = false; pintarTodo(true);
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'f') proyeccion(!proy());
    else if (k === 'm') movimiento(!reducido());
    else if (k === 'r') mostrarVista($('#vista-resultados').hidden ? 'resultados' : 'marcador');
    else if (k === 'l') mostrarVista($('#vista-rendimiento').hidden ? 'rendimiento' : 'marcador');
    else if (k === 'u') repetirUltima();
    else if (k === 'escape' && proy() && q.has('proyeccion')) proyeccion(false);
  });

  CEL = window.Celebraciones({
    S, P, $, esc, fmt, fecha, reducido, proy, animar, esperar, estallido, ajustarLienzo, color, iniciales, mostradas, clasif, caja, contar, porLlegada,
    CAMPOS, app, escena, reanudar: () => siguiente()
  });

  /* Herramienta de prueba: window.marcadorPrueba expone el estado para verificaciones. */
  window.marcadorPrueba = { estado: S, clasif: () => clasif(mostradas()), clasifRend: () => LIGAS.rendimiento.clasif(mostradas()), mostrarVista, repetirUltima, cierre: CEL };

  /* ---------- Arranque ---------- */
  if (q.has('proyeccion')) proyeccion(true);
  ajustarEscala();
  const ultimo = cargar('ultimo');
  if (ultimo && valido(ultimo.datos)) { S.datos = ultimo.datos; S.ultimaLectura = new Date(ultimo.t); pintarTodo(); }
  leer();
})();
