import { useSyncExternalStore } from 'react';

/**
 * Estado GLOBAL del descanso.
 *
 * Vive fuera de las pantallas para que la cuenta atrás no se pare ni se
 * reinicie al cambiar de sección. Se pinta encima de todo
 * (components/GlobalRestTimer.tsx): a pantalla completa, o encogido en una
 * barra si se quiere mirar otra cosa mientras.
 *
 * Por eso la hora a la que acaba está AQUÍ y no dentro del componente: al
 * encogerlo se desmonta una vista y se monta la otra, y las dos tienen que
 * contar lo mismo.
 */
export interface ActiveRest {
  /** Identificador único del descanso (cambia con cada descanso nuevo). */
  id: number;
  /** Duración total, para la barra (crece con "+15 s"). */
  seconds: number;
  title?: string;
  /** Momento absoluto (ms) en que termina. */
  endsAt: number;
  /** Lo que viene al acabar: se lee mientras se descansa. */
  despues?: LoQueViene;
  /** A pantalla completa, o encogido abajo. */
  grande: boolean;
}

export interface LoQueViene {
  /** "Dominadas lastradas". */
  nombre: string;
  /** "Serie 3 de 5 · 6 repeticiones". */
  detalle?: string;
}

let current: ActiveRest | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function startRest(seconds: number, title?: string, despues?: LoQueViene) {
  current = { id: nextId++, seconds, title, despues, grande: true, endsAt: Date.now() + seconds * 1000 };
  emit();
}

/** Más descanso (o menos, con un número negativo) sobre el que ya corre. */
export function alargarDescanso(extra: number) {
  if (!current) return;
  current = {
    ...current,
    seconds: Math.max(1, current.seconds + extra),
    endsAt: Math.max(Date.now(), current.endsAt + extra * 1000),
  };
  emit();
}

/** Encogerlo (para mirar otra cosa) o volver a ponerlo a pantalla completa. */
export function verDescansoEnGrande(grande: boolean) {
  if (!current || current.grande === grande) return;
  current = { ...current, grande };
  emit();
}

export function stopRest() {
  if (!current) return;
  current = null;
  emit();
}

/** Para un descanso concreto: si ya ha empezado otro, no lo toca. */
export function stopRestSiEs(id: number) {
  if (current?.id === id) stopRest();
}

export function getRest(): ActiveRest | null {
  return current;
}

/** Segundos que quedan del descanso, contra el reloj real. */
export function restantes(rest: ActiveRest, ahora = Date.now()): number {
  return Math.max(0, Math.round((rest.endsAt - ahora) / 1000));
}

/** Hook: se re-renderiza cuando empieza, cambia o termina un descanso. */
export function useActiveRest(): ActiveRest | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getRest,
    getRest
  );
}
