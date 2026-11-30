/**
 * Detección y normalización de enlaces de Vimeo para las lecciones.
 *
 * Formatos aceptados (los que copia el usuario desde Vimeo):
 *  - https://vimeo.com/123456789
 *  - https://vimeo.com/123456789/a1b2c3d4e5      (vídeo oculto, con hash)
 *  - https://player.vimeo.com/video/123456789?h=a1b2c3d4e5
 */
export interface VimeoRef {
  id: string;
  hash?: string;
}

export function parseVimeoUrl(url: string): VimeoRef | null {
  try {
    const u = new URL(url.trim());
    if (!/(^|\.)vimeo\.com$/.test(u.hostname)) return null;

    // player.vimeo.com/video/{id}?h={hash}
    let m = u.pathname.match(/^\/video\/(\d+)/);
    if (m) {
      return { id: m[1], hash: u.searchParams.get('h') ?? undefined };
    }

    // vimeo.com/{id}[/{hash}]
    m = u.pathname.match(/^\/(\d+)(?:\/([a-zA-Z0-9]+))?/);
    if (m) {
      return { id: m[1], hash: m[2] ?? u.searchParams.get('h') ?? undefined };
    }
    return null;
  } catch {
    return null;
  }
}

/** URL de embed del reproductor de Vimeo, con descarga y PiP desactivados, a la máxima calidad. */
export function vimeoEmbedUrl(ref: VimeoRef): string {
  const params = new URLSearchParams({
    dnt: '1', // sin cookies de seguimiento
    pip: '0',
    byline: '0',
    title: '0',
    portrait: '0',
    // Siempre a la máxima calidad (lo pidió Luis). Vimeo coge la más alta que
    // tenga el vídeo hasta esa; el reproductor blindado además la fija con su
    // API (lib/reproductorBlindado.ts).
    quality: CALIDAD_VIMEO,
  });
  if (ref.hash) params.set('h', ref.hash);
  return `https://player.vimeo.com/video/${ref.id}?${params.toString()}`;
}

