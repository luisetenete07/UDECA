import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { Card } from './Card';
import { FormularioDePeso, elegirFotoDePeso } from './FormularioDePeso';
import { RegistrosDePeso } from './RegistrosDePeso';
import { showToast } from './Toast';
import { confirmar } from '../lib/confirmar';
import { frase, t } from '../lib/idioma';
import { deleteWeightLog } from '../lib/firestore/weightLogs';
import { kgCorto } from '../lib/peso';
import { colors, radius, spacing, typography } from '../lib/theme';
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

  const elegirFoto = async () => {
    const elegida = await elegirFotoDePeso();
    if (elegida) setFoto(elegida);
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

      {foto && profile ? (
        <FormularioDePeso
          profile={profile}
          foto={foto}
          onFoto={setFoto}
          onCancelar={() => setFoto(null)}
          onGuardado={async () => {
            setFoto(null);
            await onCambio();
          }}
        />
      ) : (
        <Pressable
          onPress={elegirFoto}
          style={({ pressed }) => [styles.subir, pressed && styles.subirPulsado]}
          accessibilityRole="button"
          accessibilityLabel={t('Subir foto')}
        >
          <Ionicons name="camera-outline" size={26} color={colors.text} />
          <View style={{ flex: 1 }}>
            <Text style={styles.subirTexto}>Subir foto</Text>
            <Text style={styles.subirPista}>Después pones tu peso y un comentario. La fecha va sola.</Text>
          </View>
        </Pressable>
      )}

      <RegistrosDePeso logs={logs} onBorrarUltimo={borrar} />
    </Card>
  );
}

const styles = StyleSheet.create({
  tarjeta: { marginBottom: spacing.md },
  titulo: { ...typography.h2, color: colors.text, marginBottom: spacing.sm },
  subir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 76,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing.sm,
  },
  subirPulsado: { opacity: 0.7 },
  subirTexto: { ...typography.h3, color: colors.text },
  subirPista: { ...typography.small, color: colors.textMuted },
});
