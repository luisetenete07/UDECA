import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { t } from '../lib/idioma';
import { colors, spacing } from '../lib/theme';

/**
 * Volver, arriba a la izquierda y siempre igual: una flecha suelta, con sitio
 * de sobra para el dedo. `a` dice a dónde va, porque estas pantallas cuelgan
 * de una pestaña y "atrás" puede no ser la de la que se vino.
 */
export function Atras({ a }: { a: Href }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.navigate(a)}
      style={({ pressed }) => [styles.boton, pressed && { opacity: 0.6 }]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('Volver')}
    >
      <Ionicons name="chevron-back" size={28} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    width: 48,
    height: 48,
    // La flecha, alineada con el texto de debajo y no metida hacia dentro.
    marginLeft: -12,
    marginBottom: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
