import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { abrirApuntar } from '../lib/apuntarStore';
import { t } from '../lib/idioma';
import { useLayout } from '../lib/responsive';
import { colors, fonts, radius, spacing, typography } from '../lib/theme';

/**
 * El "+" del menú: un círculo blanco en el centro, que es donde llega el
 * pulgar. En el ordenador, una pastilla más en la columna de la izquierda.
 */
export function BotonDeApuntar({ texto = 'Apuntar' }: { texto?: string }) {
  const { sidebar } = useLayout();
  return (
    <View style={sidebar ? styles.sitioLateral : styles.sitio}>
      <Pressable
        onPress={() => abrirApuntar()}
        style={({ pressed }) => [sidebar ? styles.pastilla : styles.circulo, pressed && { opacity: 0.8 }]}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t(texto)}
      >
        <Ionicons name="add" size={sidebar ? 22 : 30} color={colors.onPrimary} />
        {sidebar ? <Text style={styles.texto}>{texto}</Text> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sitio: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: -6 },
  sitioLateral: { paddingVertical: spacing.sm },
  circulo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilla: {
    flexDirection: 'row',
    gap: spacing.xs,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texto: { ...typography.body, color: colors.onPrimary, fontFamily: fonts.semiBold },
});
