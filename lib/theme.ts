import { Platform } from 'react-native';

/**
 * Dos familias y ya.
 *
 * Sora para lo que manda (el nombre del día, el ejercicio, las cifras):
 * geométrica, ancha y con curvas abiertas como las de la S del logo. Hanken
 * Grotesk para leer: más estrecha y más cálida que la anterior (Inter), así
 * que el texto puede ir un punto más grande sin ocupar más.
 *
 * La marca es la cinta (components/Cinta.tsx), no la letra ni un color.
 */
export const fonts = {
  display: 'Sora_700Bold',
  displaySemiBold: 'Sora_600SemiBold',
  heading: 'HankenGrotesk_700Bold',
  body: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semiBold: 'HankenGrotesk_600SemiBold',
};

export const colors = {
  background: '#000000',
  surface: '#0D0D0D',
  surfaceAlt: '#181818',
  /**
   * Borde casi invisible: solo separa, no dibuja. Un borde que se ve compite
   * con el contenido y llena la pantalla de rectángulos; a este solo se le
   * nota la ausencia.
   */
  border: 'rgba(255,255,255,0.07)',
  /** Para lo poquísimo que de verdad necesita marcar un límite. */
  borderStrong: '#2A2A2A',
  /**
   * BLANCO, EL COLOR DE SENSE.
   *
   * El logo es una cinta blanca sobre negro, y la app entera sale de ahí: lo
   * que se toca es blanco con letra negra, lo demás son grises. Sin un segundo
   * color de marca, el único sitio al que va el ojo es el botón que toca. (El
   * dorado de antes venía del logo del tridente, que ya no está.)
   */
  primary: '#F5F5F5',
  /** Blanco puro: lo encendido, lo de hoy. */
  primaryBright: '#FFFFFF',
  primaryDark: '#A3A3A3',
  primaryMuted: 'rgba(255, 255, 255, 0.09)',
  /** La línea que separa una cosa de otra: la app no lleva cajas, lleva líneas. */
  hairline: 'rgba(255, 255, 255, 0.24)',
  hairlineFaint: 'rgba(255, 255, 255, 0.12)',
  /** Sobre el blanco, casi negro. */
  onPrimary: '#0A0A0A',
  /**
   * El velo detrás de cualquier cosa que se abre encima. Estaba escrito a mano
   * en dieciséis sitios con cuatro opacidades distintas, así que abrir dos
   * ventanas seguidas oscurecía la pantalla de forma distinta cada vez.
   */
  scrim: 'rgba(0, 0, 0, 0.7)',
  accent: '#FFFFFF',
  danger: '#E5605A',
  dangerMuted: 'rgba(229, 96, 90, 0.14)',
  /** Aviso (ámbar): distinto del error rojo, para "próximo/atención" sin alarmar. */
  warning: '#E0A43B',
  warningMuted: 'rgba(224, 164, 59, 0.14)',
  /** Éxito (verde salvia): confirmaciones, "en línea", cobros activos. */
  success: '#4CAF7D',
  successMuted: 'rgba(76, 175, 125, 0.15)',
  successBorder: 'rgba(76, 175, 125, 0.45)',
  text: '#FFFFFF',
  textMuted: '#A8A8A8',
  // No más oscuro: por debajo de esto no se lee en la calle (4,6 a 1 sobre negro).
  textFaint: '#787878',
  white: '#FFFFFF',
};

/** Degradados de marca (para expo-linear-gradient): la luz de la cinta. */
export const gradients = {
  marca: ['#FFFFFF', '#F5F5F5', '#E4E4E4'] as const,
  marcaSuave: ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0.03)'] as const,
  // Halo ambiental: se funde a totalmente transparente (sin corte contra el negro).
  halo: ['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)'] as const,
  // Igual, pero transparente TAMBIÉN al principio: para bandas que no arrancan
  // en el borde de la pantalla, donde `halo` dejaría una línea dura al
  // empezar directamente a máxima opacidad.
  haloSuave: [
    'rgba(255,255,255,0)',
    'rgba(255,255,255,0.09)',
    'rgba(255,255,255,0)',
  ] as const,
  surface: ['#121212', '#0A0A0A'] as const,
  /** De la cinta al negro: lo que deja leer lo que va encima. */
  fundido: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)', '#000000'] as const,
};

/** Sombras suaves reutilizables (web + nativo). */
export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  /**
   * El brillo de la marca. En Android NO lleva `elevation`, y no es un
   * olvido.
   *
   * `elevation` no dibuja un resplandor: dibuja la sombra del sistema con la
   * SILUETA de la vista, opaca y con su color. En una vista redonda y sin
   * fondo, eso no es un halo difuminado, es un disco macizo detrás del
   * logo — que es justo lo que se veía en el móvil: "el logotipo sale con fondo
   * de color". En iPhone y en el navegador sí es un degradado suave, así que
   * ahí se queda.
   */
  brillo: {
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    ...(Platform.OS === 'android' ? null : { elevation: 8 }),
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  full: 999,
};

/**
 * Cifras de ancho fijo. Sin esto, un cronómetro o un contador "bailan" al
 * cambiar de número porque el 1 es más estrecho que el 8. Es el tipo de
 * detalle que no se nota hasta que está bien.
 */
export const tabularNums = { fontVariant: ['tabular-nums' as const] };

/**
 * Escala tipográfica.
 *
 * El interletrado de los títulos pasa a NEGATIVO. Cinzel iba en capitales y
 * pedía aire entre letras; una geométrica a tamaño grande pide lo contrario:
 * apretarla es lo que la hace parecer una herramienta y no un cartel. Cuanto
 * más grande, más apretada — la misma regla que usan Apple, Linear o Stripe.
 *
 * Y hay un escalón nuevo arriba (`hero`) para el dato que manda en cada
 * pantalla. Sin un tamaño reservado a "lo importante", todo acaba a 21 y no
 * manda nada.
 */
export const typography = {
  /** El nombre del día: lo que se lee desde el suelo. */
  gigante: { fontSize: 56, fontFamily: fonts.display, letterSpacing: -2.4, lineHeight: 60 },
  hero: { fontSize: 36, fontFamily: fonts.display, letterSpacing: -1.2, lineHeight: 42 },
  h1: { fontSize: 30, fontFamily: fonts.display, letterSpacing: -0.9, lineHeight: 36 },
  h2: { fontSize: 22, fontFamily: fonts.displaySemiBold, letterSpacing: -0.5, lineHeight: 28 },
  h3: { fontSize: 18, fontFamily: fonts.heading, letterSpacing: -0.2, lineHeight: 24 },
  body: { fontSize: 16, fontFamily: fonts.body, lineHeight: 23 },
  small: { fontSize: 14, fontFamily: fonts.body, lineHeight: 20 },
  // Los rótulos sí van abiertos: en mayúsculas y a 12, apretar los hace ilegibles.
  label: { fontSize: 12, fontFamily: fonts.semiBold, letterSpacing: 1.2, lineHeight: 16 },
};

/**
 * El rótulo que va encima de un campo: "CUOTA MENSUAL", "SE MIDE EN", "NIVEL".
 *
 * Estaba escrito a mano doce veces —siempre `label` + `textMuted` + mayúsculas—
 * y el hueco de debajo se había ido separando: en nueve sitios `xs` y en tres
 * `sm`. Son cuatro píxeles, pero al desplazar una pantalla con varios campos se
 * nota como una rejilla que baila.
 */
export const fieldLabel = {
  ...typography.label,
  color: colors.textMuted,
  textTransform: 'uppercase' as const,
  marginBottom: spacing.xs,
};
