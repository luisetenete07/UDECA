import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { frase, t } from '../lib/idioma';
import type { calentamientoParaVer } from '../lib/calentamiento';
import { colors, fonts, spacing, typography } from '../lib/theme';

/**
 * El calentamiento, antes del primer ejercicio: es lo que se hace ANTES.
 *
 * El que ha escrito Luis sale abierto; el de siempre, plegado. Y en cuanto se
 * hace la primera serie se pliega solo: ya no hace falta y quitaba de la vista
 * el ejercicio de ahora.
 */
export function CalentamientoDelDia({
  cal,
  empezado,
  onVideo,
}: {
  cal: NonNullable<ReturnType<typeof calentamientoParaVer>>;
  /** Ya ha hecho alguna serie. */
  empezado: boolean;
  onVideo: (url: string, titulo: string) => void;
}) {
  const [abierto, setAbierto] = useState(cal.propio && !empezado);
  useEffect(() => {
    setAbierto(cal.propio && !empezado);
  }, [cal.propio, empezado]);

  return (
    <View style={styles.caja}>
      <Pressable
        onPress={() => setAbierto((o) => !o)}
        style={styles.cabecera}
        hitSlop={6}
        accessibilityRole="button"
        aria-expanded={abierto}
      >
        <Text style={styles.titulo}>Calentamiento</Text>
        <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
      </Pressable>
      {abierto ? (
        <View style={styles.lista}>
          {cal.video ? (
            <Pressable
              onPress={() => onVideo(cal.video!, t('Calentamiento'))}
              style={styles.video}
              accessibilityRole="button"
            >
              <Ionicons name="play-circle" size={26} color={colors.text} />
              <Text style={styles.videoTexto}>Ver el vídeo de calentamiento</Text>
            </Pressable>
          ) : null}
          {cal.nota ? <Text style={styles.nota}>{cal.nota}</Text> : null}
          {cal.pasos.map((paso, i) => (
            <View key={i} style={styles.paso}>
              <Text style={styles.numero}>{i + 1}</Text>
              <Text style={styles.texto}>
                {paso.texto}
                {paso.cuanto ? <Text style={styles.cuanto}>{` · ${paso.cuanto}`}</Text> : null}
              </Text>
              {paso.video ? (
                <Pressable
                  onPress={() => onVideo(paso.video!, paso.texto)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={frase`Vídeo de ${paso.texto}`}
                >
                  <Ionicons name="play-circle-outline" size={26} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { borderBottomWidth: 1, borderBottomColor: colors.hairlineFaint, marginBottom: spacing.lg },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52 },
  titulo: { ...typography.h3, color: colors.text },
  lista: { paddingBottom: spacing.md, gap: spacing.sm + 2 },
  paso: { flexDirection: 'row', gap: spacing.sm + 4, alignItems: 'flex-start' },
  numero: { ...typography.body, color: colors.textFaint, fontFamily: fonts.semiBold, width: 18 },
  texto: { ...typography.body, color: colors.textMuted, flex: 1 },
  cuanto: { color: colors.text, fontFamily: fonts.semiBold },
  nota: { ...typography.body, color: colors.text },
  video: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: 44 },
  videoTexto: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold, flex: 1 },
});
