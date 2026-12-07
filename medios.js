/* Recursos por jugador. La clave es el nombre canónico que devuelve el marcador (pestaña Jugadores).
   «alias» recoge cómo se llaman los archivos originales y las variantes del nombre; «etiqueta» es el
   nombre visible en las celebraciones con foto. Las copias web salen de herramientas/Preparar-Medios.ps1.
   Orden de uso:
     victoria de partida → victoria · avatar · iniciales
     MVP de jornada      → vídeo · foto de MVP · avatar · iniciales
     derrota             → foto de derrota · avatar · iniciales
   Un campo a null está pendiente de asignar: la web pasa al siguiente recurso. */
window.MARCADOR_MEDIOS = {
  jugadores: {
    Coque: { etiqueta: 'Coke',   alias: ['Coke', 'Coque'],   avatar: 'medios/avatares/coque.jpg', victoria: 'medios/victorias/coque.jpg', mvpVideo: 'medios/mvp/coque.mp4', mvpFoto: null, derrota: 'medios/derrota/coque.jpg' },
    Digui: { etiqueta: 'Digui',  alias: ['Digui', 'Diguí'],  avatar: 'medios/avatares/digui.jpg', victoria: 'medios/victorias/digui.jpg', mvpVideo: null, mvpFoto: 'medios/mvp/digui.jpg', derrota: 'medios/derrota/digui.jpg' },
    Chema: { etiqueta: 'Chema',  alias: ['Chema', 'Chemita'], avatar: 'medios/avatares/chema.jpg', victoria: 'medios/victorias/chema.jpg', mvpVideo: 'medios/mvp/chema.mp4', mvpFoto: null, derrota: 'medios/derrota/chema.jpg' },
    Andre: { etiqueta: 'Andrea', alias: ['Andrea', 'Andre'], avatar: 'medios/avatares/andre.jpg', victoria: 'medios/victorias/andre.jpg', mvpVideo: null, mvpFoto: 'medios/mvp/andre.jpg', derrota: 'medios/derrota/andre.jpg' },
    Varo:  { etiqueta: 'Varo',   alias: ['Varo'],            avatar: 'medios/avatares/varo.jpg',  victoria: 'medios/victorias/varo.jpg',  mvpVideo: 'medios/mvp/varo.mp4', mvpFoto: null, derrota: 'medios/derrota/varo.jpg' },
    Wosky: { etiqueta: 'Iñigo',  alias: ['Iñigo', 'Inigo', 'Wosky'], avatar: 'medios/avatares/wosky.jpg', victoria: 'medios/victorias/wosky.jpg', mvpVideo: 'medios/mvp/wosky.mp4', mvpFoto: null, derrota: 'medios/derrota/wosky.jpg' }
  }
};