/** Extrae el id de un vídeo de YouTube de sus formatos habituales. */
export function parseYouTubeId(url: string): string | null {
  try {
    // Tolerante a enlaces pegados sin protocolo ("youtube.com/watch?v=...").
    const raw = url.trim();
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    if (host.endsWith('youtube.com')) {
      if (u.pathname === '/watch') return u.searchParams.get('v');
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]+)/);
      if (m) return m[2];
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * ¿Este vídeo es vertical?
 *
 * POR QUÉ HACE FALTA SABERLO
 *
 * Todo el reproductor daba por hecho 16:9. Un Short metido en una caja 16:9 se
 * pinta con barras negras a los lados y el vídeo de verdad se queda en una
 * columna estrechísima en medio: en un móvil de 390 px eran unos 118 px de
 * ancho. Para ver una técnica —dónde va el codo, cómo se abre la escápula— eso
 * no vale para nada, y es exactamente el aviso que llegó ("apenas se puede ver
 * en móvil").
 *
 * CÓMO SE SABE, Y QUÉ NO SE PUEDE SABER
 *
 * Por la dirección: YouTube publica los verticales en `/shorts/`, y eso es lo
 * que copia quien comparte uno. No hay forma de preguntarle al reproductor por
 * la forma del vídeo sin su API de JavaScript, que dentro de un WebView es
 * justo lo que nunca ha funcionado aquí.
 *
 * Así que esto acierta con lo que se pega normalmente y NO acierta con un
 * vertical compartido como `watch?v=…`. Ese caso se sigue viendo como antes,
 * que es lo que había: se queda igual de mal, no peor. Si algún día molesta,
 * la salida es una casilla en el editor del entrenador, no adivinar.
 */
export function esVertical(url: string): boolean {
  try {
    const raw = url.trim();
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = u.hostname.replace(/^www\./, '');
    if (!host.endsWith('youtube.com') && host !== 'youtu.be') return false;
    return /^\/shorts\//.test(u.pathname);
  } catch {
    return false;
  }
}

/**
 * URL de embed de YouTube para reproducir DENTRO de la app. Dominio
 * youtube-nocookie.com (menos avisos de cookies en la UE) y playsinline para
 * que en iPhone se reproduzca en la propia pantalla, sin salir de la app.
 */
export function youTubeEmbedUrl(id: string): string {
  // Sin subtítulos ni anotaciones (lo pidió Luis): `cc_load_policy=0` e `iv_load_policy=3`.
  // Y a la máxima calidad: `vq=hd1080` (el reproductor blindado la vuelve a
  // pedir con la API al arrancar, ver lib/reproductorBlindado.ts).
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1&cc_load_policy=0&iv_load_policy=3&vq=hd1080`;
}

/**
 * El embed tal y como se abre a PANTALLA COMPLETA: que empiece solo y, donde
 * se puede pedir, en la calidad más alta.
 *
 * Que empiece solo porque abrirlo ya es darle al play: quien toca "Técnica" o
 * entra en una clase viene a verla, y hacerle tocar otra vez dentro es un paso
 * de más.
 *
 * LA CALIDAD, SIN PROMETER LO QUE NO SE PUEDE
 *
 * - VIMEO sí deja pedirla (`quality`), en las cuentas de pago, y va SIEMPRE,
 *   no solo a pantalla completa (Luis quiere todos los vídeos a la máxima). En
 *   la dirección se pide 1080p, que es lo que tienen casi todos, y el
 *   reproductor blindado fija con su API la más alta que tenga ese vídeo (2K o
 *   4K si los hay).
 * - YOUTUBE no tiene un parámetro oficial. Se le pide igual (`vq=hd1080` en la
 *   dirección y la API al arrancar, en lib/reproductorBlindado.ts), y lo que
 *   más ayuda es que el reproductor ocupe la pantalla entera, que es lo que
 *   hace el visor (lib/visorDeVideo.ts).
 * - Un archivo suelto (.mp4) tiene la calidad con la que se subió.
 *
 * Los demás enlaces (Drive, Dropbox) se dejan como están: cada sitio entiende
 * sus parámetros, y uno que no conoce puede romper la reproducción.
 */
export const CALIDAD_VIMEO = '1080p';

export function paraPantallaCompleta(embedUrl: string): string {
  try {
    const u = new URL(embedUrl);
    const host = u.hostname.replace(/^www\./, '');
    const deVimeo = host === 'player.vimeo.com';
    if (!deVimeo && !esEmbedDeYouTube(embedUrl)) return embedUrl;
    u.searchParams.set('autoplay', '1');
    if (deVimeo) u.searchParams.set('quality', CALIDAD_VIMEO);
    return u.toString();
  } catch {
    return embedUrl;
  }
}

/**
 * EL ORIGEN QUE SE LE PRESTA AL REPRODUCTOR EN EL MÓVIL.
 *
 * EL ERROR 153, CONTADO ENTERO
 *
 * En el móvil el reproductor iba en un WebView que NAVEGABA directamente a la
 * dirección del embed. Eso, para YouTube, no es una página que incrusta un
 * vídeo: es alguien abriendo el reproductor a pelo, sin `Referer` y sin origen.
 * Y su reproductor incrustado exige saber quién lo incrusta.
 *
 * Lo que se ve cuando falta es exactamente esto, y no es un rectángulo negro
 * —es peor, porque parece nuestro—:
 *
 *     Error de configuración del reproductor de vídeo
 *     Error 153
 *
 * con dos botones suyos, "Ver vídeo en YouTube" y "Más información", que
 * además no hacían nada porque el guardián de navegación los bloqueaba. Un
 * error ajeno dentro de nuestra app, con dos botones muertos.
 *
 * La solución es la de siempre para un WebView: en vez de navegar al embed, se
 * carga una página NUESTRA —cuatro líneas— con el embed en un `iframe`, y se
 * le dice al WebView dónde vive esa página. Con eso la petición del iframe sale
 * con su `Referer` en regla y el reproductor se configura.
 *
 * Y EL ERROR 152, QUE VINO DESPUÉS
 *
 * El primer intento le dijo al WebView que la página vivía en
 * `https://www.youtube.com`. Quitó el 153 —el `Referer` ya llegaba— y lo
 * cambió por esto:
 *
 *     Este vídeo no está disponible
 *     Código de error: 152 - 4
 *
 * Porque estábamos contándole a YouTube que quien lo incrusta es el propio
 * YouTube. Eso no es un embed de nadie: es su reproductor dentro de su propia
 * casa, y su reproductor lo rechaza.
 *
 * Lo que lo señaló fue una asimetría que estaba a la vista: en la WEB el mismo
 * vídeo, con el mismo dominio sin cookies, se reproduce sin problema. Allí el
 * `iframe` vive en la página de verdad y su origen es el nuestro; no se inventa
 * ninguno. La única diferencia entre las dos era el origen prestado.
 *
 * Y se descartó lo demás antes de tocar nada: probado con un vídeo PÚBLICO
 * ajeno, el error era el mismo. No era la visibilidad de los vídeos, ni el
 * permiso de inserción, ni la protección de las clases.
 *
 * Así que se presta el origen que de verdad tenemos. `app.udeca.app` existe, es
 * nuestro y sirve la app: para YouTube es un sitio normal incrustando un vídeo,
 * que es exactamente lo que somos.
 *
 * NO ES LO MISMO QUE EL BLINDAJE QUE SE RINDIÓ, y conviene dejarlo escrito
 * para que nadie vuelva a atar los dos cabos equivocados. Aquel montaba
 * también una página con origen prestado, sí, pero además necesitaba que la
 * API de YouTube CONTESTARA por `postMessage` para quitar el cristal de
 * encima; eso es lo que nunca llegó a funcionar dentro de un WebView. Aquí no
 * hay API, ni cristal, ni mensajes: hay un `iframe` y nada más. Lo único que
 * tiene que pasar es que cargue.
 */
export const ORIGEN_DE_LA_APP = 'https://app.udeca.app';

/** ¿Es este embed de YouTube (o de su dominio sin cookies)? */
export function esEmbedDeYouTube(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return (
      host === 'youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host.endsWith('.youtube.com') ||
      host.endsWith('.youtube-nocookie.com')
    );
  } catch {
    return false;
  }
}

/**
 * La página mínima que envuelve el embed para dárselo al WebView con origen.
 *
 * El `origin` va también DENTRO de la dirección del embed: es lo que el
 * reproductor compara con quien lo incrusta, y los dos tienen que decir lo
 * mismo que el `baseUrl` con el que se carga esta página.
 *
 * Sin `overflow: hidden` y con el iframe a pantalla completa, en Android
 * aparece una franja blanca debajo del vídeo en cuanto el WebView decide que
 * hay algo que desplazar.
 */
export function paginaDeEmbed(embedUrl: string): string {
  const src = conNuestroOrigen(embedUrl);
  const atributo = src.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}
iframe{display:block;border:0;width:100%;height:100%}</style></head>
<body><iframe src="${atributo}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></body></html>`;
}

