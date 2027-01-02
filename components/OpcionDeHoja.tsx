import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { t } from '../lib/idioma';
import { colors, spacing, typography } from '../lib/theme';

/** Una opción de la hoja del "+": icono, qué es y una línea que lo explica. */
export function OpcionDeHoja({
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
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.detalle}>{detalle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 76,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineFaint,
  },
  titulo: { ...typography.h3, color: colors.text },
  detalle: { ...typography.small, color: colors.textMuted },
});
