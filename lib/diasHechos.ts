import { inicioDelDia, masDias } from './fechas';

/**
 * LOS DÍAS QUE HA ENTRENADO, Y NADA MÁS.
 *
 * Al hacer la última serie el día se marca solo en la semana del alumno: lo
 * pidió Luis así, sin preguntar nada al acabar (ni esfuerzo, ni notas, ni
 * resumen). Se guarda en su propia ficha (`diasHechos`), una fecha por día, y
 * así la semana se ve igual en el móvil y en el ordenador.
 *
 * LA FECHA VA ESCRITA ("2027-01-04"), NO EN MILISEGUNDOS. Es el día del
 * calendario de quien entrena: guardado como instante, a quien viaja se le
 * movería el entreno al día de antes.
 */

/** "2027-01-04", con la fecha del propio móvil. */
export function claveDelDia(ts: number | Date): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function estaHecho(dias: string[] | undefined, ts: number | Date = Date.now()): boolean {
  return !!dias?.includes(claveDelDia(ts));
}

/** Cómo sale cada día de la semana: lo hecho, lo que toca y dónde está hoy. */
export interface DiaDeLaSemana {
  ts: number;
  hecho: boolean;
  /** Ese día le toca entrenar según su plan. */
  toca: boolean;
  esHoy: boolean;
  pasado: boolean;
}

/** Los siete días desde `lunes`. `tocaEl` dice si ese día hay que entrenar. */
export function semanaDe(
  lunes: number,
  dias: string[] | undefined,
  tocaEl: (ts: number) => boolean,
  ahora = Date.now()
): DiaDeLaSemana[] {
  const hoy = inicioDelDia(ahora);
  return Array.from({ length: 7 }, (_, i) => {
    const ts = masDias(lunes, i);
    return { ts, hecho: estaHecho(dias, ts), toca: tocaEl(ts), esHoy: ts === hoy, pasado: ts < hoy };
  });
}
