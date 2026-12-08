/* Celebraciones · Los Juegos de la Senna
   1. Por partida: foto de victoria de quien gana y remate con la foto triste de quien queda último.
   2. Cierre de jornada (casilla «Cerrar jornada» de la pestaña Control del marcador):
      participantes → resultados → MVP de la jornada → MVP de rendimiento → el cuadro de la noche → tablas.
   Sin librerías: Web Animations API, perspectiva CSS y el lienzo de chispas del marcador.
   La revelación del MVP sigue la escena 72 de FOR (cámara y capas en paralaje, halo que viaja)
   y la dirección A (barridos de máscara); el retrato que sale del grupo es un elemento compartido (FLIP). */
(function (global) {
  'use strict';

  global.Celebraciones = function (X) {
    const { S, P, $, esc, fmt, fecha, reducido, proy, animar, esperar, estallido, ajustarLienzo, color, iniciales, mostradas, clasif, caja, contar, CAMPOS, app } = X;
    const q = new URLSearchParams(location.search);
    const MEDIOS = (global.MARCADOR_MEDIOS && global.MARCADOR_MEDIOS.jugadores) || {};
    const ORO = ['#FFC83D', '#FFE9A8', '#FF9F1C', '#FFFFFF'];
    const MORADO = ['#B57CFF', '#E3CCFF', '#7C4DFF', '#FFFFFF'];
    const ABORTO = Symbol('aborto');

    /* ---------- Recursos por jugador ---------- */
    const invitado = (n) => /^Invitado\b/.test(n);
    const medio = (n) => {
      const m = MEDIOS[n] || {};
      /* Ensayo de fallos: ?sinvideo (vídeo con error) · ?sinfotos (ningún recurso, solo iniciales). */
      if (q.has('sinfotos')) return {};
      if (q.has('sinvideo') && m.mvpVideo) return { ...m, mvpVideo: 'medios/mvp/no-existe.mp4' };
      return m;
    };
    const etiqueta = (n) => (invitado(n) ? 'Invitado' : medio(n).etiqueta || n);
    const ini = (n) => iniciales(etiqueta(n)).toUpperCase();

    function retratoHTML(n, clase = '') {
      const a = medio(n).avatar;
      return `<div class="retrato ${clase}" style="--color:${color(n)}" data-jugador="${esc(n)}"><span class="ini">${esc(ini(n))}</span>${a ? `<img src="${esc(a)}" alt="" onerror="this.remove()">` : ''}</div>`;
    }

    function cargarImg(src, ms = 5000) {
      return new Promise((ok) => {
        if (!src) return ok(null);
        const img = new Image();
        let hecho = false;
        const fin = (v) => { if (!hecho) { hecho = true; clearTimeout(t); ok(v); } };
        const t = setTimeout(() => fin(null), ms);
        img.onload = () => fin(img);
        img.onerror = () => fin(null);
        img.src = src;
      });
    }

    /* El vídeo se crea solo cuando hace falta (al empezar la escena del MVP) y se descarta al terminar. */
    function cargarVideo(src, ms = 8000) {
      return new Promise((ok) => {
        if (!src) return ok(null);
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        let hecho = false;
        const fin = (x) => {
          if (hecho) return;
          hecho = true; clearTimeout(t);
          if (!x) { v.removeAttribute('src'); v.load(); }
          ok(x);
        };
        const t = setTimeout(() => fin(null), ms);
        v.addEventListener('canplay', () => fin(v), { once: true });
        v.addEventListener('error', () => fin(null), { once: true });
        v.src = src;
        v.load();
      });
    }

    /* Vídeo del jugador → foto de MVP → avatar → iniciales. Devuelve { tipo, el }. */
    async function recursoMVP(n) {
      const m = medio(n);
      const v = await cargarVideo(m.mvpVideo);
      if (v) return { tipo: 'video', el: v };
      for (const [tipo, src] of [['foto', m.mvpFoto], ['avatar', m.avatar]]) {
        const img = await cargarImg(src);
        if (img) return { tipo, el: img };
      }
      return { tipo: 'iniciales', el: null };
    }

    /* ---------- 1 · Celebración por partida ---------- */
    function capaEscena(clase) {
      const c = document.createElement('div');
      c.className = 'cel ' + clase;
      X.escena.appendChild(c);
      return c;
    }

    async function salirCapa(c) {
      await animar(c, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.97)' }], { duration: 380 });
      c.remove();
    }

    const DURACION_FOTOS_MS = 9000;

    /* Foto de victoria de quien gana (o de quienes empatan en cabeza / ganan en equipo). */
    async function victoria(p, res) {
      const gan = res.filter((r) => r.gana).map((r) => r.nombre);
      if (!gan.length) return;
      await Promise.all(gan.map((n) => cargarImg(medio(n).victoria, 1500)));
      const kicker = P.esBang(p)
        ? (CAMPOS.bando ? `Ganan ${p.bando}` : 'Ganan')
        : p.participantesTute ? 'Ganan' : gan.length > 1 ? 'Empate en cabeza' : 'Victoria';
      const c = capaEscena('cel-victoria' + (gan.length > 1 ? ' varios' : ''));
      c.innerHTML = `<div class="cel-velo"></div><div class="cel-flash"></div>
        <div class="cel-kicker"><span>${esc(kicker)}</span><b>${esc(p.juego)}</b></div>
        <div class="cel-fotos" style="--n:${gan.length}">${gan.map((n) => {
          const v = medio(n).victoria;
          return `<figure class="cel-foto${v ? '' : ' sin-foto'}" style="--color:${color(n)}">
            ${v ? `<img src="${esc(v)}" alt="${esc(etiqueta(n))} gana" onerror="this.parentNode.classList.add('sin-foto');this.remove()">` : ''}
            ${retratoHTML(n, 'cel-alt')}<figcaption>${esc(etiqueta(n))}</figcaption></figure>`;
        }).join('')}</div>`;
      if (reducido()) { await esperar(DURACION_FOTOS_MS); c.remove(); return; }
      ajustarLienzo();
      animar(c.querySelector('.cel-velo'), [{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
      animar(c.querySelector('.cel-flash'), [{ opacity: 0 }, { opacity: .85, offset: .15 }, { opacity: 0 }], { duration: 700 });
      animar(c.querySelector('.cel-kicker'), [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 650, delay: 150 });
      const fotos = [...c.querySelectorAll('.cel-foto')];
      await Promise.all(fotos.map((f, i) => animar(f, [
        { clipPath: 'inset(48% 0 48% 0 round 1em)', transform: 'scale(1.14) rotate(-1.5deg)', filter: 'brightness(2.2)' },
        { clipPath: 'inset(0 0 0 0 round 1em)', transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 750, delay: 120 + i * 140 })));
      for (const f of fotos) {
        const b = caja(f);
        estallido(b.x + b.w / 2, b.y + b.h * .35, [...ORO, f.style.getPropertyValue('--color')], 70, 1.3);
      }
      fotos.forEach((f) => animar(f, [{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }], { duration: DURACION_FOTOS_MS, easing: 'linear' }));
      await esperar(DURACION_FOTOS_MS);
      await salirCapa(c);
    }

    /* Foto triste de quien queda último (juntos si empatan). */
    async function ultimo(p) {
      const lista = P.ultimos(p, S.datos.reglas);
      if (!lista.length) return;
      await Promise.all(lista.map((n) => cargarImg(medio(n).derrota || medio(n).avatar, 1200)));
      const c = capaEscena('cel-ultimo');
      c.innerHTML = `<div class="cel-velo frio"></div>
        <div class="cel-kicker frio"><span>${lista.length > 1 ? 'Últimos' : 'Último'}</span><b>${esc(p.juego)}</b></div>
        <div class="cel-tristes">${lista.map((n, i) => `<figure class="triste" style="--color:${color(n)};--giro:${i % 2 ? 3 : -3}deg">${fotoTriste(n)}<figcaption>${esc(etiqueta(n))}</figcaption></figure>`).join('')}</div>`;
      if (reducido()) { await esperar(DURACION_FOTOS_MS); c.remove(); return; }
      animar(c.querySelector('.cel-velo'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      animar(c.querySelector('.cel-kicker'), [{ opacity: 0, transform: 'translateY(-.6em)' }, { opacity: 1, transform: 'none' }], { duration: 350 });
      await Promise.all([...c.querySelectorAll('.triste')].map((f, i) => animar(f, [
        { transform: 'translateY(-120vh) rotate(var(--giro))' },
        { transform: 'translateY(4%) rotate(var(--giro))', offset: .7 },
        { transform: 'translateY(-1.5%) rotate(var(--giro))', offset: .85 },
        { transform: 'translateY(0) rotate(var(--giro))' }], { duration: 650, delay: i * 120, easing: 'cubic-bezier(.5,0,.6,1)' })));
      await esperar(DURACION_FOTOS_MS);
      await salirCapa(c);
    }

    function fotoTriste(n) {
      const m = medio(n);
      if (m.derrota) return `<img src="${esc(m.derrota)}" alt="${esc(etiqueta(n))}, último" onerror="this.remove()">${retratoHTML(n, 'gris')}`;
      return retratoHTML(n, 'gris solo');
    }

    /* ---------- 2 · Cierre de jornada ---------- */
    const capa = document.createElement('section');
    capa.className = 'cierre';
    capa.hidden = true;
    capa.setAttribute('aria-live', 'polite');
    capa.innerHTML = `<div class="c-fondo" aria-hidden="true"><i class="c-capa c1"></i><i class="c-capa c2"></i><i class="c-capa c3"></i></div>
      <div class="c-escenario"></div>
      <button type="button" class="boton c-saltar" title="Saltar a las tablas (T)">Saltar a las tablas</button>`;
    app.appendChild(capa);
    const escenario = capa.querySelector('.c-escenario');
    const btnSaltar = capa.querySelector('.c-saltar');
    btnSaltar.addEventListener('click', () => saltar());

    const E = { fase: '', token: 0, reloj: null, clave: '', primera: true, firma: '', historial: [] };
    const bloquea = () => E.fase === 'secuencia' || E.fase === 'final';
    const registrar = (paso) => E.historial.push({ paso, t: new Date().toISOString() });

    function actualizar() {
      const c = S.datos && S.datos.controlJornada;
      if (!c) return;
      const inicial = E.primera;
      E.primera = false;
      if (!c.cerrada) { if (E.fase) reabrir(); return; }
      const clave = JSON.stringify([c.desde, c.hasta]);
      if (!E.fase) {
        E.clave = clave;
        /* Al abrir o recargar con la jornada ya cerrada se va directo a las tablas. */
        if (inicial) { mostrarFinal(); return; }
        E.fase = 'pendiente';
        registrar('cierre detectado');
      }
      if (E.fase === 'final') { if (clave !== E.clave) E.clave = clave; pintarFinal(); return; }
      if (E.fase === 'pendiente' && !S.ocupado && !S.cola.length) {
        E.fase = 'espera';
        const ms = (Number.isFinite(c.segundos) ? c.segundos : 5) * 1000;
        registrar(`espera ${ms / 1000} s`);
        E.reloj = setTimeout(() => {
          if (E.fase !== 'espera') return;
          if (S.ocupado || S.cola.length) { E.fase = 'pendiente'; return; }
          secuencia();
        }, ms);
      }
    }

    function reabrir() {
      E.token++;
      clearTimeout(E.reloj);
      E.fase = ''; E.firma = '';
      pararVideos();
      capa.hidden = true;
      escenario.innerHTML = '';
      document.body.classList.remove('en-cierre');
      registrar('reabierta');
      X.reanudar();
    }

    function pararVideos() {
      capa.querySelectorAll('video').forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
    }

    function abrirCapa() {
      capa.hidden = false;
      document.body.classList.add('en-cierre');
      ajustarLienzo();
    }

    function saltar() {
      if (E.fase !== 'secuencia') return;
      E.token++;
      pararVideos();
      registrar('salto a las tablas');
      mostrarFinal(true);
    }

    async function secuencia() {
      const t = ++E.token;
      E.fase = 'secuencia';
      const vivo = () => t === E.token && E.fase === 'secuencia';
      const d = datosJornada();
      abrirCapa();
      btnSaltar.hidden = false;
      registrar('secuencia');
      const pasos = d.partidas.length ? [participantes, resultados, mvp, mvpRendimiento, cuadro] : [sinPartidas];
      try {
        for (const paso of pasos) {
          if (!vivo()) return;
          await paso(d, vivo);
        }
      } catch (e) {
        if (e !== ABORTO) console.error(e);
      }
      if (vivo()) mostrarFinal(true);
    }

    /* Espera interrumpible: si se salta a las tablas o se reabre la jornada, la escena se abandona. */
    const pausa = async (vivo, ms) => { await esperar(ms); if (!vivo()) throw ABORTO; };
    const tras = async (vivo, prom) => { await prom; if (!vivo()) throw ABORTO; };

    function datosJornada() {
      const c = S.datos.controlJornada || {};
      const reglas = S.datos.reglas;
      const todas = mostradas();
      const ultimaFecha = todas.reduce((u, p) => (p.fecha > u ? p.fecha : u), '');
      const desde = c.desde || c.hasta || ultimaFecha;
      const hasta = c.hasta || desde;
      const partidas = X.porLlegada(todas.filter((p) => p.fecha >= desde && p.fecha <= hasta));
      const orden = S.datos.jugadores || [];
      const pos = (n) => (orden.includes(n) ? orden.indexOf(n) : 999);
      const nombres = new Set();
      for (const p of partidas) for (const r of P.resultado(p, reglas)) if (!P.esInvitado(p, r.nombre)) nombres.add(r.nombre);
      const participantesJ = [...nombres].sort((a, b) => pos(a) - pos(b) || a.localeCompare(b));
      const puntos = clasif(partidas);
      const rend = CAMPOS.rendimiento ? P.clasificacionRendimiento(partidas, orden, reglas) : [];
      const mvpP = puntos.filter((e) => e.puesto === 1 && e.puntos > 0);
      const mvpR = rend.filter((e) => e.puesto === 1 && e.puntos > 0);
      /* El cuadro: último por puntos de liga entre quienes jugaron partidas que reparten puntos. */
      const puntuan = partidas.filter((p) => P.resultado(p, reglas).some((r) => r.puntos > 0));
      const clP = clasif(puntuan);
      let cuadroJ = [];
      if (clP.length >= 2) {
        const min = Math.min(...clP.map((e) => e.puntos));
        cuadroJ = clP.filter((e) => Math.abs(e.puntos - min) < 1e-9);
        if (cuadroJ.length === clP.length) cuadroJ = [];
      }
      const mismos = (a, b) => a.length > 0 && a.length === b.length && a.every((e) => b.some((o) => o.nombre === e.nombre));
      const periodo = desde === hasta ? fecha(desde) : `${fecha(desde)} – ${fecha(hasta)}`;
      return { desde, hasta, periodo, partidas, participantes: participantesJ, puntos, rend, mvpP, mvpR, doble: mismos(mvpP, mvpR), cuadro: cuadroJ, evaluables: partidas.filter((p) => P.evaluable(p, reglas)).length };
    }

    const cabecera = (d, titulo, extra = '') => `<header class="c-cab"><span class="c-kicker">Jornada cerrada · ${esc(d.periodo)}</span><h2 class="c-titulo">${titulo}</h2>${extra}</header>`;

    async function entrarCabecera(vivo) {
      const cab = escenario.querySelector('.c-cab');
      if (!cab || reducido()) return;
      animar(cab.querySelector('.c-kicker'), [{ opacity: 0, letterSpacing: '.8em' }, { opacity: 1, letterSpacing: '.32em' }], { duration: 700 });
      await tras(vivo, animar(cab.querySelector('.c-titulo'), [{ clipPath: 'inset(0 100% 0 0)', transform: 'translateX(-.3em)' }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }], { duration: 650 }));
    }

    async function sinPartidas(d, vivo) {
      registrar('sin partidas');
      escenario.innerHTML = `<div class="c-paso">${cabecera(d, 'Sin partidas')}<p class="c-nota">No hay partidas confirmadas en este periodo.</p></div>`;
      await pausa(vivo, 2500);
    }

    async function participantes(d, vivo) {
      registrar('participantes');
      escenario.innerHTML = `<div class="c-paso c-participantes">${cabecera(d, 'Participantes')}
        <div class="c-grupo" style="--n:${d.participantes.length}">${d.participantes.map((n) => `<div class="c-persona">${retratoHTML(n)}<b>${esc(etiqueta(n))}</b></div>`).join('')}</div></div>`;
      await entrarCabecera(vivo);
      if (!reducido()) {
        const personas = [...escenario.querySelectorAll('.c-persona')];
        personas.forEach((el, i) => animar(el, [
          { opacity: 0, transform: 'translateY(2.4em) scale(.7)' },
          { opacity: 1, transform: 'translateY(-.3em) scale(1.04)', offset: .7 },
          { opacity: 1, transform: 'none' }], { duration: 620, delay: i * 130 }));
        await pausa(vivo, personas.length * 130 + 600);
      }
      await pausa(vivo, 2600);
    }

    function tarjetaPartida(p) {
      const reglas = S.datos.reglas;
      const res = P.resultado(p, reglas);
      const gan = res.filter((r) => r.gana).map((r) => r.nombre);
      const reparto = res.filter((r) => r.puntos > 0 && !P.esInvitado(p, r.nombre));
      const quien = P.esBang(p)
        ? `Ganan ${CAMPOS.bando ? esc(p.bando) : ''}`
        : p.participantesTute ? 'Ganan' : gan.length > 1 ? 'Empate' : 'Gana';
      return `<article class="c-partida">
        <h3>${esc(p.juego)}</h3>
        <div class="c-gana"><span class="c-quien">${quien}</span><span class="c-caras">${gan.map((n) => retratoHTML(n, 'mini')).join('')}</span><b>${esc(gan.map(etiqueta).join(' · '))}</b></div>
        <ul class="c-reparto">${reparto.map((r) => `<li style="--color:${color(r.nombre)}"><span>${esc(etiqueta(r.nombre))}</span><b>+${fmt(r.puntos)}</b></li>`).join('') || '<li class="c-cero">Sin puntos de liga</li>'}</ul>
      </article>`;
    }

    async function resultados(d, vivo) {
      registrar('resultados');
      const porTanda = proy() || innerWidth > 860 ? 6 : 3;
      const tandas = [];
      for (let i = 0; i < d.partidas.length; i += porTanda) tandas.push(d.partidas.slice(i, i + porTanda));
      for (const [i, tanda] of tandas.entries()) {
        const extra = tandas.length > 1 ? `<span class="c-tanda">${i + 1} / ${tandas.length}</span>` : '';
        escenario.innerHTML = `<div class="c-paso c-resultados">${cabecera(d, 'Resultados de la jornada', extra)}
          <div class="c-partidas" data-n="${tanda.length}">${tanda.map(tarjetaPartida).join('')}</div></div>`;
        if (i === 0) await entrarCabecera(vivo);
        if (!reducido()) {
          const tarjetas = [...escenario.querySelectorAll('.c-partida')];
          tarjetas.forEach((el, k) => animar(el, [
            { opacity: 0, clipPath: 'inset(0 0 100% 0 round .8em)', transform: 'translateY(1.2em)' },
            { opacity: 1, clipPath: 'inset(0 0 0% 0 round .8em)', transform: 'none' }], { duration: 560, delay: k * 160 }));
        }
        await pausa(vivo, Math.min(8000, 2600 + tanda.length * 850));
        if (i < tandas.length - 1 && !reducido()) await tras(vivo, animar(escenario.querySelector('.c-partidas'), [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-3em)' }], { duration: 380 }));
      }
    }

    async function mvp(d, vivo) {
      if (!d.mvpP.length) {
        registrar('sin MVP');
        escenario.innerHTML = `<div class="c-paso">${cabecera(d, 'MVP de la jornada')}<p class="c-nota">Nadie sumó puntos de liga.</p></div>`;
        return pausa(vivo, 2400);
      }
      const titulos = d.doble ? ['MVP de la jornada', 'MVP de rendimiento'] : ['MVP de la jornada'];
      const cifras = [{ valor: d.mvpP[0].puntos, unidad: 'pts', dec: 2 }];
      if (d.doble) cifras.push({ valor: d.mvpR[0].puntos, unidad: 'rend.', dec: 2, fijo: true });
      registrar(d.doble ? 'doble MVP' : 'MVP');
      await escenaMVP({ tema: 'oro', ganadores: d.mvpP.map((e) => e.nombre), grupo: d.participantes, titulos, cifras, doble: d.doble }, vivo);
    }

    async function mvpRendimiento(d, vivo) {
      if (!CAMPOS.rendimiento || d.doble) return;
      if (!d.mvpR.length) {
        registrar('sin MVP de rendimiento');
        escenario.innerHTML = `<div class="c-paso tema-rend">${cabecera(d, 'MVP de rendimiento')}<p class="c-nota grande">Sin MVP de rendimiento</p>
          <p class="c-nota">${d.evaluables ? 'Nadie sumó rendimiento.' : 'No hubo partidas evaluables en la jornada.'}</p></div>`;
        await entrarCabecera(vivo);
        return pausa(vivo, 2800);
      }
      registrar('MVP de rendimiento');
      await escenaMVP({ tema: 'rend', ganadores: d.mvpR.map((e) => e.nombre), grupo: d.participantes, titulos: ['MVP de rendimiento'],
        cifras: [{ valor: d.mvpR[0].puntos, unidad: 'rend.', dec: 2, fijo: true }], cuota: d.mvpR[0].puntos / Math.max(1e-9, d.rend.reduce((a, e) => a + e.puntos, 0)) }, vivo);
    }

    /* La revelación: el grupo bajo un foco que barre, el retrato ganador sale del grupo, las letras se
       ensamblan detrás con profundidad, la cifra cuenta y el retrato se abre al vídeo o a la foto. */
    async function escenaMVP(o, vivo) {
      const recursos = Promise.all(o.ganadores.map(recursoMVP)); // carga en paralelo mientras dura la revelación
      const varios = o.ganadores.length > 1;
      escenario.innerHTML = `<div class="mvp tema-${o.tema}${varios ? ' varios' : ''}">
        <div class="mvp-mundo">
          <div class="mvp-halo" aria-hidden="true"></div>
          <div class="mvp-letras" aria-hidden="true">${'MVP'.split('').map((l) => `<span data-l="${l}">${l}</span>`).join('')}${o.doble ? '<em>×2</em>' : ''}</div>
          <div class="mvp-grupo">${o.grupo.map((n) => retratoHTML(n, o.ganadores.includes(n) ? 'gana' : '')).join('')}</div>
          <div class="mvp-heroes">${o.ganadores.map((n) => `<div class="mvp-heroe">${retratoHTML(n, 'grande')}${o.tema === 'rend' ? `<svg class="mvp-anillo" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" pathLength="100"/></svg>` : ''}</div>`).join('')}</div>
        </div>
        <div class="mvp-medio"></div>
        <div class="mvp-rotulos">
          <div class="mvp-titulos">${o.titulos.map((t) => `<span class="mvp-chip">${esc(t)}</span>`).join('')}</div>
          <div class="mvp-nombre">${esc(o.ganadores.map(etiqueta).join(' · '))}</div>
          <div class="mvp-cifras">${o.cifras.map((c) => `<span class="mvp-cifra"><b data-valor="${c.valor}">${fmt(c.valor, c.dec, c.fijo)}</b> ${esc(c.unidad)}</span>`).join('')}${varios ? '<span class="mvp-comparten">Premio compartido</span>' : ''}</div>
        </div></div>`;
      const raiz = escenario.querySelector('.mvp');
      const mundo = raiz.querySelector('.mvp-mundo');
      const halo = raiz.querySelector('.mvp-halo');
      const grupo = raiz.querySelector('.mvp-grupo');
      const heroes = [...raiz.querySelectorAll('.mvp-heroe')];
      const letras = [...raiz.querySelectorAll('.mvp-letras span, .mvp-letras em')];
      const rotulos = raiz.querySelector('.mvp-rotulos');
      const colores = o.tema === 'rend' ? MORADO : ORO;

      if (reducido()) {
        raiz.classList.add('quieto');
        await pausa(vivo, 3200);
        return abrirMedio(o, raiz, await recursos, vivo);
      }

      /* a · Suspense: el grupo en penumbra y un foco que lo barre hasta detenerse en el ganador. */
      heroes.forEach((h) => { h.style.opacity = 0; });
      letras.forEach((l) => { l.style.opacity = 0; });
      rotulos.style.opacity = 0;
      const bm = caja(raiz);
      const puntoDe = (el) => { const b = caja(el); return { x: b.x + b.w / 2 - bm.x, y: b.y + b.h / 2 - bm.y }; };
      const caras = [...grupo.querySelectorAll('.retrato')];
      const objetivo = caras.filter((c) => c.classList.contains('gana'));
      const fin = objetivo.map(puntoDe).reduce((a, p, i, l) => ({ x: a.x + p.x / l.length, y: a.y + p.y / l.length }), { x: 0, y: 0 });
      const recorrido = [...caras, ...caras.slice().reverse()].map(puntoDe);
      recorrido.push(fin);
      animar(grupo, [{ opacity: 0, transform: 'translateY(1em)' }, { opacity: 1, transform: 'none' }], { duration: 500 });
      await tras(vivo, animar(halo, recorrido.map((p, i) => ({ transform: `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`, offset: i / (recorrido.length - 1) })),
        { duration: 2600, easing: 'cubic-bezier(.3,.1,.2,1)' }));
      objetivo.forEach((c) => c.classList.add('foco'));
      await pausa(vivo, 350);

      /* b · El retrato sale del grupo (elemento compartido) y el resto pierde foco y profundidad. */
      const primeros = objetivo.map(caja);
      heroes.forEach((h) => { h.style.opacity = 1; });
      const vuelos = heroes.map((h, i) => {
        const a = primeros[i] || primeros[0], b = caja(h);
        const dx = a.x + a.w / 2 - (b.x + b.w / 2), dy = a.y + a.h / 2 - (b.y + b.h / 2), k = a.w / b.w;
        return animar(h, [
          { transform: `translate(${dx}px, ${dy}px) scale(${k})` },
          { transform: `translate(${dx * .4}px, ${dy * .4 - 40}px) scale(${(k + 1) / 1.7})`, offset: .55 },
          { transform: 'none' }], { duration: 1000, easing: 'cubic-bezier(.65,0,.25,1)' });
      });
      objetivo.forEach((c) => { c.style.visibility = 'hidden'; });
      animar(grupo, [{ filter: 'blur(0)', opacity: 1, transform: 'none' }, { filter: 'blur(7px)', opacity: .28, transform: 'translateY(1.5em) scale(.92)' }], { duration: 900 });
      animar(halo, [{ opacity: 1 }, { opacity: 0 }], { duration: 600 });
      await tras(vivo, Promise.all(vuelos));
      for (const h of heroes) { const b = caja(h); estallido(b.x + b.w / 2, b.y + b.h / 2, colores, 120, 1.6); }

      /* c · Las letras se ensamblan detrás desde la profundidad; la cámara empuja despacio. */
      animar(mundo, [{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }], { duration: 6500, easing: 'cubic-bezier(.3,0,.3,1)' });
      animar(capa.querySelector('.c1'), [{ transform: 'none' }, { transform: 'translateY(-2%) scale(1.06)' }], { duration: 6500 });
      animar(capa.querySelector('.c3'), [{ transform: 'none' }, { transform: 'translateY(3%) scale(1.12)' }], { duration: 6500 });
      const azar = (i, m) => ((i * 7919) % 13 - 6) * m;
      letras.forEach((l, i) => animar(l, [
        { opacity: 0, transform: `translate3d(${azar(i + 1, 60)}px, ${azar(i + 3, 40)}px, -1600px) rotateX(${azar(i + 2, 14)}deg) rotateY(${azar(i + 5, 18)}deg)` },
        { opacity: 1, transform: 'translate3d(0,0,40px) rotateX(0) rotateY(0)', offset: .82 },
        { opacity: 1, transform: 'none' }], { duration: 1050, delay: i * 140, easing: 'cubic-bezier(.16,.84,.24,1)' }).then(() => { l.style.opacity = 1; }));
      await pausa(vivo, letras.length * 140 + 900);
      raiz.classList.add('brillo');
      if (o.tema === 'rend') {
        raiz.querySelectorAll('.mvp-anillo circle').forEach((c) => animar(c, [{ strokeDashoffset: 100 }, { strokeDashoffset: 100 - Math.round(Math.min(1, o.cuota || .3) * 100) }], { duration: 1400 }));
      }

      /* d · Títulos con barrido de máscara, nombre y cifra que cuenta. */
      rotulos.style.opacity = 1;
      raiz.querySelectorAll('.mvp-chip').forEach((c, i) => animar(c, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 550, delay: i * 220 }));
      const nombre = raiz.querySelector('.mvp-nombre');
      animar(nombre, [{ opacity: 0, letterSpacing: '.6em', filter: 'blur(8px)' }, { opacity: 1, letterSpacing: '.02em', filter: 'blur(0)' }], { duration: 900, delay: 250 });
      raiz.querySelectorAll('.mvp-cifra b').forEach((b, i) => contar(b, 0, Number(b.dataset.valor), 1300, o.cifras[i].dec));
      await pausa(vivo, 2900);

      await abrirMedio(o, raiz, await recursos, vivo);
    }

    /* e · El retrato abre paso al vídeo, a la foto de MVP o, si faltan, al avatar en grande. */
    async function abrirMedio(o, raiz, recursos, vivo) {
      if (!vivo()) throw ABORTO;
      const cont = raiz.querySelector('.mvp-medio');
      cont.style.setProperty('--n', recursos.length);
      const piezas = recursos.map((r, i) => {
        const n = o.ganadores[i];
        const f = document.createElement('figure');
        f.className = 'mvp-pieza tipo-' + r.tipo;
        f.style.setProperty('--color', color(n));
        if (r.el) { r.el.classList.add('mvp-recurso'); if (r.tipo !== 'video') r.el.alt = etiqueta(n); f.appendChild(r.el); }
        f.insertAdjacentHTML('afterbegin', retratoHTML(n, 'fondo-avatar')); // fondo desenfocado (vídeos verticales en la tele)
        if (r.tipo === 'iniciales') f.insertAdjacentHTML('beforeend', `<span class="mvp-ini">${esc(ini(n))}</span>`);
        cont.appendChild(f);
        return { f, r, n };
      });
      registrar('medio: ' + piezas.map((x) => `${x.n}=${x.r.tipo}`).join(', '));
      raiz.classList.add('con-medio');
      const videos = piezas.filter((x) => x.r.tipo === 'video');
      for (const x of videos) {
        try { await x.r.el.play(); if (q.has('videobloqueado')) throw new Error('bloqueado'); } catch {
          /* Reproducción bloqueada: se pasa a la foto o al avatar. */
          x.r.el.pause(); x.r.el.remove();
          const m = medio(x.n);
          const img = (await cargarImg(m.mvpFoto)) || (await cargarImg(m.avatar));
          x.f.className = 'mvp-pieza tipo-' + (img ? (m.mvpFoto && img.src.endsWith(m.mvpFoto) ? 'foto' : 'avatar') : 'iniciales');
          if (img) { img.classList.add('mvp-recurso'); x.f.appendChild(img); }
          if (!img) x.f.insertAdjacentHTML('beforeend', `<span class="mvp-ini">${esc(ini(x.n))}</span>`);
          x.r = { tipo: 'bloqueado', el: null };
          registrar('vídeo bloqueado: ' + x.n);
        }
      }
      if (!reducido()) {
        const h = raiz.querySelector('.mvp-heroe .retrato');
        const bm = caja(raiz), bh = h ? caja(h) : { x: bm.x + bm.w / 2, y: bm.y + bm.h / 2, w: 0, h: 0 };
        const cx = ((bh.x + bh.w / 2 - bm.x) / bm.w) * 100, cy = ((bh.y + bh.h / 2 - bm.y) / bm.h) * 100;
        const r0 = (bh.w / 2 / bm.w) * 100;
        animar(raiz.querySelector('.mvp-mundo'), [{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 300, composite: 'replace' });
        await tras(vivo, animar(cont, [{ clipPath: `circle(${r0}% at ${cx}% ${cy}%)` }, { clipPath: `circle(150% at ${cx}% ${cy}%)` }], { duration: 1100, easing: 'cubic-bezier(.65,0,.25,1)' }));
        piezas.forEach((x) => { if (x.r.tipo !== 'video') animar(x.f.querySelector('.mvp-recurso'), [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }], { duration: 6000, easing: 'linear' }); });
      }
      raiz.classList.add('tercio-abajo');
      /* El vídeo se ve hasta su final (máximo 20 s); la foto o el avatar, unos 5 s. */
      const t0 = performance.now();
      const vids = piezas.filter((x) => x.r.tipo === 'video').map((x) => x.r.el);
      const tope = vids.length ? 20000 : 5000;
      while (vivo() && performance.now() - t0 < tope && !(vids.length && vids.every((v) => v.ended || v.error))) await esperar(200);
      if (!vivo()) throw ABORTO;
      vids.forEach((v) => v.pause());
      await tras(vivo, animar(raiz, [{ opacity: 1 }, { opacity: 0 }], { duration: 600 }));
      pararVideos();
    }

    async function cuadro(d, vivo) {
      if (!d.cuadro.length) { registrar('sin cuadro'); return; }
      registrar('cuadro');
      const lista = d.cuadro.map((e) => e.nombre);
      await Promise.all(lista.map((n) => cargarImg(medio(n).derrota || medio(n).avatar, 1500)));
      escenario.innerHTML = `<div class="c-paso c-cuadro">${cabecera(d, 'El cuadro de la noche')}
        <p class="c-redoble" aria-hidden="true"><i></i><i></i><i></i></p>
        <div class="cel-tristes grande">${lista.map((n, i) => `<figure class="triste" style="--color:${color(n)};--giro:${i % 2 ? 4 : -4}deg">${fotoTriste(n)}<figcaption>${esc(etiqueta(n))}<small>${fmt(d.cuadro[i].puntos)} pts</small></figcaption></figure>`).join('')}</div></div>`;
      const tristes = [...escenario.querySelectorAll('.triste')];
      if (reducido()) { await pausa(vivo, DURACION_FOTOS_MS); return; }
      tristes.forEach((t) => { t.style.opacity = 0; });
      await entrarCabecera(vivo);
      /* Pausa cómica: redoble de tres puntos antes de enseñar la foto. */
      for (const p of escenario.querySelectorAll('.c-redoble i')) {
        animar(p, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1.3)', offset: .6 }, { opacity: 1, transform: 'none' }], { duration: 380 });
        await pausa(vivo, 520);
      }
      await pausa(vivo, 450);
      animar(escenario.querySelector('.c-redoble'), [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
      await Promise.all(tristes.map((t, i) => { t.style.opacity = ''; return animar(t, [
        { transform: 'translateY(-110vh) rotate(var(--giro))' },
        { transform: 'translateY(3%) rotate(var(--giro))', offset: .72 },
        { transform: 'translateY(-1.2%) rotate(calc(var(--giro) * -.5))', offset: .86 },
        { transform: 'translateY(0) rotate(var(--giro))' }], { duration: 800, delay: i * 150, easing: 'cubic-bezier(.5,0,.6,1)' }); }));
      await pausa(vivo, DURACION_FOTOS_MS);
    }

    /* ---------- 6 · Tablas finales: fijas hasta que se desmarque la casilla ---------- */
    function tablaHTML(lista, tipo) {
      const rend = tipo === 'rend';
      if (!lista.length) return `<p class="c-nota">${rend ? 'Sin partidas evaluables en la jornada.' : 'Sin partidas en la jornada.'}</p>`;
      return `<ol class="c-tabla">${lista.map((e) => `<li class="${e.puesto === 1 ? 'primero' : ''}" style="--color:${color(e.nombre)}">
        <span class="t-pos">${e.puesto}</span>${retratoHTML(e.nombre, 'mini')}<span class="t-nombre">${esc(e.nombre)}</span>
        <span class="t-pj">${e.partidas}</span><span class="t-dato">${rend ? fmt(e.media, 2, true) : e.victorias}</span>
        <b class="t-pts">${fmt(e.puntos, 2, rend)}</b></li>`).join('')}</ol>`;
    }

    function finalHTML() {
      const d = datosJornada();
      return `<div class="c-paso c-final">
        <header class="c-cab"><span class="c-kicker">Jornada cerrada · ${esc(d.periodo)}</span><h2 class="c-titulo">Clasificación de la jornada</h2>
          <span class="c-tanda">${d.partidas.length} ${d.partidas.length === 1 ? 'partida' : 'partidas'}</span></header>
        <div class="c-tablas${CAMPOS.rendimiento ? '' : ' una'}">
          <section class="c-panel"><h3>Puntos</h3><div class="c-col"><span>Pos</span><span></span><span>Jugador</span><span>PJ</span><span>V</span><span>Pts</span></div>${tablaHTML(d.puntos, 'pts')}</section>
          ${CAMPOS.rendimiento ? `<section class="c-panel tema-rend"><h3>Rendimiento</h3><div class="c-col"><span>Pos</span><span></span><span>Jugador</span><span>Ev</span><span>Media</span><span>Rend.</span></div>${tablaHTML(d.rend, 'rend')}</section>` : ''}
        </div></div>`;
    }

    function pintarFinal() {
      const html = finalHTML();
      if (html === E.firma) return false;
      E.firma = html;
      escenario.innerHTML = html;
      return true;
    }

    function mostrarFinal(animarEntrada = false) {
      E.fase = 'final';
      clearTimeout(E.reloj);
      abrirCapa();
      btnSaltar.hidden = true;
      E.firma = '';
      pintarFinal();
      registrar('tablas');
      if (animarEntrada && !reducido()) {
        escenario.querySelectorAll('.c-panel').forEach((p, i) => animar(p, [{ opacity: 0, transform: 'translateY(1.5em)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: i * 180 }));
      }
    }

    /* Ensayo: repetir el cierre completo con la jornada cerrada (tecla J). */
    function ensayar() {
      if (!S.datos?.controlJornada?.cerrada || S.ocupado) return;
      E.token++;
      pararVideos();
      secuencia();
    }

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 't') saltar();
      else if (k === 'j') ensayar();
    });
    addEventListener('resize', () => { if (E.fase === 'final') { E.firma = ''; pintarFinal(); } });

    return { victoria, ultimo, actualizar, bloquea, saltar, ensayar, estado: E, datosJornada };
  };
})(window);
