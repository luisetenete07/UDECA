import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { frase, t } from './idioma';
import { getUserProfile } from './firestore/users';
import { DIAS_VISTA, diasPendientes, horasDeAviso, textoDeAviso, TOPE_AVISOS } from './olvido';
import { avisosDelGtg } from './avisosDiarios';
import { SE_APUNTA_EL_ENTRENO } from './modoDeEntreno';
import { diaLargo, horaCorta } from './fechas';
import { avisosDeGrupal, type LlamadaGrupal } from './llamadaGrupal';
import type { ContextoDelCiclo } from './schedule';
import type { Routine } from './types';

/**
 * Esto se ejecuta AL CARGAR EL MÓDULO, o sea antes de que se pinte nada.
 *
 * Va envuelto por el mismo motivo que la inicialización de Firebase: lo que
 * lanza al cargar un módulo no lo recoge nadie, y en el móvil eso no es un
 * error en pantalla, es una app que se cierra sola al abrirla. Aquí se llama a
 * un módulo nativo, y la forma de este objeto ha cambiado entre versiones del
 * SDK (`shouldShowAlert` pasó a `shouldShowBanner`/`shouldShowList`).
 *
 * Si fallara, lo que se pierde es cómo se ven los avisos con la app abierta.
 * La app entra igual.
 */
try {
  Notifications.setNotificationHandler({
    // Las rondas del EMOM, con la app abierta, solo suenan: el contador ya está
    // en la pantalla y un cartel cada minuto lo taparía.
    handleNotification: async (n) => {
      const ronda = esAvisoDelEmom(n?.request?.identifier);
      return {
        shouldShowBanner: !ronda,
        shouldShowList: !ronda,
        shouldPlaySound: true,
        shouldSetBadge: false,
      };
    },
  });
} catch {
  /* los avisos se verán como los ponga el sistema; entrar es más importante */
}

/**
 * Pide permiso y registra el dispositivo para notificaciones push, guardando
 * el token en el perfil del usuario. No hace nada en web (no soportado) ni
 * en simuladores. Requiere haber configurado un proyecto EAS
 * (`extra.eas.projectId` en app.json, generado con `npx eas init`) para
 * poder generar el token — si falta, falla en silencio.
 */
export async function registerForPushNotificationsAsync(uid: string): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const { data: pushToken } = await Notifications.getExpoPushTokenAsync();
    await updateDoc(doc(db, 'users', uid), { pushToken });
  } catch {
    // Sin projectId de EAS configurado, o dispositivo sin Play/App Store
    // services: nos degradamos a solo notificaciones locales.
  }
}

/** Envía una notificación push a través de la API de Expo (sin backend propio). */
export async function sendPushNotification(
  pushToken: string | undefined | null,
  title: string,
  body: string,
  /** Lo que se abre al tocarla (ver components/AbrirDesdeAviso.tsx). */
  data?: { abrir: 'notificaciones' }
): Promise<void> {
  if (!pushToken) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to: pushToken, title, body, ...(data ? { data } : {}) }),
    });
  } catch {
    // Si falla el envío (sin conexión, token inválido...) lo ignoramos:
    // la notificación es un extra, nunca debe romper la acción principal.
  }
}

/** Busca el push token de un usuario por su uid y le envía una notificación. */
export async function notifyUser(
  uid: string,
  title: string,
  body: string,
  data?: { abrir: 'notificaciones' }
): Promise<void> {
  const profile = await getUserProfile(uid);
  await sendPushNotification(profile?.pushToken, title, body, data);
}


const REST_END_ID = 'rest-timer-end';

/**
 * Programa una notificación local que suena cuando termina el descanso entre
 * series. Así la cuenta atrás "sigue viva" aunque el móvil se bloquee o la app
 * pase a segundo plano: el sistema avisa igualmente al llegar a cero. Si aún no
 * hay permiso de notificaciones, lo pide una vez. En web no está soportado.
 */
export async function scheduleRestEndNotification(seconds: number): Promise<void> {
  if (Platform.OS === 'web' || seconds <= 0) return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.status === 'granted';
    if (!granted && existing.status !== 'denied') {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === 'granted';
    }
    if (!granted) return;
    await Notifications.cancelScheduledNotificationAsync(REST_END_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: REST_END_ID,
      content: {
        title: t('¡Descanso terminado!'),
        body: t('A por la siguiente serie.'),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(seconds)),
        repeats: false,
      },
    });
  } catch {
    // No crítico: la cuenta atrás en pantalla sigue funcionando igualmente.
  }
}

export async function cancelRestEndNotification(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_END_ID);
  } catch {
    // Si no existía, no pasa nada.
  }
}

/*
 * EL EMOM CON EL MÓVIL BLOQUEADO (lib/emom.ts).
 *
 * En el móvil la app solo vibra, y con el móvil en el suelo una vibración no
 * se oye. Así que cada ronda que empieza es un aviso del sistema, con su
 * sonido: suena con la app abierta, en segundo plano y bloqueado. Se programan
 * al empezar o seguir, y se quitan todos al pausar o reiniciar.
 */
