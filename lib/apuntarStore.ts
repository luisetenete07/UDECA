import { useSyncExternalStore } from 'react';

/**
 * La hoja de "+": qué tiene abierto. Vive fuera de las pantallas porque se
 * abre desde cualquiera (el menú, la línea del próximo objetivo, los primeros
 * pasos) y se pinta una sola vez, en el marco del alumno o en el de Luis, que
 * tiene la suya (components/ApuntarDelCoach.tsx): en cada cuenta solo hay una.
 */
export type PasoDeApuntar = 'menu' | 'marca' | 'peso' | 'objetivos' | 'rutina' | 'tarea';

interface Estado {
  paso: PasoDeApuntar | null;
  /** Sube cada vez que se guarda algo: Progreso lo mira para recargar. */
  guardado: number;
}

let estado: Estado = { paso: null, guardado: 0 };
const oyentes = new Set<() => void>();

function poner(nuevo: Partial<Estado>) {
  estado = { ...estado, ...nuevo };
  oyentes.forEach((o) => o());
}

export function abrirApuntar(paso: PasoDeApuntar = 'menu') {
  poner({ paso });
}

export function cerrarApuntar() {
  if (estado.paso) poner({ paso: null });
}

export function avisarDeGuardado() {
  poner({ guardado: estado.guardado + 1 });
}

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};

export function useApuntar(): Estado {
  return useSyncExternalStore(suscribir, () => estado, () => estado);
}
