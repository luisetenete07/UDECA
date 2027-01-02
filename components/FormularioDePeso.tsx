import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { TextField } from './TextField';
import { showToast } from './Toast';
import { t } from '../lib/idioma';
import { createWeightLog } from '../lib/firestore/weightLogs';
import { guardarFotoDePeso } from '../lib/firestore/fotosDePeso';
import { pickWeightPhoto } from '../lib/image';
import { pesoDeTexto } from '../lib/peso';
import { colors, fonts, radius, spacing, typography } from '../lib/theme';
import type { UserProfile } from '../lib/types';

/** Abre la galería o la cámara. Null si se echa atrás. */
export async function elegirFotoDePeso(): Promise<string | null> {
  try {
    return (await pickWeightPhoto()) ?? null;
  } catch (e) {
    showToast(e instanceof Error ? e.message : 'No se pudo abrir la foto');
    return null;
  }
}

/**
 * Con la foto ya elegida: el peso y un comentario. Nada más, y la fecha la
 * pone la app. Es el mismo en el "+" del menú y en Progreso → Nutrición.
 *
 * El peso es obligatorio: un registro de peso sin peso no le dice nada a Luis.
 * El comentario no ("hoy me noto hinchado", "después de vacaciones").
 */
export function FormularioDePeso({
  profile,
  foto,
  onFoto,
  onCancelar,
  onGuardado,
}: {
  profile: UserProfile;
  foto: string;
  onFoto: (foto: string) => void;
  onCancelar: () => void;
  onGuardado: () => void | Promise<void>;
}) {
  const [peso, setPeso] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const otraFoto = async () => {
    const elegida = await elegirFotoDePeso();
    if (elegida) onFoto(elegida);
  };

  const guardar = async () => {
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
      await onGuardado();
      showToast('Guardado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Inténtalo de nuevo.');
      setGuardando(false);
    }
  };

  return (
    <View style={styles.formulario}>
      <View style={styles.fotoFila}>
        <Pressable onPress={otraFoto} accessibilityRole="button" accessibilityLabel={t('Cambiar la foto')}>
          <Image source={{ uri: foto }} style={styles.foto} resizeMode="cover" />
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
          <Pressable onPress={otraFoto} hitSlop={6} style={styles.enlace}>
            <Ionicons name="refresh" size={15} color={colors.text} />
            <Text style={styles.enlaceTexto}>Cambiar la foto</Text>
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
        <Button title="Cancelar" variant="secondary" onPress={onCancelar} style={styles.accion} />
        <Button title="Guardar" onPress={guardar} loading={guardando} style={styles.accion} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formulario: { marginBottom: spacing.xs },
  fotoFila: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  foto: { width: 104, height: 138, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  enlace: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, alignSelf: 'flex-start' },
  enlaceTexto: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  acciones: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  accion: { flex: 1 },
  error: { ...typography.small, color: colors.danger, marginTop: spacing.sm },
});
