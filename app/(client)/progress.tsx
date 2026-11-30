import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { ExerciseHistory } from '../../components/ExerciseHistory';
import { CardsSkeleton } from '../../components/Skeleton';
import { ScreenContainer } from '../../components/ScreenContainer';
import { PanelDeNutricion } from '../../components/PanelDeNutricion';
import { buildClientReportHtml } from '../../lib/report';
import { printReportHtml } from '../../lib/printReport';
import { useAuth } from '../../lib/auth-context';
import { showToast } from '../../components/Toast';
import { ProgressMatrix } from '../../components/ProgressMatrix';
import { ObjetivosDeCiclo } from '../../components/ObjetivosDeCiclo';
import { getCyclesForClientSelf } from '../../lib/firestore/cycles';
import { getActiveRoutineForClient } from '../../lib/firestore/routines';
import { getWeightLogsForClient } from '../../lib/firestore/weightLogs';
import { getCached, setCached } from '../../lib/screenCache';
import { getWorkoutLogsForClient } from '../../lib/firestore/workoutLogs';
import { getExerciseLibrary } from '../../lib/firestore/exercises';
import { listExercisesInLogs } from '../../lib/stats';
import { Segmented } from '../../components/Segmented';
import { Chip, ChipRow } from '../../components/Chip';
import { fonts, colors, radius, spacing, tabularNums, typography } from '../../lib/theme';
import type { Routine, WeightLog, WorkoutLog } from '../../lib/types';

/*
 * Las dos vistas del progreso: Entrenos y Nutrición.
 *
 * "Ejercicios" era una tercera pestaña y ahora vive dentro de Entrenos, justo
 * debajo de "Tu progreso completo": la tabla dice cómo va todo de un vistazo y,
 * debajo, cada ejercicio por separado. Dos pestañas para lo mismo obligaban a
 * ir y venir.
 *
 * Fuera también, por decisión de Luis, la lista de entrenos del mes y de los
 * meses anteriores (con sus series una a una) y el volumen del bloque: lo que
 * se viene a ver aquí son las marcas.
 */
type Tab = 'workouts' | 'nutrition';

interface ProgressData {
  weightLogs: WeightLog[];
  workoutLogs: WorkoutLog[];
}

