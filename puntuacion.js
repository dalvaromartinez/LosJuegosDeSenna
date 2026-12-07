/* Reglas de puntuación de «Los Juegos de la Senna», calcadas de las fórmulas de la hoja
   (pestañas Partidas, Ranking, pestañas de juego y Ranking rendimiento; revisadas el 6/12/2026).

   LIGA DE RESULTADOS
   - Juegos con marcador: puesto = nº de jugadores con más puntos + 1. Los empatados comparten
     puesto y cada uno cobra los puntos de ese puesto; el siguiente se salta (1, 2, 2, 4).
     Puntos según Juegos!B:E (1.º a 4.º); un puesto sin valor no da puntos.
   - Tute (modo «superviviente»): se anotan puntos de derrota (0–5). Gana quien tiene menos;
     solo el ganador puntúa (Juegos!B del Tute) y no hay 2.º ni 3.º.
   - Bang!: cada ganador cobra los puntos de su bando (Juegos!I:K) y cuenta como victoria.
   - Clasificación: suma de puntos; a igualdad, puesto compartido. En pantalla se desempata
     por victorias y después por el orden de la pestaña Jugadores.

   LIGA DE RENDIMIENTO (columnas R de cada pestaña de juego, Ranking rendimiento)
   - Solo juegos con marcador y con puntos configurados (Bolsa > 0). Bang! no se evalúa.
   - Bolsa = suma de los puntos por puesto del juego (Tute: sus puntos de victoria).
   - Rendimiento = Bolsa × (peso × cuota por puesto + (1 − peso) × cuota por marcador),
     con peso = Juegos!G7 («Peso posición», 0,5).
       cuota por puesto  = puntos de los puestos que ocupa el empate ÷ empatados ÷ puntos de
                           los puestos 1..N disponibles (si es 0, 1/N).
       cuota por marcador = (marcador − m) ÷ (suma − N·m), con m = min(0, mínimo) (si es 0, 1/N).
     Tute: cuota por puesto = 1/empatados en el mínimo (0 para el resto) y
           cuota por marcador = (5 − derrota) ÷ (5·N − suma de derrotas).
   - Clasificación: suma de rendimiento; puesto compartido a igualdad; «Oficial» con
     evaluadas ≥ Juegos!G4 («Mínimo general»). */
