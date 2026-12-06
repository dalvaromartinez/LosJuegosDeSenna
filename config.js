/* Configuración del marcador. Solo este archivo cambia entre la vista previa y GitHub Pages. */
window.MARCADOR_CONFIG = {
  /* Vista previa: copia local de la hoja. En GitHub Pages se sustituirá por la URL del
     servicio de Apps Script propuesto (apps-script/Codigo.gs), que solo entrega los campos
     autorizados. Hasta acordar los campos no hay ninguna URL pública configurada. */
  fuente: { url: 'datos/marcador.json' },

  /* Cada cuánto se consulta la fuente con la página abierta. */
  intervaloMs: 4000,

  /* Una partida se da por cerrada cuando trae "cerrada": true (marca propuesta para la hoja).
     Mientras la hoja no tenga esa marca, se exige que la fila siga idéntica este tiempo. */
  estabilidadMs: 60000,

  /* Campos que la web puede mostrar. Lo que esté en false no se pinta aunque llegue. */
  campos: {
    marcador: true,     // puntuación de cada jugador en la partida
    puesto: true,       // 1.º, 2.º… (empates compartidos)
    puntos: true,       // puntos de liga ganados
    bando: true,        // bando ganador de Bang!
    ganadores: true,    // nombres de los ganadores de Bang!
    roles: false,       // roles de Bang! por jugador (no se envían)
    rendimiento: true   // vista «Liga de rendimiento» (reglas de la hoja; campos pendientes de acordar)
  }
};