export default function ProgressScreen() {
  const { profile } = useAuth();
  // Se puede llegar pidiendo una pestaña concreta: el peso del inicio abre
  // directamente la de Nutrición, que si no habría que buscarla a mano.
  const { tab: tabPedida } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(tabPedida === 'nutricion' ? 'nutrition' : 'workouts');
  useEffect(() => {
    if (tabPedida === 'nutricion') setTab('nutrition');
  }, [tabPedida]);
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  // Pinta al instante lo último conocido (caché de sesión) y refresca detrás.
  const cacheKey = `progress-${profile?.uid ?? ''}`;
  const cached = getCached<ProgressData>(cacheKey);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>(cached?.weightLogs ?? []);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(cached?.workoutLogs ?? []);
  const [measureByExercise, setMeasureByExercise] = useState<Record<string, string>>({});
  const [muscleByExercise, setMuscleByExercise] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(cached === undefined);
  const [refreshing, setRefreshing] = useState(false);

  const [generatingReport, setGeneratingReport] = useState(false);
  // El atleta es su propio entrenador: puede elegir qué ejercicios sigue. El
  // alumno de un coach solo mira: su tabla la decide quien le entrena.
  const [planExercises, setPlanExercises] = useState<{ id: string; name: string }[]>([]);
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [cycles, setCycles] = useState<import('../../lib/types').TrainingCycle[]>([]);
  // Lo que la tabla está enseñando ahora mismo, para que el PDF salga igual.
  const [matrixView, setMatrixView] = useState<{ weeks: number; exerciseIds: string[] }>({
    weeks: 8,
    exerciseIds: [],
  });


  /**
   * Categoría de cada ejercicio. Manda la biblioteca del entrenador, y el plan
   * rellena los huecos: el atleta escribe los nombres de sus ejercicios a mano,
   * así que la única categoría que existe para ellos es la que él eligió al
   * montar el plan. Sin esta mezcla, sus gráficas por grupo salían vacías.
   */
  const gruposDeEjercicio = useMemo(() => {
    const mapa: Record<string, string> = {};
    for (const day of activeRoutine?.days ?? []) {
      for (const ex of day.exercises) {
        if (ex.muscleGroup) mapa[ex.exerciseId] = ex.muscleGroup;
      }
    }
    return { ...mapa, ...muscleByExercise };
  }, [activeRoutine, muscleByExercise]);

  /*
   * Igual que en el panel de nutrición: esto dependía del objeto `profile`
   * entero, que es nuevo cada vez que se relee la cuenta. Como `load` va dentro
   * de `useFocusEffect`, guardar cualquier cosa que releyera el perfil recargaba
   * también toda esta pantalla —entrenos, plan, ciclos y biblioteca— por debajo.
   * De quién se carga es lo único que hace falta.
   */
  const uid = profile?.uid;
  const trainerId = profile?.trainerId;

  const load = useCallback(async () => {
    if (!uid) return;
    const [weightData, workoutData] = await Promise.all([
      getWeightLogsForClient(uid),
      getWorkoutLogsForClient(uid),
    ]);
    setWeightLogs(weightData);
    setWorkoutLogs(workoutData);
    // Ejercicios del plan activo: solo se usan si esta cuenta puede elegir qué
    // sigue en su tabla (el atleta), pero se cargan siempre porque el plan ya
    // se consulta aquí y no cuesta nada.
    getActiveRoutineForClient(uid, trainerId ?? uid)
      .then((rutina) => {
        setActiveRoutine(rutina ?? null);
        const vistos = new Map<string, string>();
        for (const day of rutina?.days ?? []) {
          for (const ex of day.exercises) {
            if (!vistos.has(ex.exerciseId)) vistos.set(ex.exerciseId, ex.name);
          }
        }
        setPlanExercises([...vistos.entries()].map(([exId, name]) => ({ id: exId, name })));
      })
      .catch(() => {});
    // Ciclos: si el entrenador planifica por bloques, el reparto se mide sobre
    // el bloque en curso y no sobre las últimas cuatro semanas sueltas.
    getCyclesForClientSelf(uid)
      .then(setCycles)
      .catch(() => {});
    setCached(cacheKey, {
      weightLogs: weightData,
      workoutLogs: workoutData,
    } satisfies ProgressData);
    // Medida actual de cada ejercicio (reps/segundos) desde la biblioteca del
    // coach, para mostrar bien los isométricos aunque el registro sea antiguo.
    // El atleta es su propio entrenador, así que su biblioteca es la suya: sin
    // este respaldo se quedaba sin mapa muscular ni marcas en el informe.
    getExerciseLibrary(trainerId ?? uid)
      .then((library) => {
        const mmap: Record<string, string> = {};
        const gmap: Record<string, string> = {};
        for (const ex of library) {
          mmap[ex.id] = ex.measure ?? 'reps';
          gmap[ex.id] = ex.muscleGroup;
        }
        setMeasureByExercise(mmap);
        setMuscleByExercise(gmap);
      })
      .catch(() => {});
    setLoading(false);
    setRefreshing(false);
  }, [uid, trainerId, cacheKey]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Exportar a PDF es OPCIONAL: la tabla se consulta dentro de la app. El
  // informe sale con lo que se está viendo: mismas semanas, mismos ejercicios.
  const handleExportPdf = async () => {
    if (!profile || workoutLogs.length === 0) return;
    setGeneratingReport(true);
    try {
      await printReportHtml(
        buildClientReportHtml({
          client: profile,
          routine: activeRoutine,
          weightLogs,
          workoutLogs,
          muscleByExercise: gruposDeEjercicio,
          measureByExercise,
          exerciseIds: matrixView.exerciseIds,
          weeks: matrixView.weeks,
        }),
        `informe-${profile.name}`
      );
    } catch {
      showToast('No se pudo exportar el PDF');
    } finally {
      setGeneratingReport(false);
    }
  };

  // Agregaciones pesadas del historial. Van memorizadas y ANTES del retorno
  // de carga (el orden de hooks debe ser constante): esta pantalla tiene
  // campos de texto, así que sin esto cada tecla recorrería otra vez todos los
  // entrenamientos.
  const exercisesInLogs = useMemo(() => listExercisesInLogs(workoutLogs), [workoutLogs]);
  const selExerciseId = selectedExerciseId ?? exercisesInLogs[0]?.exerciseId ?? null;

  // El bloque en curso, si el entrenador planifica: sus objetivos van arriba.
  const bloqueActual = useMemo(() => {
    const ahora = Date.now();
    const enCurso = cycles.filter(
      (c) => (c.startDate ?? 0) <= ahora && (c.endDate ?? Number.MAX_SAFE_INTEGER) >= ahora
    );
    return enCurso.find((c) => c.level === 'meso') ?? enCurso.find((c) => c.level === 'macro') ?? null;
  }, [cycles]);

  if (loading) {
    return (
      <ScreenContainer>
        <CardsSkeleton tarjetas={3} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <Text style={styles.title}>Mi progreso</Text>

      <Segmented
        opciones={[
          { valor: 'workouts' as const, texto: 'Entrenos', icono: 'barbell-outline' },
          { valor: 'nutrition' as const, texto: 'Nutrición', icono: 'nutrition-outline' },
        ]}
        valor={tab}
        onChange={setTab}
      />

      {tab === 'workouts' ? (
        workoutLogs.length === 0 ? (
          <>
          <Card style={styles.section}>
            <EmptyState
              icon="barbell-outline"
              title="Aún no hay entrenamientos"
              subtitle="Apunta una marca desde Entreno y aquí verás tu progreso, semana a semana."
            />
          </Card>
          </>
        ) : (
          <>
            {/* LO QUE SE PERSIGUE, lo primero.
                Es lo único de esta pantalla que mira hacia delante: el resto
                cuenta lo que ya pasó. Y aquí es donde se viene a ver si uno se
                está acercando, así que va antes que nada.

                Solo de lectura: los pone el entrenador (o el atleta en su
                propio plan). Un objetivo que el alumno puede cambiarse a sí
                mismo cuando se le hace cuesta arriba deja de ser un objetivo. */}
            {bloqueActual?.objetivos?.length ? (
              <Card style={styles.section}>
                <ObjetivosDeCiclo objetivos={bloqueActual.objetivos} logs={workoutLogs} paraMi />
              </Card>
            ) : null}

            {/*
              FUERA "DÍAS QUE HAS ENTRENADO". Dividía los días entrenados entre
              TODOS los días del calendario: con un plan de 3 días por semana,
              un 43 % era cumplirlo perfecto y se leía como suspenso. La
              constancia de la semana ya está en el anillo del inicio, contra
              lo que pide su plan.
            */}

            {/* TU PROGRESO COMPLETO, ABIERTO. Es de lo más importante de la
                pantalla: la tabla de marcas, semana a semana, la misma que ve
                Luis. Antes estaba detrás de una fila que abría otra pantalla;
                ahora se lee aquí mismo, sin tocar nada. Debajo, el PDF. */}
            <Card style={styles.section}>
              <View style={styles.completoCab}>
                <Ionicons name="grid-outline" size={18} color={colors.primary} />
                <Text style={styles.completoTitulo}>Tu progreso completo</Text>
              </View>
              <Text style={styles.completoPista}>La misma tabla que ve Luis.</Text>
              {profile ? (
                <ProgressMatrix
                  logs={workoutLogs}
                  clientId={profile.uid}
                  // La tabla la decide quien le entrena, no el alumno: las reglas
                  // de Firestore lo imponen igualmente.
                  planExercises={planExercises}
                  onViewChange={setMatrixView}
                />
              ) : null}

              <Button
                title="Exportar a PDF"
                variant="secondary"
                onPress={handleExportPdf}
                loading={generatingReport}
                style={{ marginTop: spacing.lg }}
              />
            </Card>

            {/* EJERCICIOS, debajo de la tabla: antes eran una pestaña aparte.
                Cada ejercicio con su gráfica de marcas (la mejor de cada día
                que se apuntó). */}
            <Card style={styles.section}>
              <View style={styles.completoCab}>
                <Ionicons name="trending-up-outline" size={18} color={colors.primary} />
                <Text style={styles.completoTitulo}>Ejercicios</Text>
              </View>
              <Text style={styles.completoPista}>Elige uno para ver cómo mejora.</Text>
              {exercisesInLogs.length === 0 ? (
                <Text style={styles.completoPista}>Aún no hay marcas por ejercicio.</Text>
              ) : (
                <>
                  {/* Todos a la vista, en varias líneas: en una fila que se
                      deslizaba de lado solo se veían los primeros y parecía
                      que faltaban (igual que al apuntar una marca). */}
                  <ChipRow>
                    {exercisesInLogs.map((ex) => (
                      <Chip
                        key={ex.exerciseId}
                        texto={ex.name}
                        activo={selExerciseId === ex.exerciseId}
                        onPress={() => setSelectedExerciseId(ex.exerciseId)}
                      />
                    ))}
                  </ChipRow>
                  {selExerciseId ? (
                    <ExerciseHistory
                      logs={workoutLogs}
                      exerciseId={selExerciseId}
                      measureByExercise={measureByExercise}
                    />
                  ) : null}
                </>
              )}
            </Card>
          </>
        )
      ) : null}

      {/* La nutrición ENTERA: el peso, los macros, las comidas, las
          libretas del coach y las fotos. Era una pestaña propia de la app y
          ahora vive aquí, porque es aquí donde se lee junto a los entrenos:
          lo que come y lo que pesa alguien explica la mitad de lo que le pasa
          entrenando. */}
      {tab === 'nutrition' ? (
        <PanelDeNutricion />
      ) : null}

    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.h1, color: colors.text, marginBottom: spacing.md },
  completoCab: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  completoTitulo: { ...typography.h3, color: colors.text, flex: 1 },
  completoPista: { ...typography.small, color: colors.textMuted, marginTop: 2, marginBottom: spacing.md },
  section: { marginBottom: spacing.md },
});
