import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Chip, ChipRow } from './Chip';
import { DateField } from './DateField';
import { Sheet } from './Sheet';
import { Text } from './Texto';
import { TextField } from './TextField';
import { showToast } from './Toast';
import { OpcionDeHoja } from './OpcionDeHoja';
import { abrirApuntar, avisarDeGuardado, cerrarApuntar, useApuntar } from '../lib/apuntarStore';
import { useAuth } from '../lib/auth-context';
import { inicioDelDia, masDias } from '../lib/fechas';
import { createCoachTask } from '../lib/firestore/coachTasks';
import { getClientsForTrainer } from '../lib/firestore/users';
import { t } from '../lib/idioma';
import type { UserProfile } from '../lib/types';
import { colors, fieldLabel, fonts, spacing, typography } from '../lib/theme';

/**
 * EL "+" DE LUIS: LO QUE HACE CADA DÍA, DESDE CUALQUIER PANTALLA.
 *
 * Cambiar la rutina de alguien eran tres pantallas (Clientes, su ficha, Entreno
 * y el botón), y para programar una llamada grupal había que saber que vive
 * dentro del calendario. Es el mismo botón que tienen los alumnos, en el mismo
 * sitio, con las cosas de él.
 */
export function ApuntarDelCoach() {
  const router = useRouter();
  const { paso } = useApuntar();

  const ir = (ruta: string) => {
    cerrarApuntar();
    router.push(ruta as never);
  };

  return (
    <>
      <Sheet visible={paso === 'menu'} onClose={cerrarApuntar} titulo="Crear">
        <OpcionDeHoja
          icono="barbell-outline"
          titulo="La rutina de un alumno"
          detalle="Elige a quién y cámbiala"
          onPress={() => abrirApuntar('rutina')}
        />
        <OpcionDeHoja
          icono="checkmark-circle-outline"
          titulo="Algo que hacer"
          detalle="Con día o sin él"
          onPress={() => abrirApuntar('tarea')}
        />
        <OpcionDeHoja
          icono="call-outline"
          titulo="Una llamada grupal"
          detalle="Avisa a todos tus alumnos"
          onPress={() => ir('/(trainer)/llamadas?grupal=nueva')}
        />
        <OpcionDeHoja
          icono="videocam-outline"
          titulo="Un ejercicio"
          detalle="Con su vídeo de técnica"
          onPress={() => ir('/(trainer)/exercises/new')}
        />
        <OpcionDeHoja
          icono="school-outline"
          titulo="Un curso"
          detalle="Módulos, clases y material"
          onPress={() => ir('/(trainer)/courses/new')}
        />
      </Sheet>

      {paso === 'rutina' ? <ElegirAlumno onElegir={(id) => ir(`/(trainer)/clients/${id}/routine`)} /> : null}
      {paso === 'tarea' ? <NuevaTarea /> : null}
    </>
  );
}

/** A quién: la lista entera, y con muchos alumnos, un buscador. */
function ElegirAlumno({ onElegir }: { onElegir: (id: string) => void }) {
  const { profile } = useAuth();
  const [alumnos, setAlumnos] = useState<UserProfile[] | null>(null);
  const [busca, setBusca] = useState('');
  const uid = profile?.uid;

  useEffect(() => {
    if (!uid) return;
    let vivo = true;
    getClientsForTrainer(uid)
      .then((l) => vivo && setAlumnos([...l].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))))
      .catch(() => {
        if (!vivo) return;
        cerrarApuntar();
        showToast('No se pudo cargar la lista');
      });
    return () => {
      vivo = false;
    };
  }, [uid]);

  const q = busca.trim().toLowerCase();
  const visibles = (alumnos ?? []).filter((a) => (a.name ?? '').toLowerCase().includes(q));

  return (
    <Sheet visible onClose={cerrarApuntar} titulo="¿La rutina de quién?">
      {alumnos && alumnos.length > 6 ? (
        <TextField placeholder="Buscar alumno..." value={busca} onChangeText={setBusca} autoCorrect={false} />
      ) : null}
      {alumnos === null ? <Text style={styles.vacio}>Cargando...</Text> : null}
      {alumnos && visibles.length === 0 ? (
        <Text style={styles.vacio}>{alumnos.length === 0 ? 'Aún no tienes alumnos' : 'Sin resultados'}</Text>
      ) : null}
      {visibles.map((a) => (
        <Pressable
          key={a.uid}
          onPress={() => onElegir(a.uid)}
          style={({ pressed }) => [styles.alumno, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
        >
          <Avatar name={a.name} photoURL={a.photoURL} size={42} />
          <Text style={styles.nombre} numberOfLines={1}>
            {a.name}
          </Text>
          <Ionicons name="chevron-forward" size={20} color={colors.textFaint} />
        </Pressable>
      ))}
    </Sheet>
  );
}

type Cuando = 'sin' | 'hoy' | 'manana' | 'otro';

/** Una tarea: sin día va a Pendientes; con día, al calendario. */
function NuevaTarea() {
  const { profile } = useAuth();
  const [titulo, setTitulo] = useState('');
  const [cuando, setCuando] = useState<Cuando>('sin');
  const hoy = inicioDelDia(Date.now());
  const [otro, setOtro] = useState(() => masDias(hoy, 2));
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    const texto = titulo.trim();
    if (!profile || !texto || guardando) return;
    setGuardando(true);
    const dia = cuando === 'hoy' ? hoy : cuando === 'manana' ? masDias(hoy, 1) : otro;
    try {
      await createCoachTask({
        trainerId: profile.uid,
        title: texto,
        done: false,
        order: Date.now(),
        ...(cuando === 'sin' ? { scope: 'pending' as const } : { scope: 'day' as const, dueDate: dia }),
      });
      avisarDeGuardado();
      cerrarApuntar();
      showToast('Apuntado');
    } catch {
      setGuardando(false);
      showToast('No se pudo guardar');
    }
  };

  const OPCIONES: [Cuando, string][] = [
    ['sin', t('Sin día')],
    ['hoy', t('Hoy')],
    ['manana', t('Mañana')],
    ['otro', t('Otro día')],
  ];

  return (
    <Sheet visible onClose={cerrarApuntar} titulo="Algo que hacer">
      <TextField
        placeholder="Ej. Grabar la técnica del front"
        value={titulo}
        onChangeText={setTitulo}
        onSubmitEditing={guardar}
        returnKeyType="done"
        autoFocus
      />
      <Text style={styles.rotulo}>Para cuándo</Text>
      <ChipRow>
        {OPCIONES.map(([v, texto]) => (
          <Chip key={v} texto={texto} activo={cuando === v} onPress={() => setCuando(v)} />
        ))}
      </ChipRow>
      {cuando === 'otro' ? (
        <View style={{ marginTop: spacing.md }}>
          <DateField value={otro} onChange={setOtro} showToday={false} />
        </View>
      ) : null}
      <Button title="Apuntar" onPress={guardar} loading={guardando} disabled={!titulo.trim()} style={{ marginTop: spacing.lg }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  rotulo: { ...fieldLabel },
  vacio: { ...typography.body, color: colors.textMuted, paddingVertical: spacing.md },
  alumno: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 66,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineFaint,
  },
  nombre: { ...typography.h3, color: colors.text, fontFamily: fonts.semiBold, flex: 1 },
});
