import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { Card } from './Card';
import { TextField } from './TextField';
import { RegistrosDePeso } from './RegistrosDePeso';
import { showToast } from './Toast';
import { confirmar } from '../lib/confirmar';
import { frase, t } from '../lib/idioma';
import { createWeightLog, deleteWeightLog } from '../lib/firestore/weightLogs';
import { guardarFotoDePeso } from '../lib/firestore/fotosDePeso';
import { pickWeightPhoto } from '../lib/image';
import { kgCorto, pesoDeTexto } from '../lib/peso';
import { colors, fonts, radius, spacing, typography } from '../lib/theme';
import type { UserProfile, WeightLog } from '../lib/types';

/**
 * EL PESO, COMO LO QUIERE LUIS: UNA FOTO, Y CON ELLA EL PESO Y UN COMENTARIO.
 *
 * Nada de gráfica, ni de cambios de la semana o del mes, ni de "te quedan X kg".
 * Lo que hay es un botón: "Subir foto". Al elegirla aparecen el peso y un
 * comentario, y se guarda. La fecha la pone la app, que es la del momento en
 * que se sube.
 *
 * El peso es obligatorio: un registro de peso sin peso no le dice nada a Luis.
 * El comentario no ("hoy me noto hinchado", "después de vacaciones").
 *
 * Debajo, lo que ya ha subido (components/RegistrosDePeso), lo mismo que ve
 * Luis en la ficha, con el último a mano para deshacerlo si se equivocó.
 */
export function BloqueDePeso({
  profile,
  logs,
  onCambio,
  /** En Progreso el título sobra: ya lo dice la pestaña. */
  conTitulo = true,
}: {
  profile: UserProfile | null | undefined;
  logs: WeightLog[];
  /** Se llama tras guardar o borrar, para que el padre recargue lo suyo. */
  onCambio: () => void | Promise<void>;
  conTitulo?: boolean;
}) {
  const [foto, setFoto] = useState<string | null>(null);
  const [peso, setPeso] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const elegirFoto = async () => {
    try {
      const elegida = await pickWeightPhoto();
      if (elegida) {
        setFoto(elegida);
        setError(null);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo abrir la foto');
    }
  };

  const cancelar = () => {
    setFoto(null);
    setPeso('');
    setNota('');
    setError(null);
  };

  const guardar = async () => {
    if (!profile || !foto) return;
    const kg = pesoDeTexto(peso);
    if (kg === undefined) {
      setError('Escribe tu peso en kg (por ejemplo, 66,4).');
      return;
    }
    setError(null);
    setGuardando(true);
    try {
      // La fecha, sola: la del momento en que se sube.
      const fecha = Date.now();
      const id = await createWeightLog({
        trainerId: profile.trainerId ?? '',
        clientId: profile.uid,
        date: fecha,
        weightKg: kg,
        notes: nota.trim() || undefined,
        conFoto: true,
      });
      // El peso ya está guardado: si la foto falla, se dice, pero el peso no
      // se pierde por ella.
      await guardarFotoDePeso(id, {
        clientId: profile.uid,
        trainerId: profile.trainerId ?? '',
        date: fecha,
        foto,
      }).catch(() => showToast('El peso se ha guardado, pero la foto no. Inténtalo otra vez.'));
      cancelar();
      await onCambio();
      showToast('Guardado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  // Solo se deshace el último: es el que se acaba de subir mal.
  const borrar = async (log: WeightLog) => {
    if (!(await confirmar(frase`¿Borrar el registro de ${kgCorto(log.weightKg)} kg?`))) return;
    try {
      await deleteWeightLog(log.id, log.conFoto);
      await onCambio();
      showToast('Registro borrado');
    } catch {
      showToast('No se pudo borrar');
    }
  };

  return (
    <Card style={styles.tarjeta}>
      {conTitulo ? <Text style={styles.titulo}>Mi peso</Text> : null}

      {!foto ? (
        <>
          <Pressable
            onPress={elegirFoto}
            style={({ pressed }) => [styles.subir, pressed && styles.subirPulsado]}
            accessibilityRole="button"
            accessibilityLabel={t('Subir foto')}
          >
            <View style={styles.subirIcono}>
              <Ionicons name="camera" size={22} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.subirTexto}>Subir foto</Text>
              <Text style={styles.subirPista}>Después pones tu peso y un comentario. La fecha va sola.</Text>
            </View>
          </Pressable>
        </>
      ) : (
        // Con la foto elegida: la foto, el peso y el comentario.
        <View style={styles.formulario}>
          <View style={styles.fotoFila}>
            <Pressable onPress={elegirFoto} accessibilityRole="button" accessibilityLabel={t('Cambiar la foto')}>
              <Image source={{ uri: foto }} style={styles.fotoElegida} resizeMode="cover" />
            </Pressable>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <TextField
                label="Peso (kg)"
                placeholder="Ej. 66,4"
                keyboardType="decimal-pad"
                value={peso}
                onChangeText={setPeso}
                autoFocus
                containerStyle={{ marginBottom: 0 }}
              />
              <Pressable onPress={elegirFoto} hitSlop={6} style={styles.enlace}>
                <Ionicons name="refresh" size={13} color={colors.primary} />
                <Text style={[styles.enlaceTexto, { color: colors.primary }]}>Cambiar la foto</Text>
              </Pressable>
            </View>
          </View>
          <TextField
            label="Comentario"
            placeholder="Cómo te ves, cómo te notas… (opcional)"
            value={nota}
            onChangeText={setNota}
            multiline
            numberOfLines={2}
            containerStyle={{ marginBottom: 0, marginTop: spacing.sm }}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.acciones}>
            <Button title="Cancelar" variant="secondary" onPress={cancelar} style={styles.accion} />
            <Button title="Guardar" onPress={guardar} loading={guardando} style={styles.accion} />
          </View>
        </View>
      )}

      <RegistrosDePeso logs={logs} onBorrarUltimo={borrar} />
    </Card>
  );
}

const styles = StyleSheet.create({
  tarjeta: { marginBottom: spacing.md },
  titulo: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
  subir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.primaryMuted,
  },
  subirPulsado: { opacity: 0.85 },
  subirIcono: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subirTexto: { ...typography.body, color: colors.text, fontFamily: fonts.heading },
  subirPista: { ...typography.small, color: colors.textMuted, marginTop: 2 },
  formulario: { marginBottom: spacing.xs },
  fotoFila: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  fotoElegida: {
    width: 96,
    height: 128,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surfaceAlt,
  },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, alignSelf: 'flex-start' },
  enlaceTexto: { ...typography.small, fontSize: 12, color: colors.textMuted, fontFamily: fonts.semiBold },
  acciones: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  accion: { flex: 1 },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.sm },
});
