import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../components/Texto';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Cinta } from '../../components/Cinta';
import { CronoDeDescanso } from '../../components/CronoDeDescanso';
import { FadeIn } from '../../components/FadeIn';
import { LlamadaGrupalFijada } from '../../components/LlamadaGrupalFijada';
import { MarcaDeLaAppEnMovil } from '../../components/MarcaDeLaApp';
import { RutinaDiariaDelDia } from '../../components/RutinaDiariaDelDia';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SemanaEnCinta } from '../../components/SemanaEnCinta';
import { DashboardSkeleton } from '../../components/Skeleton';
import { showToast } from '../../components/Toast';
import { abrirApuntar, useApuntar } from '../../lib/apuntarStore';
import { useAuth } from '../../lib/auth-context';
import type { AnclaDelAlumno } from '../../lib/ciclo';
import { coachingDe } from '../../lib/coaching';
import { anclaDelAlumno } from '../../lib/cycleAnchor';
import { nombreDeCiclo, planCalendar, planSummary } from '../../lib/cyclePlan';
import { activeCycle, cycleWeekInfo } from '../../lib/cycleStats';
import { estaHecho, semanaDe } from '../../lib/diasHechos';
import { cuentaDelDia, diaTerminado } from '../../lib/entrenoDelDia';
import { diaDeLaSemana, diaYMes, inicioDeLaSemana, inicioDelDia } from '../../lib/fechas';
import { getCyclesForClientSelf } from '../../lib/firestore/cycles';
import {
  getHabitLogsForClient,
  getHabitsForClient,
  logHabitToday,
  todayStart,
  unlogHabit,
} from '../../lib/firestore/habits';
import { getLlamadasGrupales } from '../../lib/firestore/llamadasGrupales';
import { getActiveRoutineForClient } from '../../lib/firestore/routines';
import { reportClientPayment } from '../../lib/firestore/users';
import { getWeightLogsForClient } from '../../lib/firestore/weightLogs';
import { getWorkoutLogsForClient } from '../../lib/firestore/workoutLogs';
import { esGtg, objetivoDelDia } from '../../lib/gtg';
import { frase, t } from '../../lib/idioma';
import { textoIntensidad } from '../../lib/intensidad';
import { fijadasAhora, type LlamadaGrupal } from '../../lib/llamadaGrupal';
import { useDiasHechos, useMarcarDia } from '../../lib/marcarDia';
import { cancelarAvisosOlvido, notifyUser, programarAvisosDeGrupales } from '../../lib/notifications';
import { objetivosDe } from '../../lib/objetivos';
import { flushPendingWorkouts } from '../../lib/offlineQueue';
import { diasQueQuedan, pausaActiva } from '../../lib/pausa';
import { flexLabel, resolveSessionFor, resolveTodaySession } from '../../lib/schedule';
import { getCached, setCached } from '../../lib/screenCache';
import { leerSeriesDeHoy } from '../../lib/seriesDeHoy';
import { unido } from '../../lib/texto';
import { queVeElAlumno } from '../../lib/visibilidad';
import { datosDelWidget, guardarDatosDelWidget } from '../../lib/widgetHoy';
import { colors, fonts, spacing, typography } from '../../lib/theme';
import {
  CYCLE_LEVEL_LABEL,
  type Habit,
  type HabitLog,
  type Routine,
  type TrainingCycle,
  type WeightLog,
  type WorkoutLog,
} from '../../lib/types';

interface ClientDashData {
  routine: Routine | null;
  weightLogs: WeightLog[];
  workoutLogs: WorkoutLog[];
  habits: Habit[];
  habitLogs: HabitLog[];
  cycleAnchor: AnclaDelAlumno | null;
}

/**
 * HOY: QUÉ TOCA, Y EMPEZAR.
 *
 * Luis pidió una app más cómoda, y lo primero que fallaba era saber qué toca
 * hoy: la portada tenía cuatro bloques compitiendo. Ahora contesta a eso en
 * una sola cosa enorme —el nombre del día— con un solo botón debajo. Después,
 * de más a menos urgente y sin cajas: la semana dibujada como la cinta del
 * logo, lo de cada día y el próximo objetivo en una línea.
 *
 * Por delante del día solo va lo que tiene fecha y se pasa si no se ve: su
 * renovación y la llamada grupal. Los cambios del plan y reservar llamada
 * están en la pestaña "Luis"; apuntar, en el "+" del menú.
 */
