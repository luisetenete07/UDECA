import { bloqueDe, descansoDelBloque, esSuperserie, type Bloque } from './superserie';
import { t } from './idioma';
import { isDualMeasure, isHoldMeasure, type ExerciseMeasure, type RoutineExercise } from './types';

/**
 * POR DÓNDE VA EL ENTRENO DE HOY.
 *
 * Lo que eligió Luis: el ejercicio de ahora en grande con un solo botón
 * ("Serie hecha · descansa 2:00"), los demás debajo en una línea, y al
 * terminar sus series pasa solo al siguiente. Aquí está lo que decide eso;
 * pintarlo es de app/(client)/workout.tsx.
 *
 * Solo se cuentan series. Nada de repeticiones ni de kilos: lo que se quiera
 * guardar es una marca (lib/apuntarMarca.ts). Va en el móvil y por día, así
 * que salir de la pantalla no lo borra y mañana empieza de cero.
 *
 * LA SUPERSERIE CUENTA POR VUELTAS: se hace una de cada y se descansa, así que
 * un toque es una vuelta para todo el bloque. Si un ejercicio lleva menos
 * series que los demás, se queda en las suyas y deja de contar.
 */

/** Series hechas de cada ejercicio del día. */
export type SeriesHechas = Record<string, number>;

/** Con qué se guardan las series de un ejercicio del día. */
export function claveDeSerie(ex: Pick<RoutineExercise, 'id' | 'exerciseId'>, i: number): string {
  return ex.id ?? `${i}-${ex.exerciseId}`;
}

/** Dónde se guarda en el móvil lo de ese día del plan, ese día del calendario. */
export function claveDelEntreno(dayId: string, inicioDeHoy: number): string {
  return `mastery-series-${dayId}-${inicioDeHoy}`;
}

export function seriesDe(ex: Pick<RoutineExercise, 'sets'>): number {
  return Math.max(1, Math.round(ex.sets || 1));
}

/** El día partido en bloques: un ejercicio suelto, o los de una superserie. */
export function bloquesDelDia(ejercicios: RoutineExercise[]): Bloque[] {
  const bloques: Bloque[] = [];
  for (let k = 0; k < ejercicios.length; k = bloques[bloques.length - 1].fin + 1) {
    bloques.push(bloqueDe(ejercicios, k));
  }
  return bloques;
}

const indices = (b: Bloque) => Array.from({ length: b.fin - b.inicio + 1 }, (_, k) => b.inicio + k);

/** Las vueltas del bloque (en un ejercicio suelto, sus series). */
export function vueltasDe(ejercicios: RoutineExercise[], b: Bloque): number {
  return Math.max(...indices(b).map((i) => seriesDe(ejercicios[i])));
}

/** Cuántas lleva. */
export function vueltasHechas(ejercicios: RoutineExercise[], hechas: SeriesHechas, b: Bloque): number {
  const n = Math.max(...indices(b).map((i) => hechas[claveDeSerie(ejercicios[i], i)] ?? 0));
  return Math.min(n, vueltasDe(ejercicios, b));
}

export function bloqueTerminado(ejercicios: RoutineExercise[], hechas: SeriesHechas, b: Bloque): boolean {
  return vueltasHechas(ejercicios, hechas, b) >= vueltasDe(ejercicios, b);
}

export function diaTerminado(ejercicios: RoutineExercise[], hechas: SeriesHechas): boolean {
  return ejercicios.length > 0 && bloquesDelDia(ejercicios).every((b) => bloqueTerminado(ejercicios, hechas, b));
}

/** Con una vuelta más (o una menos) en ese bloque. */
export function conVuelta(
  ejercicios: RoutineExercise[],
  hechas: SeriesHechas,
  b: Bloque,
  delta: 1 | -1
): SeriesHechas {
  const vueltas = Math.min(
    vueltasDe(ejercicios, b),
    Math.max(0, vueltasHechas(ejercicios, hechas, b) + delta)
  );
  const nuevas = { ...hechas };
  for (const i of indices(b)) nuevas[claveDeSerie(ejercicios[i], i)] = Math.min(seriesDe(ejercicios[i]), vueltas);
  return nuevas;
}