/** Le pega NUESTRO `origin` al embed, si no lo lleva ya. */
function conNuestroOrigen(embedUrl: string): string {
  if (embedUrl.includes('origin=')) return embedUrl;
  const sep = embedUrl.includes('?') ? '&' : '?';
  return `${embedUrl}${sep}origin=${encodeURIComponent(ORIGEN_DE_LA_APP)}`;
}


/*
 * LA MINIATURA LA PONE LA PLATAFORMA
 *
 * Las mini clases no llevan miniatura propia: se usa la del sitio donde está
 * el vídeo. No es solo por ahorrar trabajo —que también—, es que un curso
 * entero vive en UN documento de Firestore y cada miniatura subida va dentro,
 * en base64. Con tres mini clases por lección, las fotos se comían el
 * documento antes que el contenido.
 *
 * Las lecciones sí la llevan, porque son las que se enseñan en la lista y las
 * que merecen una portada elegida. Las mini clases van dentro de una lección
 * que ya tiene cara.
 */

/** La miniatura pública de un vídeo de YouTube. Se deduce del id, sin pedir nada. */
export function miniaturaDeYouTube(id: string, tamano: 'hq' | 'mq' = 'hq'): string {
  // `hqdefault` y no `maxresdefault`: esta existe para TODOS los vídeos, y la
  // otra falta en los subidos en baja resolución y deja el hueco en gris.
  // `mqdefault` (320×180, ya en 16:9 y sin franjas) para las listas largas,
  // como la biblioteca de ejercicios: cien miniaturas grandes son megas.
  return `https://img.youtube.com/vi/${id}/${tamano}default.jpg`;
}

