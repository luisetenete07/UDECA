import React, { useCallback, useMemo, useState } from 'react';
import { frase, t } from '../../lib/idioma';
import { diaYMes } from '../../lib/fechas';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../components/Button';
import { CalentamientoDelDia } from '../../components/CalentamientoDelDia';
import { Cinta } from '../../components/Cinta';
import { EjercicioActual, type DatosDelEjercicio } from '../../components/EjercicioActual';
import { EmptyState } from '../../components/EmptyState';
import { FadeIn } from '../../components/FadeIn';
import { ContadorEmom } from '../../components/ContadorEmom';
import { CronoDeDescanso } from '../../components/CronoDeDescanso';
import { ListaDelDia } from '../../components/ListaDelDia';
import { LoadingScreen } from '../../components/LoadingScreen';
import { ApuntarMarca } from '../../components/ApuntarMarca';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Sheet } from '../../components/Sheet';
import { VisorDeVideo } from '../../components/VisorDeVideo';
import { showToast } from '../../components/Toast';
import { useAuth } from '../../lib/auth-context';
import { getExerciseLibrary } from '../../lib/firestore/exercises';
import { getActiveRoutineForClient } from '../../lib/firestore/routines';
import { getCyclesForClientSelf } from '../../lib/firestore/cycles';
import { getWorkoutLogsForClient } from '../../lib/firestore/workoutLogs';
import { fetchSyncState, setCycleAnchorRemote } from '../../lib/firestore/sync';
import { applyWeekPlan } from '../../lib/weekPlan';
import { textoIntensidad } from '../../lib/intensidad';
import { queVeElAlumno } from '../../lib/visibilidad';
import { pausaActiva } from '../../lib/pausa';
import { flexLabel, resolveTodaySession } from '../../lib/schedule';
import { planDeLaPrescripcion, textoDeIntensidadDelDia, textoDePrescripcion } from '../../lib/planPersonalizado';
import { esGtg, objetivoDelDia } from '../../lib/gtg';
import { anclaDeLaCuenta, getCycleAnchor, setCycleAnchorForIndex, setCycleAnchorToday } from '../../lib/cycleAnchor';
import { anclaQueManda, type AnclaDelAlumno } from '../../lib/ciclo';
import { calentamientoParaVer } from '../../lib/calentamiento';
import { estaHecho } from '../../lib/diasHechos';
import { intervaloDelDia, resumenDelEmom, rondasDelEmom } from '../../lib/emom';
import {
  bloqueQueToca,
  bloquesDelDia,
  bloqueTerminado,
  cifraSeguida,
  conVuelta,
  cuentaDelDia,
  descansoTrasVuelta,
  diaTerminado,
  textoCorto,
  vueltasDe,
  vueltasHechas,
  type SeriesHechas,
} from '../../lib/entrenoDelDia';
import { useDiasHechos, useMarcarDia } from '../../lib/marcarDia';
import { startRest, stopRest, type LoQueViene } from '../../lib/restTimerStore';
import { useSeriesDeHoy } from '../../lib/seriesDeHoy';
import type { Bloque } from '../../lib/superserie';
import { colors, fonts, radius, spacing, tabularNums, typography } from '../../lib/theme';
import {
  todayWeekday,
  WEEKDAY_NAMES,
  type ExerciseMeasure,
  type Routine,
  type RoutineDay,
  type RoutineExercise,
  type WorkoutLog,
} from '../../lib/types';

/**
 * EL ENTRENO, CON EL MÓVIL EN EL SUELO.
 *
 * Lo que eligió Luis: el ejercicio de ahora en grande con un solo botón
 * ("Serie hecha · descansa 2:00"), los demás debajo en una línea, y al
 * terminar sus series pasa solo al siguiente. El botón cuenta la serie y lanza
 * el descanso que él puso (components/RestTimer.tsx).
 *
 * Al hacer la última, el día se marca en su semana y ya está: no pregunta ni
 * esfuerzo ni notas. Un récord se apunta aparte, cuando lo hay.
 *
 * Los días que no van serie a serie —EMOM y "todo el día"— enseñan la lista,
 * el contador del EMOM si toca, y un botón para marcar el día.
 *
 * Sin menú abajo: aquí solo se entrena. Se sale con la flecha, y los otros
 * días del plan están en el calendario de arriba.
 */