/**
 * El bloque que toca: el primero sin terminar a partir de `desde` (el último
 * en el que estuvo) y, si detrás no queda ninguno, el primero que se dejó.
 * Null si ya está todo.
 */
export function bloqueQueToca(ejercicios: RoutineExercise[], hechas: SeriesHechas, desde = 0): Bloque | null {
  const faltan = bloquesDelDia(ejercicios).filter((b) => !bloqueTerminado(ejercicios, hechas, b));
  return faltan.find((b) => b.fin >= desde) ?? faltan[0] ?? null;
}

/** Series hechas y totales del día, para decir por dónde va. */
export function cuentaDelDia(ejercicios: RoutineExercise[], hechas: SeriesHechas): { hechas: number; total: number } {
  const bloques = bloquesDelDia(ejercicios);
  return {
    hechas: bloques.reduce((n, b) => n + vueltasHechas(ejercicios, hechas, b), 0),
    total: bloques.reduce((n, b) => n + vueltasDe(ejercicios, b), 0),
  };
}

/**
 * Lo que se descansa después de esa vuelta.
 *
 * Entre vueltas del mismo bloque, lo que puso Luis en él. Al acabar la última,
 * el descanso ya es para llegar al SIGUIENTE, y manda el del siguiente (si no
 * tiene, el de siempre). Después de la última del día, nada: se ha acabado.
 */
export function descansoTrasVuelta(
  ejercicios: RoutineExercise[],
  b: Bloque,
  siguiente: Bloque | null
): number {
  if (!siguiente) return 0;
  if (siguiente.inicio !== b.inicio) {
    const suyo = descansoDelBloque(ejercicios, siguiente);
    if (suyo > 0) return suyo;
  }
  return descansoDelBloque(ejercicios, b);
}

/** A1, A2… dentro de una superserie. Null en un ejercicio suelto. */
export function letraDe(ejercicios: RoutineExercise[], i: number): string | null {
  const b = bloqueDe(ejercicios, i);
  if (!esSuperserie(b)) return null;
  const orden = bloquesDelDia(ejercicios).filter(esSuperserie).findIndex((x) => x.inicio === b.inicio);
  return `${String.fromCharCode(65 + orden)}${i - b.inicio + 1}`;
}

/** 90 → "1:30", 45 → "45 s". */
export function textoCorto(segundos: number): string {
  if (segundos < 60) return `${segundos} s`;
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
}

/**
 * La cifra de cada serie, para leerla desde el suelo: el número solo, enorme,
 * y la unidad aparte y en pequeño. "Máx" o "AMRAP" van tal cual.
 */
export function cifraGrande(
  ex: Pick<RoutineExercise, 'reps' | 'seconds' | 'side2'>,
  medida?: ExerciseMeasure
): { cifra: string; unidad: string } {
  const reps = ex.reps?.trim() ?? '';
  const segundos = ex.seconds?.trim() ?? '';
  const lados = isDualMeasure(medida);
  const otro = lados && ex.side2?.trim() ? ` + ${ex.side2.trim()}` : '';
  const conNumero = (v: string) => /\d/.test(v);
  if (medida === 'combo' && reps && segundos) {
    return { cifra: `${reps} + ${segundos}`, unidad: t('repeticiones + segundos') };
  }
  const aguante = isHoldMeasure(medida) || (medida === 'combo' && !reps);
  const v = (aguante ? segundos || reps : reps) || '—';
  if (!conNumero(v)) return { cifra: v, unidad: '' };
  if (aguante) return { cifra: v + otro, unidad: lados ? t('segundos por lado') : t('segundos') };
  return {
    cifra: v + otro,
    unidad: lados ? t('repeticiones por lado') : v === '1' ? t('repetición') : t('repeticiones'),
  };
}

/** "6 repeticiones", "30 segundos", "Máx". */
export function cifraSeguida(ex: Pick<RoutineExercise, 'reps' | 'seconds' | 'side2'>, medida?: ExerciseMeasure): string {
  const { cifra, unidad } = cifraGrande(ex, medida);
  return unidad ? `${cifra} ${unidad}` : cifra;
}