(function (global) {
  'use strict';
  const EPS = 1e-9;

  const esBang = (p) => Array.isArray(p.ganadores) && typeof p.bando === 'string';
  const modo = (p, reglas) => reglas.modos?.[p.juego] || 'marcador';
  const menor = (p, reglas) => ['menor', 'ganador_menor'].includes(modo(p, reglas));
  const soloGanador = (p, reglas) => ['ganador_mayor', 'ganador_menor'].includes(modo(p, reglas));
  const entradas = (p) => Object.entries({ ...p.marcadores, ...p.invitados })
    .filter(([, s]) => typeof s === 'number' && Number.isFinite(s));
  const esInvitado = (p, nombre) => Object.hasOwn(p.invitados || {}, nombre);

  function premioMesa(p, reglas) {
    const mesas = reglas.premiosPorMesa?.[p.juego];
    return mesas ? mesas[participantes(p).length] ?? mesas['*'] ?? null : undefined;
  }

  function puntosPuesto(p, reglas) {
    const premio = premioMesa(p, reglas);
    return premio === undefined ? reglas.puntosPorPuesto?.[p.juego] || [] : premio?.puestos || [];
  }

  function resultado(p, reglas) {
    if (p.participantesTute) {
      const premio = premioMesa(p, reglas)?.porGanador ?? 0;
      return participantes(p).map((nombre) => {
        const gana = p.ganadoresTute.includes(nombre);
        return { nombre, marcador: p.marcadores[nombre] ?? null, puesto: gana ? 1 : null, puntos: gana ? premio : 0, gana };
      });
    }
    if (esBang(p)) {
      const tablaBando = participantes(p).length === 6 && reglas.puntosPorBando6 ? reglas.puntosPorBando6 : reglas.puntosPorBando;
      const valor = Number(tablaBando?.[p.bando] ?? 0);
      return (p.participantes || []).map((nombre) => {
        const gana = p.ganadores.includes(nombre);
        return { nombre, marcador: null, puesto: gana ? 1 : null, puntos: gana ? valor : 0, gana };
      }).sort((a, b) => Number(b.gana) - Number(a.gana));
    }
    const tabla = puntosPuesto(p, reglas);
    const ent = entradas(p);
    if (modo(p, reglas) === 'superviviente') {
      const min = Math.min(...ent.map(([, s]) => s));
      return ent.map(([nombre, marcador]) => {
        const gana = marcador === min;
        return { nombre, marcador, puesto: gana ? 1 : null, puntos: gana ? Number(tabla[0] ?? 0) || 0 : 0, gana };
      }).sort((a, b) => a.marcador - b.marcador);
    }
    return ent.map(([nombre, marcador]) => {
      const puesto = ent.filter(([, otro]) => menor(p, reglas) ? otro < marcador : otro > marcador).length + 1;
      const cuenta = !soloGanador(p, reglas) || puesto === 1;
      return { nombre, marcador, puesto: cuenta ? puesto : null, puntos: cuenta ? Number(tabla[puesto - 1] ?? 0) || 0 : 0, gana: puesto === 1 };
    }).sort((a, b) => (a.puesto ?? Infinity) - (b.puesto ?? Infinity) || (menor(p, reglas) ? a.marcador - b.marcador : b.marcador - a.marcador));
  }

  /* Rendimiento por jugador en una partida, o null si la partida no se evalúa. */
  function rendimiento(p, reglas) {
    if (esBang(p) || p.participantesTute || reglas.rendimientoPorJuego?.[p.juego] === false) return null;
    const tabla = puntosPuesto(p, reglas).map((v) => Number(v) || 0);
    if (soloGanador(p, reglas)) tabla.splice(1);
    const peso = Number(reglas.pesoPosicion ?? 0.5);
    const ent = entradas(p);
    const N = ent.length;
    if (N < 2) return null;
    const suma = ent.reduce((a, [, s]) => a + s, 0);
    const out = new Map();
    if (modo(p, reglas) === 'superviviente') {
      const bolsa = tabla[0] || 0;
      if (!(bolsa > 0)) return null;
      const min = Math.min(...ent.map(([, s]) => s));
      const nMin = ent.filter(([, s]) => s === min).length;
      const den = 5 * N - suma;
      for (const [n, s] of ent) out.set(n, bolsa * (peso * (s === min ? 1 / nMin : 0) + (1 - peso) * (den ? (5 - s) / den : 1 / N)));
      return out;
    }
    const bolsa = tabla.slice(0, N).reduce((a, v) => a + v, 0);
    if (!(bolsa > 0)) return null;
    const disponibles = tabla.slice(0, N).reduce((a, v) => a + v, 0);
    const signo = menor(p, reglas) ? -1 : 1;
    const m = Math.min(0, ...ent.map(([, s]) => signo * s));
    const denS = signo * suma - N * m;
    for (const [n, s] of ent) {
      const puesto = ent.filter(([, o]) => signo * o > signo * s).length + 1;
      const empatados = ent.filter(([, o]) => o === s).length;
      let ocupados = 0;
      for (let k = puesto; k < puesto + empatados && k <= Math.min(N, tabla.length); k++) ocupados += tabla[k - 1] || 0;
      const cuotaPuesto = disponibles ? ocupados / empatados / disponibles : 1 / N;
      const cuotaMarcador = denS === 0 ? 1 / N : (signo * s - m) / denS;
      out.set(n, bolsa * (peso * cuotaPuesto + (1 - peso) * cuotaMarcador));
    }
    return out;
  }

  const evaluable = (p, reglas) => rendimiento(p, reglas) !== null;

  /* Quién queda último en el resultado oficial de la partida (varios si empatan).
     Bang! solo identifica el bando ganador: sin último. Tute Cabrón: el 1.º eliminado.
     Juegos con marcador: el peor marcador según el sentido del juego (mayor gana, menor gana o superviviente). */
  function ultimos(p, reglas) {
    if (esBang(p)) return [];
    if (p.participantesTute) return p.eliminadosTute?.length ? [p.eliminadosTute[0]] : [];
    const ent = entradas(p);
    if (ent.length < 2) return [];
    const peorEsMayor = menor(p, reglas) || modo(p, reglas) === 'superviviente';
    const peor = (peorEsMayor ? Math.max : Math.min)(...ent.map(([, s]) => s));
    const lista = ent.filter(([, s]) => s === peor).map(([n]) => n);
    return lista.length === ent.length ? [] : lista; // todos empatados: no hay último
  }

  function participantes(p) {
    return p.participantesTute ?? (esBang(p) ? (p.participantes || []) : entradas(p).map(([n]) => n));
  }

  /* Mismos requisitos que la columna Estado = "OK" de la hoja, más un juego conocido. */
  function valida(p, reglas) {
    if (!p || p.estado !== 'OK' || !p.id || !p.juego) return false;
    if (esBang(p)) return p.ganadores.length > 0 && participantes(p).length >= 2 && p.bando in (reglas.puntosPorBando || {});
    return participantes(p).length >= 2 && (p.juego in (reglas.puntosPorPuesto || {}));
  }

  function ordenar(tabla) {
    const lista = [...tabla.values()].filter((e) => e.partidas > 0)
      .sort((a, b) => b.puntos - a.puntos || b.victorias - a.victorias || a.orden - b.orden);
    for (const e of lista) e.puesto = lista.filter((o) => o.puntos > e.puntos + EPS).length + 1;
    return lista;
  }
  const nuevo = (nombre, orden) => ({ nombre, orden, partidas: 0, victorias: 0, segundos: 0, terceros: 0, puntos: 0 });

  function clasificacion(partidas, jugadores, reglas) {
    const tabla = new Map((jugadores || []).map((nombre, orden) => [nombre, nuevo(nombre, orden)]));
    for (const p of partidas) {
      for (const r of resultado(p, reglas)) {
        if (esInvitado(p, r.nombre)) continue;
        if (!tabla.has(r.nombre)) tabla.set(r.nombre, nuevo(r.nombre, tabla.size));
        const e = tabla.get(r.nombre);
        e.partidas += 1;
        e.puntos += r.puntos;
        if (r.puesto === 1) e.victorias += 1;
        else if (r.puesto === 2) e.segundos += 1;
        else if (r.puesto === 3) e.terceros += 1;
      }
    }
    return ordenar(tabla);
  }

  /* Liga de rendimiento: «partidas» = evaluadas; «puntos» = suma de rendimiento. */
  function clasificacionRendimiento(partidas, jugadores, reglas) {
    const tabla = new Map((jugadores || []).map((nombre, orden) => [nombre, nuevo(nombre, orden)]));
    for (const p of partidas) {
      const r = rendimiento(p, reglas);
      if (!r) continue;
      for (const [nombre, valor] of r) {
        if (esInvitado(p, nombre)) continue;
        if (!tabla.has(nombre)) tabla.set(nombre, nuevo(nombre, tabla.size));
        const e = tabla.get(nombre);
        e.partidas += 1;
        e.puntos += valor;
      }
    }
    const lista = [...tabla.values()].filter((e) => e.partidas > 0).sort((a, b) => b.puntos - a.puntos || a.orden - b.orden);
    for (const e of lista) {
      e.puesto = lista.filter((o) => o.puntos > e.puntos + EPS).length + 1;
      e.media = e.puntos / e.partidas;
      e.oficial = e.partidas >= Number(reglas.minimoOficial ?? Infinity);
    }
    return lista;
  }

  global.Puntuacion = { esBang, esInvitado, resultado, rendimiento, evaluable, ultimos, participantes, valida, clasificacion, clasificacionRendimiento };
})(typeof window !== 'undefined' ? window : globalThis);