/**
 * La dirección donde Vimeo cuenta los datos de un vídeo, su miniatura incluida.
 *
 * Vimeo no deja deducir la miniatura de la URL como YouTube: hay que
 * preguntársela. Para los vídeos ocultos el hash va en la dirección, o
 * contesta que no existe.
 */
export function urlDeOEmbedVimeo(ref: VimeoRef): string {
  const video = ref.hash ? `https://vimeo.com/${ref.id}/${ref.hash}` : `https://vimeo.com/${ref.id}`;
  return `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(video)}`;
}

/**
 * La miniatura que se puede saber SIN pedir nada por la red.
 *
 * YouTube sí, porque va en la propia dirección. Vimeo no (hay que preguntarle,
 * ver `urlDeOEmbedVimeo`) y un .mp4 suelto tampoco: un archivo de vídeo no
 * trae portada, y sacarla habría que descargarlo entero.
 */
export function miniaturaDelEnlace(
  url: string | undefined,
  tamano: 'hq' | 'mq' = 'hq'
): string | null {
  if (!url) return null;
  const yt = parseYouTubeId(url);
  return yt ? miniaturaDeYouTube(yt, tamano) : null;
}

/*
 * QUÉ SE DEJA CARGAR AL WEBVIEW, Y POR QUÉ SE CAMBIÓ DE CRITERIO
 *
 * En el dominio de YouTube conviven dos cosas que no se parecen en nada: las
 * PIEZAS del reproductor (`/iframe_api`, `/s/player/…/base.js`, `/youtubei/…`),
 * sin las cuales no hay vídeo, y las PÁGINAS (`/watch`, `/@alguien`,
 * `/results`), que son las que sacan de la app.
 *
 * Aquí hubo una lista de PERMITIDOS: se enumeraban las piezas y se negaba todo
 * lo demás. El razonamiento era que las rutas de YouTube las decide YouTube, y
 * una que no estuviera en mi lista sería una salida abierta que nadie ve.
 *
 * La realidad enseñó que el error se paga al revés. Con lista de permitidos,
 * una pieza que YouTube mueva de sitio —o que yo no supiera— deja el vídeo EN
 * NEGRO, sin ningún error por ninguna parte, y eso pasó tres versiones
 * seguidas: tres arreglos razonados y las tres veces seguía sin verse en el
 * móvil.
 *
 * Ahora es una lista de BLOQUEADOS, y falla al revés: lo peor que puede pasar
 * es que alguien acabe en una página de YouTube que yo no había previsto. Un
 * vídeo que no se ve rompe el producto; un alumno que se escapa a YouTube es
 * una molestia. Cuando hay que elegir de qué lado fallar, se falla del lado de
 * que el vídeo se vea.
 */

/**
 * Las PÁGINAS de YouTube: lo único que de verdad hay que impedir.
 *
 * Son las que sacan al alumno de CALICO y lo dejan en la app de YouTube, con el
 * vídeo del curso a la vista de cualquiera y sin forma cómoda de volver.
 */
const PAGINAS_QUE_SACAN = [
  '/watch',
  '/shorts',
  '/results',
  '/playlist',
  '/channel',
  '/user',
  '/c/',
  '/share',
  '/feed',
  '/account',
  '/premium',
  '/subscribe',
  '/signin',
  '/upload',
];