export default function HoyScreen() {
  const { profile, refreshProfile } = useAuth();
  const router = useRouter();
  const { guardado } = useApuntar();
  const diasHechos = useDiasHechos();
  const marcarDia = useMarcarDia();
  const [reporting, setReporting] = useState(false);
  // Pinta al instante lo último conocido (caché de sesión) y refresca detrás.
  const cacheKey = `client-dash-${profile?.uid ?? ''}`;
  const cached = getCached<ClientDashData>(cacheKey);
  const [routine, setRoutine] = useState<Routine | null>(cached?.routine ?? null);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>(cached?.weightLogs ?? []);
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLog[]>(cached?.workoutLogs ?? []);
  const [habits, setHabits] = useState<Habit[]>(cached?.habits ?? []);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>(cached?.habitLogs ?? []);
  const [cycleAnchor, setCycleAnchor] = useState<AnclaDelAlumno | null>(cached?.cycleAnchor ?? null);
  const [loading, setLoading] = useState(cached === undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [cycles, setCycles] = useState<TrainingCycle[]>([]);
  /** Series que lleva hoy, para que el botón diga "Seguir" y no "Empezar". */
  const [llevaHoy, setLlevaHoy] = useState<{ hechas: number; total: number } | null>(null);

  const load = useCallback(
    async (isActive?: () => boolean) => {
      if (!profile) return;
      // Sube entrenos que quedaron pendientes por falta de conexión.
      await flushPendingWorkouts().catch(() => {});
      const [routineData, weightData, workoutData, habitData, habitLogData] = await Promise.all([
        getActiveRoutineForClient(profile.uid),
        getWeightLogsForClient(profile.uid),
        getWorkoutLogsForClient(profile.uid),
        getHabitsForClient(profile.uid),
        getHabitLogsForClient(profile.uid),
      ]);
      const anchor = routineData ? await anclaDelAlumno(routineData.id, profile) : null;
      const deHoy = resolveTodaySession(routineData, { alumno: anchor, pausas: profile.planPauses }).day;
      const series = deHoy ? await leerSeriesDeHoy(deHoy.id) : {};
      if (isActive && !isActive()) return;
      setLlevaHoy(deHoy && !diaTerminado(deHoy.exercises, series) ? cuentaDelDia(deHoy.exercises, series) : null);
      setCycleAnchor(anchor);
      setRoutine(routineData);
      setWeightLogs(weightData);
      setWorkoutLogs(workoutData);
      setHabits(habitData);
      setHabitLogs(habitLogData);
      setCached(cacheKey, {
        routine: routineData,
        weightLogs: weightData,
        workoutLogs: workoutData,
        habits: habitData,
        habitLogs: habitLogData,
        cycleAnchor: anchor,
      } satisfies ClientDashData);
      setLoading(false);
      setRefreshing(false);
      // Los avisos de "se te ha olvidado subir el entreno" eran de cuando se
      // apuntaba cada uno (lib/modoDeEntreno.ts): si queda alguno puesto, fuera.
      cancelarAvisosOlvido().catch(() => {});
    },
    // `guardado`: al apuntar algo desde el "+", se vuelve a mirar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, cacheKey, guardado]
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      load(() => active).catch(() => {
        setLoading(false);
        setRefreshing(false);
      });
      return () => {
        active = false;
      };
    }, [load])
  );

  // Ciclo en curso (best-effort). Si las reglas de ciclos aún no están
  // publicadas, la consulta falla en silencio y no se dice en qué fase va.
  useEffect(() => {
    if (!profile) return;
    getCyclesForClientSelf(profile.uid)
      .then(setCycles)
      .catch(() => {});
  }, [profile]);

  /*
   * Las llamadas grupales de Luis (lib/llamadaGrupal.ts): las que le tocan
   * salen fijadas arriba, y su móvil programa los avisos (el día que empiezan
   * a estar fijadas y una hora antes). Aparte y sin bloquear nada.
   */
  const [grupales, setGrupales] = useState<LlamadaGrupal[]>([]);
  useFocusEffect(
    useCallback(() => {
      const trainerId = profile?.trainerId;
      if (!trainerId) return;
      let vivo = true;
      getLlamadasGrupales(trainerId, Date.now() - 6 * 3600_000)
        .then((lista) => {
          if (!vivo) return;
          setGrupales(lista);
          programarAvisosDeGrupales(lista).catch(() => {});
        })
        .catch(() => {});
      return () => {
        vivo = false;
      };
    }, [profile?.trainerId])
  );
  const grupalesFijadas = fijadasAhora(grupales);
  const hoyHecho = estaHecho(diasHechos);

  // El widget "Hoy" de la pantalla del móvil (Android, lib/widgetHoy.ts): se
  // le deja apuntado lo de hoy cada vez que cambia algo aquí.
  useEffect(() => {
    if (loading || !profile) return;
    const hoy = inicioDelDia(Date.now());
    const sesion = resolveTodaySession(routine, { alumno: cycleAnchor, pausas: profile.planPauses });
    guardarDatosDelWidget(
      datosDelWidget({
        dia: hoy,
        sinPlan: !routine,
        enPausa: !!pausaActiva(profile.planPauses),
        hecho: hoyHecho || workoutLogs.some((l) => inicioDelDia(l.date) === hoy),
        descanso: sesion.isRest,
        nombreDelDia: sesion.day?.name,
        ejercicios: sesion.day?.exercises.length,
      })
    ).catch(() => {});
  }, [loading, profile, routine, cycleAnchor, workoutLogs, hoyHecho]);

  if (loading)
    return (
      <ScreenContainer>
        <DashboardSkeleton />
      </ScreenContainer>
    );

  const enPausa = pausaActiva(profile?.planPauses);
  const ciclo = { alumno: cycleAnchor, pausas: profile?.planPauses };
  // Qué toca hoy según el modo (semanal o Método REIN TENA por ciclo).
  const sesion = resolveTodaySession(routine, ciclo);
  const dia = enPausa ? null : sesion.day;
  const esFlex = routine?.schedule === 'flex';

  /*
   * LO QUE SE LEE EN GRANDE. Una sola cosa, en todos los casos: el día que
   * toca, o que hoy se descansa, o que el plan está en pausa.
   */
  const portada = (() => {
    if (!routine) {
      return { antes: null, grande: t('Sin rutina aún'), detalle: t('Luis te la asignará pronto.'), boton: null };
    }
    if (enPausa) {
      return {
        antes: enPausa.motivo || t('Hoy'),
        grande: t('En pausa'),
        detalle:
          diasQueQuedan(enPausa) === 1
            ? t('Último día. Mañana vuelves al plan.')
            : frase`Quedan ${diasQueQuedan(enPausa)} días. Vuelves el ${diaYMes(enPausa.hasta + 24 * 60 * 60 * 1000)}.`,
        boton: null,
      };
    }
    if (esFlex) {
      return {
        antes: t('Hoy'),
        grande: t('Tú eliges'),
        detalle: flexLabel(routine.scheduleLabel, 'Rutina personalizada'),
        boton: t('Elegir qué entreno'),
      };
    }
    if (sesion.optionalRest) {
      return {
        antes: t('Hoy'),
        grande: t('Descanso opcional'),
        detalle: t('Tú eliges: descansar o reiniciar el ciclo en el Día 1.'),
        boton: t('Decidir'),
      };
    }
    if (sesion.isRest || !dia) {
      return {
        antes: t('Hoy'),
        grande: t('Descanso'),
        detalle: t('Hoy no toca sesión. Recupera y vuelve con todo.'),
        boton: null,
      };
    }
    const intensidad = queVeElAlumno(routine).intensidad ? textoIntensidad(dia, routine.schedule) : '';
    const gtg = esGtg(routine) || esGtg(routine, dia);
    return {
      antes: sesion.cycleLabel ? frase`Hoy · ${sesion.cycleLabel}` : t('Hoy toca'),
      grande: dia.name || t('Entreno'),
      detalle: unido(
        gtg
          ? frase`${objetivoDelDia(routine, dia)} series sueltas a lo largo del día`
          : dia.exercises.length === 1
            ? t('1 ejercicio')
            : frase`${dia.exercises.length} ejercicios`,
        intensidad && frase`Intensidad ${intensidad}`
      ),
      boton: gtg
        ? t('Ver el entreno')
        : llevaHoy && llevaHoy.hechas > 0
          ? frase`Seguir · ${llevaHoy.hechas} de ${llevaHoy.total} series`
          : t('Empezar a entrenar'),
    };
  })();

  /*
   * LA SEMANA: lo que ha entrenado y lo que le queda. Qué toca cada día sale
   * del mismo sitio que lo de hoy (lib/schedule.ts), así que vale igual para
   * un plan por días de la semana que para uno por ciclos.
   */
  const semana = semanaDe(inicioDeLaSemana(Date.now()), diasHechos, (ts) => {
    if (!routine || esFlex) return false;
    const s = resolveSessionFor(routine, ts, ciclo);
    return !!s.day && !s.isRest && !s.optionalRest;
  });
  // En qué parte del plan va ("Intensificación · Semana 6 de 8"), si Luis lo planificó.
  const fase = (() => {
    const actual = activeCycle(cycles);
    if (!actual) return null;
    const bloque = actual.parentId ? (cycles.find((c) => c.id === actual.parentId) ?? null) : null;
    const raiz = bloque?.parentId ? (cycles.find((c) => c.id === bloque.parentId) ?? bloque) : bloque;
    const plan = raiz ? planSummary(planCalendar(raiz, cycles, workoutLogs)) : null;
    const va =
      plan && plan.totalWeeks > 0 && plan.week > 0
        ? { week: plan.week, totalWeeks: plan.totalWeeks }
        : cycleWeekInfo(actual);
    return {
      texto: unido(
        bloque ? nombreDeCiclo(bloque.name) : CYCLE_LEVEL_LABEL[actual.level],
        va.totalWeeks ? frase`Semana ${va.week} de ${va.totalWeeks}` : frase`Semana ${va.week}`,
        actual.isDeload ? t('descarga') : null
      ),
      objetivo: actual.goal || bloque?.goal || raiz?.goal || '',
    };
  })();

  const today = todayStart();
  const todayLogByHabit = new Map(habitLogs.filter((l) => l.day === today).map((l) => [l.habitId, l]));
  const toggleHabit = async (habit: Habit) => {
    const existing = todayLogByHabit.get(habit.id);
    if (existing) {
      setHabitLogs((prev) => prev.filter((l) => l.id !== existing.id));
      await unlogHabit(existing.id);
      return;
    }
    const optimistic: HabitLog = {
      id: `tmp-${habit.id}`,
      trainerId: habit.trainerId,
      clientId: habit.clientId,
      habitId: habit.id,
      day: today,
      createdAt: Date.now(),
    };
    setHabitLogs((prev) => [...prev, optimistic]);
    const newId = await logHabitToday({
      trainerId: habit.trainerId,
      clientId: habit.clientId,
      habitId: habit.id,
    });
    setHabitLogs((prev) => prev.map((l) => (l.id === optimistic.id ? { ...l, id: newId } : l)));
  };

  // Los primeros pasos, hasta que estén hechos: cada uno en su línea.
  const primerosPasos = [
    {
      key: 'photo',
      label: 'Sube tu foto de perfil',
      hecho: Boolean(profile?.photoURL),
      ir: () => router.push('/(client)/profile'),
    },
    { key: 'weight', label: 'Registra tu peso inicial', hecho: weightLogs.length > 0, ir: () => abrirApuntar() },
  ].filter((p) => !p.hecho);

  // El alumno pide renovar: queda apuntado en su ficha y le llega a Luis. No le
  // abre la app: renovar lo decide él.
  const handleReportPayment = async () => {
    if (!profile) return;
    setReporting(true);
    try {
      await reportClientPayment(profile.uid);
      if (profile.trainerId) {
        notifyUser(
          profile.trainerId,
          'Quiere renovar',
          frase`${profile.name?.split(' ')[0] ?? t('Un alumno')} quiere renovar su periodo de coaching.`
        ).catch(() => {});
      }
      await refreshProfile();
      showToast('Se lo hemos dicho a Luis');
    } catch {
      showToast('No se pudo enviar el aviso');
    } finally {
      setReporting(false);
    }
  };

  /*
   * SU PERIODO DE COACHING, solo cuando hay algo que decir: la última semana y
   * después de acabar. Sin euros: lo que se paga es cosa suya y de Luis. Lo que
   * sí tiene que saber es que, si pasan unos días sin renovar, la app se pausa
   * — avisar antes es lo que convierte la pausa en un recordatorio y no en un
   * castigo.
   */
  const coaching = coachingDe(profile);
  const renovacion = (() => {
    if (!coaching.hasta || coaching.dias === null) return null;
    const fecha = diaYMes(coaching.hasta);
    if (coaching.estado === 'acaba') {
      return {
        mal: false,
        texto:
          coaching.dias === 0
            ? t('Tu periodo de coaching termina hoy.')
            : coaching.dias === 1
              ? frase`Tu periodo de coaching termina mañana (${fecha}).`
              : frase`Tu periodo de coaching termina en ${coaching.dias} días (${fecha}).`,
      };
    }
    if (coaching.estado === 'terminado') {
      const restan = coaching.diasParaPausa ?? 0;
      return {
        mal: true,
        texto:
          restan === 1
            ? frase`Tu coaching terminó el ${fecha}. Mañana se pausa la app si no lo renuevas con Luis.`
            : frase`Tu coaching terminó el ${fecha}. En ${restan} días se pausa la app si no lo renuevas con Luis.`,
      };
    }
    return null;
  })();

  const objetivo = objetivosDe(profile).corto;
  const conEntreno = !!portada.boton;

  return (
    <ScreenContainer
      portada={<Cinta tipo="portada" />}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <View style={styles.cabecera}>
        <View style={{ flex: 1 }}>
          <MarcaDeLaAppEnMovil />
        </View>
        <Pressable
          onPress={() => router.push('/(client)/profile')}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t('Tu perfil')}
        >
          <Avatar name={profile?.name} photoURL={profile?.photoURL} size={44} />
        </Pressable>
      </View>

      {/* LO DE HOY, EN GRANDE, y su botón. La cinta respira encima. */}
      <FadeIn style={styles.portada}>
        {portada.antes ? <Text style={styles.antes}>{portada.antes}</Text> : null}
        <Text style={[styles.grande, tamanoDelTitulo(portada.grande)]} maxFontSizeMultiplier={1.2}>
          {portada.grande}
        </Text>
        <Text style={styles.detalle}>{portada.detalle}</Text>
        {conEntreno ? (
          hoyHecho ? (
            <>
              <View style={styles.hecho}>
                <Ionicons name="checkmark-circle" size={26} color={colors.text} />
                <Text style={styles.hechoTexto}>Hecho por hoy</Text>
              </View>
              <Button title="Ver el entreno" variant="secondary" onPress={() => router.push('/(client)/workout')} style={styles.boton} />
            </>
          ) : (
            <Button title={portada.boton!} onPress={() => router.push('/(client)/workout')} style={styles.boton} />
          )
        ) : null}
      </FadeIn>

      {/* LO QUE CADUCA, justo debajo del botón: su renovación y la llamada
          grupal tienen fecha, y se pasan si no se ven. */}
      {renovacion ? (
        <View style={styles.seccion}>
          <Text style={[styles.avisoTexto, renovacion.mal && { color: colors.danger }]}>{renovacion.texto}</Text>
          {profile?.paymentReportedAt ? (
            <Text style={styles.avisoHecho}>Luis ya sabe que quieres renovar</Text>
          ) : (
            <Button
              title="Quiero renovar"
              variant="secondary"
              onPress={handleReportPayment}
              loading={reporting}
              style={{ marginTop: spacing.sm + 2, alignSelf: 'flex-start' }}
            />
          )}
        </View>
      ) : null}
      {grupalesFijadas.map((l) => (
        <LlamadaGrupalFijada key={l.id} llamada={l} />
      ))}

      {/* Sin rutina para apuntar marcas: el temporizador de descanso, a mano
          y con el tiempo que quiera (lib/cronoLibre.ts). */}
      {!routine ? <CronoDeDescanso /> : null}

      {/* SU SEMANA, como la cinta del logo. */}
      {routine ? (
        <View style={styles.semana}>
          {fase ? <Text style={styles.rotulo}>{fase.texto}</Text> : null}
          {fase?.objetivo ? <Text style={styles.faseObjetivo}>{fase.objetivo}</Text> : null}
          <SemanaEnCinta
            dias={semana}
            onTocar={(d) => {
              marcarDia(!d.hecho, d.ts);
              showToast(
                d.hecho ? frase`${diaDeLaSemana(d.ts)}: quitado` : frase`${diaDeLaSemana(d.ts)}: entreno hecho`
              );
            }}
          />
        </View>
      ) : null}

      {/* LO QUE TOCA A DIARIO, aparte del plan: el pino, la movilidad. Se pinta
          solo si Luis le ha puesto una. */}
      <RutinaDiariaDelDia profile={profile} />

      {/* Los hábitos que le puso Luis, a un toque. */}
      {habits.map((h) => {
        const hecho = todayLogByHabit.has(h.id);
        return (
          <Pressable
            key={h.id}
            onPress={() => toggleHabit(h)}
            style={styles.linea}
            accessibilityRole="checkbox"
            aria-checked={hecho}
          >
            <Text style={[styles.lineaTexto, hecho && { color: colors.textFaint }]}>{h.name}</Text>
            <Ionicons
              name={hecho ? 'checkmark-circle' : 'ellipse-outline'}
              size={26}
              color={hecho ? colors.text : colors.textFaint}
            />
          </Pressable>
        );
      })}

      {/* EL PRÓXIMO OBJETIVO, solo ese. Al tocarlo salen los tres. */}
      <Pressable
        onPress={() => abrirApuntar('objetivos')}
        style={({ pressed }) => [styles.linea, pressed && { opacity: 0.6 }]}
        accessibilityRole="button"
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.rotulo}>Tu próximo objetivo</Text>
          <Text style={[styles.objetivo, !objetivo && { color: colors.textMuted }]}>
            {objetivo || t('Escribe qué quieres conseguir')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      {primerosPasos.map((p) => (
        <Pressable
          key={p.key}
          onPress={p.ir}
          style={({ pressed }) => [styles.linea, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Text style={styles.lineaTexto}>{p.label}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>
      ))}
    </ScreenContainer>
  );
}

/**
 * El nombre del día lo escribe Luis: "Empuje" cabe enorme y "Tracción y core
 * pesado" no. Se encoge lo justo para no partir una palabra por la mitad.
 */
function tamanoDelTitulo(texto: string): { fontSize: number; lineHeight: number } {
  const larga = Math.max(...texto.split(/\s+/).map((p) => p.length));
  const size = larga <= 8 && texto.length <= 18 ? 62 : larga <= 10 && texto.length <= 26 ? 50 : larga <= 13 ? 40 : 32;
  return { fontSize: size, lineHeight: Math.round(size * 1.06) };
}

const styles = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'flex-start', marginTop: -spacing.sm },
  // El hueco es la cinta: lo primero que se ve es la S, y debajo lo de hoy.
  portada: { marginTop: 214, marginBottom: spacing.lg },
  antes: { ...typography.body, color: colors.textMuted },
  grande: { color: colors.text, fontFamily: fonts.display, letterSpacing: -2.2, marginTop: 2 },
  detalle: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  boton: { marginTop: spacing.lg },
  hecho: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  hechoTexto: { ...typography.h3, color: colors.text },
  seccion: { borderTopWidth: 1, borderTopColor: colors.hairlineFaint, paddingVertical: spacing.md },
  avisoTexto: { ...typography.body, color: colors.text },
  avisoHecho: { ...typography.small, color: colors.textMuted, marginTop: spacing.xs },
  semana: { marginTop: spacing.xs, marginBottom: spacing.lg },
  rotulo: { ...typography.small, color: colors.textMuted },
  faseObjetivo: { ...typography.small, color: colors.textFaint },
  linea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineFaint,
  },
  lineaTexto: { ...typography.h3, color: colors.text, fontFamily: fonts.semiBold, flex: 1 },
  objetivo: { ...typography.h3, color: colors.text, marginTop: 1 },
});
