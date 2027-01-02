import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../lib/idioma';
import { colors } from '../lib/theme';

/**
 * El botón redondo de las cabeceras: añadir (relleno) y "más opciones" (línea).
 *
 * Con el título a 36 puntos, un "+ Nuevo" escrito al lado partía "Biblioteca"
 * en dos líneas. Lo que dice la etiqueta lo lee quien use un lector de pantalla.
 */
export function BotonRedondo({
  icono = 'add',
  etiqueta,
  onPress,
  relleno = false,
}: {
  icono?: React.ComponentProps<typeof Ionicons>['name'];
  etiqueta: string;
  onPress: () => void;
  relleno?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.boton, relleno && styles.relleno, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
      accessibilityLabel={t(etiqueta)}
    >
      <Ionicons name={icono} size={relleno ? 28 : 22} color={relleno ? colors.onPrimary : colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  relleno: { backgroundColor: colors.primary, borderColor: colors.primary },
});
