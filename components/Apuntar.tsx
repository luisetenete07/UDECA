import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { ApuntarMarca } from './ApuntarMarca';
import { Chip, ChipRow } from './Chip';
import { FormularioDePeso, elegirFotoDePeso } from './FormularioDePeso';
import { HojaDeObjetivos } from './HojaDeObjetivos';
import { Sheet } from './Sheet';
import { showToast } from './Toast';
import { abrirApuntar, avisarDeGuardado, cerrarApuntar, useApuntar } from '../lib/apuntarStore';
import { useAuth } from '../lib/auth-context';
import { anclaDelAlumno } from '../lib/cycleAnchor';
import { getExerciseLibrary } from '../lib/firestore/exercises';
import { getActiveRoutineForClient } from '../lib/firestore/routines';
import { getWorkoutLogsForClient } from '../lib/firestore/workoutLogs';
import { frase, t } from '../lib/idioma';
import { resolveTodaySession } from '../lib/schedule';
import type { ExerciseMeasure, Routine, WorkoutLog } from '../lib/types';
import { colors, fieldLabel, spacing, typography } from '../lib/theme';

/**
 * EL "+": TODO LO QUE SE APUNTA, EN UN SOLO SITIO.
 *
 * Una marca estaba al final de Entreno, el peso en Progreso → Nutrición y los
 * objetivos en la portada: para apuntar algo había que saber en qué pantalla
 * vivía. Ahora es siempre el mismo botón, en el centro del menú, y se abre
 * encima de lo que se esté mirando.
 */
export function Apuntar() {
  const { profile } = useAuth();
  const { paso } = useApuntar();
  const [foto, setFoto] = useState<string | null>(null);

  if (!profile) return null;

  // La galería se abre desde el propio toque: el navegador no deja abrirla
  // después, desde otra pantalla.
  const pesoConFoto = async () => {
    const elegida = await elegirFotoDePeso();
    if (!elegida) return;
    setFoto(elegida);
    abrirApuntar('peso');
  };

  const cerrarPeso = () => {
    setFoto(null);
    cerrarApuntar();
  };

  return (
    <>
      <Sheet visible={paso === 'menu'} onClose={cerrarApuntar} titulo="Apuntar">
        <Opcion
          icono="trophy-outline"
          titulo="Una marca"
          detalle="Un récord en un ejercicio"
          onPress={() => abrirApuntar('marca')}
        />
        <Opcion icono="camera-outline" titulo="Peso con foto" detalle="La foto, tu peso y un comentario" onPress={pesoConFoto} />
        <Opcion
          icono="flag-outline"
          titulo="Mis objetivos"
          detalle="Corto, medio y largo plazo"
          onPress={() => abrirApuntar('objetivos')}
        />
      </Sheet>

      <Sheet visible={paso === 'peso' && !!foto} onClose={cerrarPeso} titulo="Peso con foto">
        {foto ? (
          <FormularioDePeso
            profile={profile}
            foto={foto}
            onFoto={setFoto}
            onCancelar={cerrarPeso}
            onGuardado={() => {
              avisarDeGuardado();
              cerrarPeso();
            }}
          />
        ) : null}
      </Sheet>

      <HojaDeObjetivos visible={paso === 'objetivos'} onClose={cerrarApuntar} />

      {paso === 'marca' ? <MarcaDeCualquierDia /> : null}
    </>
  );
}

/** La marca, eligiendo el día del plan: sale el de hoy, y se puede cambiar. */
function MarcaDeCualquierDia() {
  const { profile } = useAuth();
  const [datos, setDatos] = useState<{ routine: Routine; logs: WorkoutLog[]; medidas: Record<string, ExerciseMeasure> } | null>(null);
  const [diaId, setDiaId] = useState<string | null>(null);
  const uid = profile?.uid;

  useEffect(() => {
    if (!profile) return;
    let vivo = true;
    (async () => {
      const [routine, logs, biblioteca] = await Promise.all([
        getActiveRoutineForClient(profile.uid),
        getWorkoutLogsForClient(profile.uid).catch(() => [] as WorkoutLog[]),
        profile.trainerId ? getExerciseLibrary(profile.trainerId).catch(() => []) : Promise.resolve([]),
      ]);
      const conEjercicios = routine?.days.filter((d) => d.exercises.length > 0) ?? [];
      if (!vivo) return;
      if (!routine || conEjercicios.length === 0) {
        cerrarApuntar();
        showToast('Aún no tienes ejercicios en tu plan');
        return;
      }
      const alumno = await anclaDelAlumno(routine.id, profile).catch(() => null);
      if (!vivo) return;
      const hoy = resolveTodaySession(routine, { alumno, pausas: profile.planPauses }).day;
      setDiaId(hoy && hoy.exercises.length > 0 ? hoy.id : conEjercicios[0].id);
      setDatos({ routine, logs, medidas: Object.fromEntries(biblioteca.map((e) => [e.id, e.measure ?? 'reps'])) });
    })().catch(() => {
      if (!vivo) return;
      cerrarApuntar();
      showToast('No se pudo cargar tu plan. Inténtalo de nuevo.');
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  if (!profile || !datos) return null;
  const dias = datos.routine.days.filter((d) => d.exercises.length > 0);
  const dia = dias.find((d) => d.id === diaId) ?? dias[0];

  return (
    <ApuntarMarca
      visible
      onClose={cerrarApuntar}
      profile={profile}
      routine={datos.routine}
      dayName={dia.name}
      ejercicios={dia.exercises}
      medidaDe={(ex) => ex.measure ?? datos.medidas[ex.exerciseId]}
      logs={datos.logs}
      onGuardada={avisarDeGuardado}
      antes={
        dias.length > 1 ? (
          <View style={{ marginBottom: spacing.sm }}>
            <Text style={styles.rotulo}>Día</Text>
            <ChipRow>
              {dias.map((d) => (
                <Chip
                  key={d.id}
                  texto={d.name || frase`Día ${datos.routine.days.indexOf(d) + 1}`}
                  activo={d.id === dia.id}
                  onPress={() => setDiaId(d.id)}
                />
              ))}
            </ChipRow>
          </View>
        ) : null
      }
    />
  );
}

function Opcion({
  icono,
  titulo,
  detalle,
  onPress,
}: {
  icono: React.ComponentProps<typeof Ionicons>['name'];
  titulo: string;
  detalle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.opcion, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={t(titulo)}
    >
      <Ionicons name={icono} size={26} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={styles.opcionTitulo}>{titulo}</Text>
        <Text style={styles.opcionDetalle}>{detalle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rotulo: { ...fieldLabel },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 76,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineFaint,
  },
  opcionTitulo: { ...typography.h3, color: colors.text },
  opcionDetalle: { ...typography.small, color: colors.textMuted },
});