export default function WorkoutScreen() {
  const { profile } = useAuth();
  const router = useRouter();

  const [routine, setRoutine] = useState<Routine | null>(null);
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [cycleAnchor, setCycleAnchor] = useState<AnclaDelAlumno | null>(null);
  const [videoByExercise, setVideoByExercise] = useState<Record<string, string>>({});
  const [measureByExercise, setMeasureByExercise] = useState<Record<string, ExerciseMeasure>>({});
  const [videoAbierto, setVideoAbierto] = useState<{ url: string; titulo: string } | null>(null);
  const [diasAbiertos, setDiasAbiertos] = useState(false);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  /** El ejercicio del que se apunta una marca, o nada. */
  const [marcando, setMarcando] = useState<RoutineExercise | null>(null);
  /** El bloque en grande. Null: el que toque. */
  const [elegido, setElegido] = useState<number | null>(null);
  const marcarHoy = useMarcarDia();
  const diasHechos = useDiasHechos();
  const { dia: diaPedido } = useLocalSearchParams<{ dia?: string }>();

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      let cancelled = false;
      (async () => {
        const [data, historial, ciclos] = await Promise.all([
          getActiveRoutineForClient(profile.uid),
          getWorkoutLogsForClient(profile.uid).catch(() => [] as WorkoutLog[]),
          // Si el entrenador programó ESTA semana (4×8 la primera, 5×8 la
          // tercera), es eso lo que se enseña hoy.
          getCyclesForClientSelf(profile.uid).catch(() => []),
        ]);
        if (cancelled) return;
        const rutina = applyWeekPlan(data, ciclos);
        setRoutine(rutina);
        setLogs(historial);
        // Vídeos de técnica y medidas de la biblioteca del entrenador. La
        // medida de la biblioteca manda sobre la copia de la rutina, por si el
        // entrenador la cambió después.
        if (profile.trainerId) {
          getExerciseLibrary(profile.trainerId)
            .then((library) => {
              if (cancelled) return;
              const videos: Record<string, string> = {};
              const medidas: Record<string, ExerciseMeasure> = {};
              for (const ex of library) {
                if (ex.videoUrl) videos[ex.id] = ex.videoUrl;
                medidas[ex.id] = ex.measure ?? 'reps';
              }
              setVideoByExercise(videos);
              setMeasureByExercise(medidas);
            })
            .catch(() => {});
        }
        // En qué día del ciclo va: el ancla que se decidió más tarde entre
        // este móvil y la cuenta (lib/ciclo.ts).
        const sync = await fetchSyncState(profile.uid).catch(() => null);
        const anchor = rutina
          ? anclaQueManda(
              await getCycleAnchor(rutina.id),
              sync ? anclaDeLaCuenta({ cycleAnchors: sync.cycleAnchors, cycleAnchorsSetAt: sync.cycleAnchorsSetAt }, rutina.id) : null
            )
          : null;
        if (cancelled) return;
        setCycleAnchor(anchor);
        if (rutina && rutina.days.length > 0) {
          // Se abre el día que toca hoy, sea de entrenar o de descansar: la
          // portada dice lo mismo, y dos pantallas que cuentan días distintos
          // hacen dudar del plan. Con "a elección" no se abre ninguno: salen
          // todos para que elija, que es lo que le ha prometido la portada.
          const hoy = resolveTodaySession(rutina, { alumno: anchor, pausas: profile.planPauses });
          const porDefecto = rutina.days.find((d) => !d.isRest) ?? rutina.days[0];
          const existe = (id?: string | null) => (id && rutina.days.some((d) => d.id === id) ? id : null);
          setSelectedDayId(
            (prev) =>
              existe(diaPedido) ??
              existe(prev) ??
              (rutina.schedule === 'flex' ? null : (hoy.day?.id ?? hoy.diaDeHoy?.id ?? porDefecto.id))
          );
        }
        setLoading(false);
      })();
      return () => {
        cancelled = true;
      };
    }, [profile, diaPedido])
  );

  const todaySession = resolveTodaySession(routine, { alumno: cycleAnchor, pausas: profile?.planPauses });
  const day = routine?.days.find((d) => d.id === selectedDayId) ?? null;
  const ve = queVeElAlumno(routine);
  const planPrescrito = planDeLaPrescripcion(routine);
  const enPausa = pausaActiva(profile?.planPauses);
  const esCiclo = routine?.schedule === 'cycle';
  const esFlex = routine?.schedule === 'flex';
  const medidaDe = useCallback(
    (ex: RoutineExercise) => ex.measure ?? measureByExercise[ex.exerciseId],
    [measureByExercise]
  );
  const ejerciciosDelDia = useMemo(() => day?.exercises ?? [], [day]);
  const { hechas, listas, sumar, deshacer } = useSeriesDeHoy(day);
  const verDia = (id: string) => {
    setSelectedDayId(id);
    setElegido(null);
    setDiasAbiertos(false);
  };

  // Fija qué día del ciclo es HOY (plan desfasado o entreno pospuesto).
  const fijarHoy = async (index: number) => {
    if (!routine || routine.days.length === 0) return;
    const decision = await setCycleAnchorForIndex(routine.id, index, profile?.planPauses);
    setCycleAnchor(decision);
    if (profile) setCycleAnchorRemote(profile.uid, routine.id, decision.ancla, decision.decididaEn);
    verDia(routine.days[index].id);
    setDayPickerOpen(false);
    showToast(frase`Hoy es el Día ${index + 1}`);
  };

  const reiniciarCiclo = async () => {
    if (!routine || routine.days.length === 0) return;
    const decision = await setCycleAnchorToday(routine.id, profile?.planPauses);
    setCycleAnchor(decision);
    if (profile) setCycleAnchorRemote(profile.uid, routine.id, decision.ancla, decision.decididaEn);
    verDia(routine.days[0].id);
    showToast('Ciclo reiniciado · hoy es el Día 1');
  };

  if (loading) return <LoadingScreen />;

  const volver = () => router.navigate('/(client)/dashboard');

  // Sin rutina no hay descansos del entrenador: el temporizador suelto, que
  // para descansar entre series no hace falta plan.
  if (!routine || routine.days.length === 0) {
    return (
      <ScreenContainer fondo={<Cinta tipo="fondo" />}>
        <Cabecera titulo={t('Entreno')} onVolver={volver} />
        <CronoDeDescanso />
        <EmptyState
          icon="barbell-outline"
          title="Sin rutina asignada"
          subtitle="Luis todavía no te ha asignado una rutina en la app. Mientras, tienes el temporizador para tus descansos."
        />
      </ScreenContainer>
    );
  }

  const esHoy = (d: RoutineDay, i: number) =>
    esFlex ? false : esCiclo ? todaySession.cycleIndex === i : d.weekday === todayWeekday();
  const nombreDelDia = (d: RoutineDay, i: number) =>
    esCiclo ? frase`Día ${i + 1}${d.name ? ` · ${d.name}` : ''}` : d.name;
  const diaGtg = day && (esGtg(routine) || esGtg(routine, day)) ? day : null;
  // Un día EMOM: el tiempo lo marca su contador, no los descansos.
  const diaEmom = day && !diaGtg && day.showIntervalTimer && day.exercises.length > 0 ? day : null;
  // La intensidad, si su entrenador deja verla (lib/visibilidad.ts). En un
  // plan personalizado, en SU escala (porcentaje o sus etiquetas).
  const intensidad =
    day && ve.intensidad && !diaGtg
      ? (esFlex ? textoDeIntensidadDelDia(day, routine.personalizado) : textoIntensidad(day, routine.schedule)) || null
      : null;
  const cal = day && !day.isRest ? calentamientoParaVer(day) : null;
  const indiceDelDia = day ? routine.days.findIndex((d) => d.id === day.id) : -1;
  const descansa = !!day && (day.isRest || day.optionalRest);
  const seEntrena = !!day && !descansa && ejerciciosDelDia.length > 0;
  const porSeries = seEntrena && !diaGtg && !diaEmom;

  const bloques = bloquesDelDia(ejerciciosDelDia);
  const bloque = porSeries
    ? bloques.find((b) => b.inicio === elegido) ?? bloqueQueToca(ejerciciosDelDia, hechas)
    : null;
  const terminado = porSeries && diaTerminado(ejerciciosDelDia, hechas);
  const cuenta = cuentaDelDia(ejerciciosDelDia, hechas);
  const hoyHecho = estaHecho(diasHechos);

  const datos: DatosDelEjercicio = {
    medidaDe,
    objetivoDe: (ex) => (ve.objetivo ? textoDePrescripcion(ex, planPrescrito) : null),
    videoDe: (ex) => videoByExercise[ex.exerciseId],
    onVideo: (url, titulo) => setVideoAbierto({ url, titulo }),
  };

  /** Lo que se lee mientras se descansa: qué viene y por qué serie va. */
  const loQueViene = (b: Bloque, conEsto: SeriesHechas): LoQueViene => {
    const suyos = ejerciciosDelDia.slice(b.inicio, b.fin + 1);
    const total = vueltasDe(ejerciciosDelDia, b);
    const va = vueltasHechas(ejerciciosDelDia, conEsto, b) + 1;
    return suyos.length > 1
      ? { nombre: suyos.map((ex) => ex.name).join(' + '), detalle: frase`Vuelta ${va} de ${total}` }
      : {
          nombre: suyos[0].name,
          detalle: frase`Serie ${va} de ${total} · ${cifraSeguida(suyos[0], medidaDe(suyos[0]))}`,
        };
  };

  // Lo que va a pasar al tocar el botón, para decirlo en el propio botón.
  const trasEsta = bloque ? conVuelta(ejerciciosDelDia, hechas, bloque, 1) : hechas;
  const bloqueHecho = bloque ? bloqueTerminado(ejerciciosDelDia, hechas, bloque) : false;
  const siguiente = bloque
    ? bloqueTerminado(ejerciciosDelDia, trasEsta, bloque)
      ? bloqueQueToca(ejerciciosDelDia, trasEsta, bloque.fin + 1)
      : bloque
    : null;
  const descanso = bloque ? descansoTrasVuelta(ejerciciosDelDia, bloque, siguiente) : 0;

  const serieHecha = () => {
    if (!bloque) return;
    if (bloqueHecho) {
      // Está mirando uno ya terminado: el botón lleva al que falta.
      setElegido(null);
      return;
    }
    const quedan = sumar(bloque);
    setElegido(siguiente ? siguiente.inicio : null);
    if (!siguiente) {
      marcarHoy(true);
      return;
    }
    if (descanso > 0) startRest(descanso, undefined, loQueViene(siguiente, quedan));
  };

  const quitarUna = () => {
    const estabaTerminado = terminado;
    const b = deshacer(bloque);
    if (!b) return;
    stopRest();
    setElegido(b.inicio);
    if (estabaTerminado) marcarHoy(false);
  };

  const titulo = day ? nombreDelDia(day, indiceDelDia) : routine.name || t('Entreno');
  const subtitulo = day && seEntrena
    ? [
        diaGtg
          ? frase`Todo el día · ${objetivoDelDia(routine, day)} series sueltas, ninguna al fallo`
          : diaEmom
            ? frase`EMOM · ${resumenDelEmom(rondasDelEmom(diaEmom.exercises).length, intervaloDelDia(diaEmom))}`
            : frase`${cuenta.hechas} de ${cuenta.total} series`,
        intensidad ? frase`Intensidad ${intensidad}` : null,
      ]
        .filter(Boolean)
        .join('  ·  ')
    : undefined;

  // EL BOTÓN, SIEMPRE EN EL MISMO SITIO: abajo y al alcance del pulgar.
  const pie =
    porSeries && listas && bloque && !terminado ? (
      <View style={styles.pie}>
        {cuenta.hechas > 0 ? (
          <Pressable
            onPress={quitarUna}
            style={({ pressed }) => [styles.deshacer, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel={t('Deshacer la última serie')}
          >
            <Ionicons name="arrow-undo" size={22} color={colors.text} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={serieHecha}
          style={({ pressed }) => [styles.boton, pressed && styles.botonPulsado]}
          accessibilityRole="button"
        >
          <Text style={styles.botonTexto} numberOfLines={1} adjustsFontSizeToFit>
            {bloqueHecho
              ? t('Seguir con lo que falta')
              : bloque.fin > bloque.inicio
                ? descanso > 0
                  ? frase`Vuelta hecha · descansa ${textoCorto(descanso)}`
                  : t('Vuelta hecha')
                : descanso > 0
                  ? frase`Serie hecha · descansa ${textoCorto(descanso)}`
                  : t('Serie hecha')}
          </Text>
        </Pressable>
      </View>
    ) : seEntrena && (diaGtg || diaEmom) ? (
      <View style={styles.pie}>
        <Pressable
          onPress={() => marcarHoy(!hoyHecho)}
          style={({ pressed }) => [hoyHecho ? styles.botonHecho : styles.boton, pressed && styles.botonPulsado]}
          accessibilityRole="button"
          aria-checked={hoyHecho}
        >
          <Text style={[styles.botonTexto, hoyHecho && { color: colors.text }]}>
            {hoyHecho ? t('Hecho · quitar') : t('Marcar el día como hecho')}
          </Text>
        </Pressable>
      </View>
    ) : undefined;

  return (
    <ScreenContainer fondo={<Cinta tipo="fondo" />} pie={pie}>
      <Cabecera titulo={titulo} subtitulo={subtitulo} onVolver={volver} onDias={() => setDiasAbiertos(true)} />

      {/* Plan en pausa: se dice, pero el programa se sigue pudiendo ver. */}
      {enPausa ? (
        <Text style={styles.pausa}>
          Tu plan está en pausa hasta el {diaYMes(enPausa.hasta)}. Hoy no se espera nada.
        </Text>
      ) : null}

      {!day ? (
        <View>
          <Text style={styles.grande}>¿Qué haces hoy?</Text>
          <Text style={styles.texto}>{flexLabel(routine.scheduleLabel)}</Text>
          <View style={{ height: spacing.md }} />
          <FilasDeDias dias={routine.days} nombre={nombreDelDia} esHoy={esHoy} activo={null} onElegir={verDia} />
        </View>
      ) : descansa ? (
        <FadeIn>
          <Text style={styles.grande}>{day.optionalRest ? 'Descanso opcional' : 'Día de descanso'}</Text>
          <Text style={styles.texto}>
            {day.optionalRest
              ? 'Puedes descansar hoy, o empezar el ciclo de nuevo por el Día 1. Tú decides.'
              : 'Hoy toca recuperar: el descanso también es parte del entrenamiento.'}
          </Text>
          {day.optionalRest ? (
            <Button
              title="Empezar de nuevo por el Día 1"
              variant="secondary"
              onPress={reiniciarCiclo}
              style={{ marginTop: spacing.lg }}
            />
          ) : null}
        </FadeIn>
      ) : !seEntrena ? (
        <Text style={styles.texto}>Luis aún no ha puesto ejercicios en este día.</Text>
      ) : !listas ? null : terminado ? (
        <FadeIn>
          <Text style={styles.grande}>Hecho.</Text>
          <Text style={styles.texto}>El día ya está marcado en tu semana.</Text>
          <Button title="Volver a Hoy" onPress={volver} style={{ marginTop: spacing.lg }} />
          <Button title="Deshacer la última serie" variant="ghost" onPress={quitarUna} style={{ marginTop: spacing.sm }} />
          <View style={styles.resto}>
            <ListaDelDia ejercicios={ejerciciosDelDia} hechas={hechas} datos={datos} onMarca={setMarcando} />
          </View>
        </FadeIn>
      ) : (
        <>
          {/* Con las series sueltas de todo el día no se calienta: lo que manda
              es cómo se reparten, y eso lo escribe Luis. */}
          {diaGtg && day.gtgIndicaciones?.trim() ? <Text style={styles.indicaciones}>{day.gtgIndicaciones.trim()}</Text> : null}

          {cal && !diaGtg ? (
            <CalentamientoDelDia
              key={day.id}
              cal={cal}
              empezado={cuenta.hechas > 0}
              onVideo={(url, tituloDelVideo) => setVideoAbierto({ url, titulo: tituloDelVideo })}
            />
          ) : null}

          {bloque ? (
            <FadeIn key={`${day.id}-${bloque.inicio}`}>
              <EjercicioActual
                ejercicios={ejerciciosDelDia}
                bloque={bloque}
                hechas={hechas}
                datos={datos}
                onMarca={setMarcando}
              />
            </FadeIn>
          ) : null}

          {/* EL EMOM: su contador, encima de lo que se hace en cada ronda. */}
          {diaEmom ? <ContadorEmom day={diaEmom} medidaDe={medidaDe} /> : null}

          {/* Lo demás del día, en una línea cada uno. */}
          <View style={bloque ? styles.resto : undefined}>
            <ListaDelDia
              ejercicios={ejerciciosDelDia}
              hechas={porSeries ? hechas : undefined}
              datos={datos}
              actual={bloque?.inicio}
              onElegir={porSeries ? setElegido : undefined}
              onMarca={setMarcando}
            />
          </View>
        </>
      )}

      <VisorDeVideo
        visible={videoAbierto !== null}
        url={videoAbierto?.url}
        titulo={videoAbierto?.titulo}
        profile={profile}
        onCerrar={() => setVideoAbierto(null)}
      />

      {/* Los otros días del plan, y por cuál va. */}
      <Sheet visible={diasAbiertos} onClose={() => setDiasAbiertos(false)} titulo={t('Tu plan')} descripcion={routine.name}>
        <FilasDeDias
          dias={routine.days}
          nombre={nombreDelDia}
          esHoy={esHoy}
          activo={selectedDayId}
          onElegir={verDia}
        />
        {esCiclo ? (
          <Button
            title="Cambiar el día de hoy"
            variant="secondary"
            onPress={() => {
              setDiasAbiertos(false);
              setDayPickerOpen(true);
            }}
            style={{ marginTop: spacing.md }}
          />
        ) : null}
      </Sheet>

      {esCiclo ? (
        <Sheet
          visible={dayPickerOpen}
          onClose={() => setDayPickerOpen(false)}
          titulo={t('¿Qué día te toca hoy?')}
          descripcion={t('Si te has saltado un día o lo has cambiado, dile a la app por dónde vas.')}
        >
          {routine.days.map((d, i) => (
            <Button
              key={d.id}
              title={frase`Día ${i + 1}${d.name ? ` · ${d.name}` : ''}${d.isRest ? t(' (descanso)') : ''}`}
              variant={todaySession.cycleIndex === i ? 'primary' : 'secondary'}
              onPress={() => fijarHoy(i)}
              style={{ marginTop: spacing.sm }}
            />
          ))}
        </Sheet>
      ) : null}

      {day && profile ? (
        <ApuntarMarca
          visible={marcando !== null}
          onClose={() => setMarcando(null)}
          profile={profile}
          routine={routine}
          dayName={day.name}
          ejercicios={ejerciciosDelDia}
          medidaDe={medidaDe}
          inicial={marcando?.exerciseId}
          logs={logs}
          onGuardada={setLogs}
        />
      ) : null}
    </ScreenContainer>
  );
}

/** Volver, qué día es y los demás días del plan. */
function Cabecera({
  titulo,
  subtitulo,
  onVolver,
  onDias,
}: {
  titulo: string;
  subtitulo?: string;
  onVolver: () => void;
  onDias?: () => void;
}) {
  return (
    <View style={styles.cabecera}>
      <Pressable
        onPress={onVolver}
        style={styles.icono}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('Volver a Hoy')}
      >
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <View style={styles.cabeceraTextos}>
        <Text style={styles.cabeceraTitulo} numberOfLines={1}>
          {titulo}
        </Text>
        {subtitulo ? <Text style={styles.cabeceraSub}>{subtitulo}</Text> : null}
      </View>
      {onDias ? (
        <Pressable
          onPress={onDias}
          style={styles.icono}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Ver los otros días')}
        >
          <Ionicons name="calendar-outline" size={23} color={colors.text} />
        </Pressable>
      ) : (
        <View style={styles.icono} />
      )}
    </View>
  );
}

function FilasDeDias({
  dias,
  nombre,
  esHoy,
  activo,
  onElegir,
}: {
  dias: RoutineDay[];
  nombre: (d: RoutineDay, i: number) => string;
  esHoy: (d: RoutineDay, i: number) => boolean;
  activo: string | null;
  onElegir: (id: string) => void;
}) {
  return (
    <View>
      {dias.map((d, i) => (
        <Pressable
          key={d.id}
          onPress={() => onElegir(d.id)}
          style={({ pressed }) => [styles.filaDia, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          aria-selected={activo === d.id}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.filaDiaNombre, d.isRest && styles.filaDiaDescanso]}>{nombre(d, i)}</Text>
            <Text style={styles.filaDiaSub}>
              {[
                d.weekday !== undefined ? t(WEEKDAY_NAMES[d.weekday]) : null,
                d.optionalRest
                  ? t('descanso opcional')
                  : d.isRest
                    ? t('descanso')
                    : d.exercises.length === 1
                      ? t('1 ejercicio')
                      : frase`${d.exercises.length} ejercicios`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          {esHoy(d, i) ? <Text style={styles.hoy}>Hoy</Text> : null}
          {activo === d.id ? <Ionicons name="checkmark" size={20} color={colors.text} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md, marginTop: -spacing.sm },
  icono: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  cabeceraTextos: { flex: 1, alignItems: 'center' },
  cabeceraTitulo: { ...typography.h3, color: colors.text },
  cabeceraSub: { ...typography.small, color: colors.textMuted, textAlign: 'center' },
  pausa: { ...typography.body, color: colors.textMuted, marginBottom: spacing.md },
  grande: { ...typography.hero, color: colors.text, marginTop: spacing.lg },
  texto: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  resto: { marginTop: spacing.xl },
  indicaciones: { ...typography.body, fontSize: 17, lineHeight: 25, color: colors.text, marginBottom: spacing.lg },
  pie: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: spacing.sm },
  deshacer: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boton: {
    flex: 1,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  botonHecho: {
    flex: 1,
    height: 64,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonPulsado: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  botonTexto: { ...typography.h3, color: colors.onPrimary, ...tabularNums },
  filaDia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    minHeight: 64,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineFaint,
  },
  filaDiaNombre: { ...typography.h3, color: colors.text, fontFamily: fonts.semiBold },
  filaDiaDescanso: { color: colors.textMuted },
  filaDiaSub: { ...typography.small, color: colors.textMuted },
  hoy: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
});