function esPaginaQueSaca(u: URL): boolean {
  /*
   * Los ESQUEMAS PROPIOS son lo primero, y son lo más grave de todo esto: un
   * `youtube://` o un `vnd.youtube:` no abre una página, abre LA APP DE
   * YOUTUBE, con la clase del curso dentro y sin forma de volver. Se bloquea
   * cualquier cosa que no sea http o https.
   */
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;

  const host = u.hostname.replace(/^www\./, '');
  // youtu.be solo sirve para mandarte a la página del vídeo.
  if (host === 'youtu.be' || host === 'm.youtube.com' || host === 'music.youtube.com') return true;
  /*
   * La página de Vimeo, igual: el reproductor vive en `player.vimeo.com` y la
   * página del vídeo —con su logo, su autor y su botón de compartir— en
   * `vimeo.com` a secas. Separar por subdominio los distingue sin listas.
   */
  if (host === 'vimeo.com') return true;
  if (!(host === 'youtube.com' || host.endsWith('.youtube.com'))) return false;
  // Los canales con arroba: /@alguien.
  if (/^\/@/.test(u.pathname)) return true;
  return PAGINAS_QUE_SACAN.some((r) => u.pathname === r || u.pathname.startsWith(`${r}/`) || u.pathname.startsWith(`${r}?`));
}

/**
 * ¿Puede el WebView cargar esta dirección?
 *
 * ESTO ERA UNA LISTA DE LO QUE SÍ, Y AHORA ES DE LO QUE NO. IMPORTA.
 *
 * Antes se enumeraban las piezas que el reproductor necesita y se negaba todo
 * lo demás. El razonamiento era bueno: las rutas de YouTube las decide YouTube,
 * y una que yo no conozca se convertiría en una salida abierta que nadie ve.
 *
 * Lo que enseñó la realidad es que el error se paga al revés. Con lista de
 * permitidos, una pieza que YouTube mueva de sitio —o que yo no supiera— deja
 * el vídeo EN NEGRO, sin ningún error, y eso ya ha pasado tres versiones
 * seguidas. Con lista de bloqueados, lo peor que pasa es que un alumno acabe
 * en una página de YouTube que yo no había previsto.
 *
 * Un vídeo que no se ve rompe el producto. Un alumno que se escapa a YouTube
 * es una molestia. Cuando hay que elegir de qué lado fallar, se falla del lado
 * de que el vídeo se vea.
 */
export function seQuedaDentro(destino: string, embedUrl: string): boolean {
  if (destino === embedUrl || destino === 'about:blank' || destino.startsWith('data:')) return true;
  try {
    return !esPaginaQueSaca(new URL(destino));
  } catch {
    // Una dirección que ni siquiera se puede leer no es una página de YouTube:
    // suele ser algo interno del WebView. Bloquearla era dejar el vídeo negro.
    return true;
  }
}

/**
 * Lo mismo, para el reproductor blindado.
 *
 * Ahí la página es NUESTRA y el reproductor de la plataforma va dentro, en un
 * marco. Se le deja cargar su propio reproductor y lo que necesite para
 * funcionar; todo lo demás —y en particular youtube.com, que es donde llevan
 * "Ver en YouTube" y el logo— se queda fuera. El cristal ya impide pulsarlos;
 * esto es la segunda cerradura, por si algún día el cristal falla.
 */
export function seQuedaDentroDelBlindaje(destino: string): boolean {
  if (destino === 'about:blank' || destino.startsWith('data:')) return true;
  try {
    const u = new URL(destino);
    /*
     * Los esquemas propios se miran ANTES que nada. `vnd.youtube://abc` se lee
     * como una dirección sin ruta, así que el atajo de aquí abajo lo daba por
     * bueno — y ese atajo era justo el que abría la app de YouTube.
     */
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    // La propia página del reproductor se carga con un origen prestado
    // (youtube.com o player.vimeo.com) para que la API de la plataforma pueda
    // hablar con ella. Ese origen se admite A SECAS: sin ruta, que es como
    // llega.
    if (u.pathname === '' || u.pathname === '/') return true;
    return !esPaginaQueSaca(u);
  } catch {
    return true;
  }
}
