import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { avisosSinVer, type AvisoDelPlan } from './avisosDelPlan';
import { getAvisosDelAlumno } from './firestore/avisos';
import { getLlamadasGrupales } from './firestore/llamadasGrupales';
import { grupalesSinVer, type LlamadaGrupal } from './llamadaGrupal';
import type { UserProfile } from './types';

/**
 * Cuántas cosas de Luis no ha visto: los cambios del plan y las llamadas
 * grupales que le han llegado. Es el número de la pestaña "Luis".
 *
 * Se mira al entrar y al volver a la app. Si falla, sale sin número: un cero
 * falso molesta menos que un error.
 */
export function useCosasSinVer(profile: UserProfile | null): number {
  const [datos, setDatos] = useState<{ avisos: AvisoDelPlan[]; grupales: LlamadaGrupal[] }>({ avisos: [], grupales: [] });
  const uid = profile?.role === 'client' ? profile.uid : undefined;
  const trainerId = profile?.trainerId;

  useEffect(() => {
    if (!uid || !trainerId) return;
    let vivo = true;
    const mirar = () =>
      Promise.all([
        getAvisosDelAlumno(uid).catch(() => []),
        getLlamadasGrupales(trainerId, Date.now() - 6 * 3600_000).catch(() => []),
      ]).then(([avisos, grupales]) => {
        if (vivo) setDatos({ avisos, grupales });
      });
    mirar();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') mirar();
    });
    return () => {
      vivo = false;
      sub.remove();
    };
  }, [uid, trainerId]);

  return avisosSinVer(datos.avisos, profile?.avisosVistos) + grupalesSinVer(datos.grupales, profile?.avisosVistos);
}