const EMOM_PREFIJO = 'emom-';
/** iOS guarda como mucho 64 avisos pendientes, y los demás avisos también cuentan. */
export const TOPE_AVISOS_EMOM = 40;

function esAvisoDelEmom(id: string | undefined): boolean {
  return !!id && id.startsWith(EMOM_PREFIJO);
}

export async function programarAvisosDelEmom(avisos: { enMs: number; titulo: string; cuerpo?: string }[]): Promise<void> {
  if (Platform.OS === 'web' || avisos.length === 0) return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.status === 'granted';
    if (!granted && existing.status !== 'denied') {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === 'granted';
    }
    if (!granted) return;
    await quitarAvisosDelEmom();
    await Promise.all(
      avisos.slice(0, TOPE_AVISOS_EMOM).map((a, i) =>
        Notifications.scheduleNotificationAsync({
          identifier: `${EMOM_PREFIJO}${i}`,
          content: { title: a.titulo, ...(a.cuerpo ? { body: a.cuerpo } : {}) },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: Math.max(1, Math.round(a.enMs / 1000)),
            repeats: false,
          },
        })
      )
    );
  } catch {
    // No crítico: con la app abierta el contador vibra igualmente.
  }
}

/** Quita las rondas que falten y las que ya sonaron y siguen en la lista. */
export async function quitarAvisosDelEmom(): Promise<void> {
  if (Platform.OS === 'web') return;
  const ids = Array.from({ length: TOPE_AVISOS_EMOM }, (_, i) => `${EMOM_PREFIJO}${i}`);
  await Promise.all(
    ids.flatMap((id) => [
      Notifications.cancelScheduledNotificationAsync(id).catch(() => {}),
      Notifications.dismissNotificationAsync(id).catch(() => {}),
    ])
  );
}

const WORKOUT_REMINDER_ID = 'daily-workout-reminder';

/**
 * Apaga el aviso diario a hora fija.
 *
 * Programarlo ya no se puede: avisaba todos los días a la misma hora
 * entrenara uno o no, y quien había entrenado a las siete recibía a las siete
 * y media un recordatorio para hacer lo que acababa de hacer. Lo que queda es
 * cancelarlo, para los móviles que aún lo tengan puesto de antes: sin esto
 * seguiría sonando cada día sin ningún interruptor en la app que lo callara.
 */
export async function cancelWorkoutReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(WORKOUT_REMINDER_ID);
  } catch {
    // Si no existía, no pasa nada.
  }
}

const OLVIDO_PREFIJO = 'entreno-olvidado-';

/**
 * Programa los avisos de "se te ha olvidado subir el entreno".
 *
 * Se borran los anteriores y se vuelven a poner enteros: es idempotente, así
 * que se puede llamar cada vez que el alumno abre la app sin acumular nada.
 *
 * Devuelve cuántos quedaron puestos (0 en web, sin permiso o sin días que
 * avisar), que es lo que permite comprobarlo desde fuera.
 */
export async function programarAvisosOlvido(
  routine: Routine | null,
  yaEntrenoHoy: boolean,
  desdeHora: number,
  ciclo?: ContextoDelCiclo,
  ahora = Date.now()
): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.status === 'granted';
    if (!granted) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === 'granted';
    }
    if (!granted) return 0;

    await cancelarAvisosOlvido();

    // El ancla y las pausas van hasta el final: sin ellas los avisos hablarían
    // de un día de ciclo que no es el que el alumno se va a encontrar.
    const pendientes = diasPendientes(
      routine,
      yaEntrenoHoy,
      ahora,
      DIAS_VISTA,
      ciclo
    );
    let puestos = 0;
    for (const { dia, nombre } of pendientes) {
      // El primer aviso del día va a la hora que el alumno eligió para su
      // recordatorio; antes de eso todavía no se le ha olvidado nada.
      for (const cuando of horasDeAviso(dia, desdeHora, ahora)) {
        if (puestos >= TOPE_AVISOS) return puestos;
        const { titulo, cuerpo } = textoDeAviso(puestos, nombre);
        await Notifications.scheduleNotificationAsync({
          identifier: `${OLVIDO_PREFIJO}${cuando}`,
          content: { title: t(titulo), body: t(cuerpo) },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(cuando),
          },
        });
        puestos++;
      }
    }
    return puestos;
  } catch {
    return 0;
  }
}

/**
 * Quita todos los avisos de olvido pendientes.
 *
 * Se llama al registrar un entreno: el aviso de las 20:00 no puede saltar si a
 * las 19:40 ya se ha subido la sesión. Se recorren los programados y se borran
 * los que llevan nuestro prefijo, para no tocar los demás recordatorios.
 */
export async function cancelarAvisosOlvido(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const puestos = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      puestos
        .filter((n) => n.identifier.startsWith(OLVIDO_PREFIJO))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // Si no había ninguno, no pasa nada.
  }
}

