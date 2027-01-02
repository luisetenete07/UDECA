import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { bloquesDelDia, claveDelEntreno, conVuelta, type SeriesHechas } from './entrenoDelDia';
import { inicioDelDia } from './fechas';
import type { Bloque } from './superserie';
import type { RoutineDay } from './types';

/** Lo que hay guardado de hoy en ese día del plan (para la portada). */
export function leerSeriesDeHoy(dayId: string): Promise<SeriesHechas> {
  return AsyncStorage.getItem(claveDelEntreno(dayId, inicioDelDia(Date.now())))
    .then((v) => (v ? (JSON.parse(v) as SeriesHechas) : {}))
    .catch(() => ({}));
}

/**
 * Las series que lleva hoy en ese día del plan, guardadas en el móvil.
 *
 * Se recuerda en qué orden se tocaron: "deshacer" quita la última de verdad,
 * aunque al terminarla la pantalla ya haya pasado al siguiente ejercicio.
 */
export function useSeriesDeHoy(day: RoutineDay | null) {
  const clave = day ? claveDelEntreno(day.id, inicioDelDia(Date.now())) : null;
  const [hechas, setHechas] = useState<SeriesHechas>({});
  /** `false` hasta haber leído lo guardado: no se pinta "serie 1" para luego saltar a la 3. */
  const [listas, setListas] = useState(false);
  const orden = useRef<number[]>([]);
  const ejercicios = day?.exercises;

  useEffect(() => {
    let vivo = true;
    setHechas({});
    setListas(false);
    orden.current = [];
    if (!clave) return;
    AsyncStorage.getItem(clave)
      .then((v) => {
        if (vivo && v) setHechas(JSON.parse(v) as SeriesHechas);
      })
      .catch(() => {})
      .finally(() => {
        if (vivo) setListas(true);
      });
    return () => {
      vivo = false;
    };
  }, [clave]);

  const guardar = useCallback(
    (nuevas: SeriesHechas) => {
      setHechas(nuevas);
      if (clave) AsyncStorage.setItem(clave, JSON.stringify(nuevas)).catch(() => {});
      return nuevas;
    },
    [clave]
  );

  /** Una vuelta más en ese bloque. Devuelve cómo queda. */
  const sumar = (b: Bloque): SeriesHechas => {
    orden.current.push(b.inicio);
    return guardar(conVuelta(ejercicios ?? [], hechas, b, 1));
  };

  /** Quita la última que se tocó; si se ha vuelto a entrar, la del bloque que se ve. */
  const deshacer = (visible: Bloque | null): Bloque | null => {
    const inicio = orden.current.pop();
    const b = inicio === undefined ? visible : bloquesDelDia(ejercicios ?? []).find((x) => x.inicio === inicio) ?? visible;
    if (!b) return null;
    guardar(conVuelta(ejercicios ?? [], hechas, b, -1));
    return b;
  };

  return { hechas, listas, sumar, deshacer };
}
