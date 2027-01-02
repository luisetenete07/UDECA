import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './auth-context';
import { claveDelDia } from './diasHechos';
import { marcarDiaHecho } from './firestore/users';

/**
 * MARCAR EL DÍA, CON O SIN COBERTURA.
 *
 * Un gimnasio en un sótano es lo normal. Lo que se marca se ve al momento, se
 * apunta en el móvil y se sube detrás; si no hay red, se sube la próxima vez
 * que se abra la app. Hasta que la cuenta lo tiene, manda lo del móvil.
 */
type Pendientes = Record<string, boolean>;

const clave = (uid: string) => `sense-dias-pendientes-${uid}`;
const NADA: Pendientes = {};
const memoria = new Map<string, Pendientes>();
const oyentes = new Set<() => void>();
let subiendo = false;

const deLaMemoria = (uid?: string): Pendientes => (uid ? memoria.get(uid) ?? NADA : NADA);

function poner(uid: string, lista: Pendientes) {
  memoria.set(uid, lista);
  oyentes.forEach((o) => o());
  const guardar = Object.keys(lista).length === 0
    ? AsyncStorage.removeItem(clave(uid))
    : AsyncStorage.setItem(clave(uid), JSON.stringify(lista));
  guardar.catch(() => {});
}

/** Lo que quedó por subir de otra vez. Lo marcado en esta sesión manda. */
async function recuperar(uid: string) {
  if (memoria.has(uid)) return;
  const v = await AsyncStorage.getItem(clave(uid)).catch(() => null);
  if (memoria.has(uid)) return;
  memoria.set(uid, v ? (JSON.parse(v) as Pendientes) : {});
  oyentes.forEach((o) => o());
}

async function subir(uid: string, refrescar: () => Promise<unknown>) {
  await recuperar(uid);
  if (subiendo) return;
  subiendo = true;
  try {
    while (Object.keys(deLaMemoria(uid)).length > 0) {
      const lista = deLaMemoria(uid);
      for (const [dia, hecho] of Object.entries(lista)) await marcarDiaHecho(uid, dia, hecho);
      // Primero se lee la ficha y luego se olvida lo del móvil: al revés, el
      // día desaparecería de la semana un momento.
      await refrescar();
      const queda = { ...deLaMemoria(uid) };
      for (const [dia, hecho] of Object.entries(lista)) if (queda[dia] === hecho) delete queda[dia];
      poner(uid, queda);
    }
  } finally {
    subiendo = false;
  }
}

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};

/** Los días entrenados, contando lo marcado que aún no ha subido. */
export function useDiasHechos(): string[] {
  const { profile, refreshProfile } = useAuth();
  const uid = profile?.uid;
  const guardados = profile?.diasHechos;
  const sueltos = useSyncExternalStore(suscribir, () => deLaMemoria(uid), () => NADA);

  useEffect(() => {
    if (uid) subir(uid, refreshProfile).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  return useMemo(() => {
    const dias = new Set(guardados ?? []);
    for (const [dia, hecho] of Object.entries(sueltos)) {
      if (hecho) dias.add(dia);
      else dias.delete(dia);
    }
    return [...dias].sort();
  }, [guardados, sueltos]);
}

/** Marcar (o desmarcar) un día como entrenado. Sin fecha, hoy. */
export function useMarcarDia() {
  const { profile, refreshProfile } = useAuth();
  const uid = profile?.uid;
  return useCallback(
    (hecho: boolean, ts: number = Date.now()) => {
      if (!uid) return;
      poner(uid, { ...deLaMemoria(uid), [claveDelDia(ts)]: hecho });
      subir(uid, refreshProfile).catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid]
  );
}