const GTG_PREFIJO = 'rutina-diaria-';

/**
 * Los avisos de la rutina de cada día (ver lib/avisosDiarios.ts).
 *
 * Se rehacen enteros cada vez: al abrir el inicio y al marcar algo. Así el de
 * las 18:00 dice lo que de verdad queda, y si a las 17:00 ya está todo hecho,
 * no suena. Devuelve cuántos quedaron puestos.
 */
export async function programarAvisosGtg(
  nombre: string,
  quedanHoy: number,
  total: number,
  ahora = Date.now()
): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.status === 'granted';
    if (!granted && existing.status !== 'denied') {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === 'granted';
    }
    if (!granted) return 0;
    await cancelarAvisosGtg();
    const avisos = avisosDelGtg(quedanHoy, ahora);
    for (const { cuando, esHoy } of avisos) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${GTG_PREFIJO}${cuando}`,
        content: {
          title: nombre,
          // Solo para ver (lib/modoDeEntreno.ts) no hay nada marcado: el
          // mismo recordatorio cada día, sin cuentas de lo que queda.
          body: !SE_APUNTA_EL_ENTRENO
            ? frase`Hoy toca: ${total} cosas cortas. Aún estás a tiempo.`
            : esHoy
            ? quedanHoy === 1
              ? t('Te queda 1. Un momento y está.')
              : frase`Te quedan ${quedanHoy} de ${total}. Una ahora, que son cortas.`
            : frase`Hoy toca: ${total} cosas cortas. Aún estás a tiempo.`,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(cuando),
        },
      });
    }
    return avisos.length;
  } catch {
    return 0;
  }
}

/** Quita los avisos de la rutina de cada día (apagados, o ya sin rutina). */
export async function cancelarAvisosGtg(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const puestos = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      puestos
        .filter((n) => n.identifier.startsWith(GTG_PREFIJO))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch {
    // Si no había ninguno, no pasa nada.
  }
}

const LLAMADA_PREFIJO = 'llamada-';

/**
 * El aviso de una llamada 1:1, una hora antes (lib/llamadas.ts).
 *
 * Es local, en el móvil del alumno: se programa al reservar y se quita al
 * cancelar. Sin él, una llamada reservada con dos semanas de antelación se
 * olvida, y el entrenador se queda llamando a alguien que no la espera.
 */
export async function programarAvisoDeLlamada(
  id: string,
  inicio: number,
  como: string,
  entreno = false
): Promise<void> {
  if (Platform.OS === 'web') return;
  const cuando = inicio - 60 * 60 * 1000;
  if (cuando <= Date.now()) return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.status === 'granted';
    if (!granted && existing.status !== 'denied') {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.status === 'granted';
    }
    if (!granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `${LLAMADA_PREFIJO}${id}`,
      content: {
        title: entreno ? t('Entrenamiento en directo con Luis en 1 hora') : t('Llamada con Luis en 1 hora'),
        body: t(como),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(cuando) },
    });
  } catch {
    // Sin aviso, la llamada sigue reservada y en su pantalla.
  }
}

export async function cancelarAvisoDeLlamada(id: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(`${LLAMADA_PREFIJO}${id}`).catch(() => {});
}

const GRUPAL_PREFIJO = 'grupal-';

/**
 * Los avisos de las llamadas grupales en el móvil del alumno
 * (lib/llamadaGrupal.ts, `avisosDeGrupal`): el día que empieza a tenerla
 * fijada y una hora antes.
 *
 * Se rehacen enteros cada vez que abre el inicio: así una llamada que el
 * entrenador cambia de hora o cancela no deja un aviso viejo programado.
 * No pide permiso (ya lo piden los recordatorios del entreno): sin él, la
 * llamada sigue fijada en su inicio.
 */
export async function programarAvisosDeGrupales(lista: LlamadaGrupal[], ahora = Date.now()): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return 0;
    const puestos = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      puestos
        .filter((n) => n.identifier.startsWith(GRUPAL_PREFIJO))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
    let n = 0;
    for (const l of lista) {
      for (const aviso of avisosDeGrupal(l, ahora)) {
        await Notifications.scheduleNotificationAsync({
          identifier: `${GRUPAL_PREFIJO}${l.id}-${aviso.tipo}`,
          content:
            aviso.tipo === 'fijada'
              ? {
                  title: frase`Llamada grupal: ${l.titulo}`,
                  body: frase`${diaLargo(l.inicio)} a las ${horaCorta(l.inicio)}. La tienes fijada en tu inicio.`,
                  data: { abrir: 'notificaciones' },
                }
              : {
                  title: t('Llamada grupal en 1 hora'),
                  body: l.titulo,
                  data: { abrir: 'notificaciones' },
                },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(aviso.cuando) },
        });
        n++;
      }
    }
    return n;
  } catch {
    return 0;
  }
}
