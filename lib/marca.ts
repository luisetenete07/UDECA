/**
 * El nombre de la app, en un solo sitio.
 *
 * La app se llama SENSE, en mayúsculas, y es de Luis Tena. Antes se llamó
 * Mastery y, antes aún, CALICO: una app para muchos entrenadores en la que cada
 * uno podía poner su marca. Eso se acabó con la app de un solo coach, y con ello
 * la marca dejó de ser un dato de cada cuenta para ser una constante.
 *
 * Las claves internas (`mastery-…` en el guardado del móvil y en la caché)
 * siguen con el nombre viejo a propósito: no las ve nadie, y cambiarlas haría
 * perder lo que cada uno tiene guardado.
 *
 * Bajo el icono del móvil se lee `MARCA_CORTA` (lo fijan app.json y
 * public/manifest.json). Hoy es el mismo nombre que `MARCA`; se queda aparte por
 * si algún día el nombre completo no cupiera bajo el icono.
 *
 * Aquí no se importa nada a propósito: lo leen las tarjetas que se pintan en un
 * lienzo, el informe en PDF y las comprobaciones, que corren en Node pelado.
 */
export const MARCA = 'SENSE';

/** Lo que se lee bajo el icono en la pantalla de inicio del móvil. */
export const MARCA_CORTA = 'SENSE';

/**
 * Los rótulos grandes (la pantalla de entrar, las tarjetas que se comparten):
 * SENSE arriba y, debajo y más pequeño, @luistenafit. Lo mismo que se lee
 * arriba a la izquierda dentro de la app.
 */
export const MARCA_ARRIBA = 'SENSE';

/**
 * El usuario de Luis en redes. Va debajo de SENSE arriba a la izquierda: la
 * app es suya, y es lo primero que se lee al abrirla.
 */
export const ARROBA = '@luistenafit';

/** Lo que va debajo de SENSE en los rótulos grandes. */
export const MARCA_ABAJO = ARROBA;

/**
 * El color del tridente (assets/emblema.png), medido en el propio dibujo.
 * SENSE va siempre en este color: lo pidió Luis, para que nombre y logo se
 * lean como una sola pieza y no como un dibujo y un rótulo puestos al lado.
 */
export const COLOR_DEL_TRIDENTE = '#E2DCD6';

/** Quién firma: va debajo del nombre en las pantallas de entrada. */
export const FIRMA = 'by Luis Tena';
