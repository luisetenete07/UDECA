import React, { createContext, useContext } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../lib/theme';

/**
 * SIN CAJAS, DEL LADO DEL ALUMNO.
 *
 * Luis eligió "Cinta negra": negro entero, letras grandes y nada de tarjetas.
 * Una pantalla con seis cajas son seis cosas pidiendo lo mismo, y dentro de
 * las cajas había más cajas. Con esto puesto (en app/(client)/_layout.tsx),
 * lo que era una tarjeta pasa a ser una sección: una línea fina arriba y aire.
 * El panel del entrenador sigue con las suyas hasta que le toque.
 */
const SinCajas = createContext(false);

export function SinTarjetas({ children }: { children: React.ReactNode }) {
  return <SinCajas.Provider value={true}>{children}</SinCajas.Provider>;
}

export function useSinTarjetas(): boolean {
  return useContext(SinCajas);
}

export function Card({
  children,
  style,
  accent,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Destacada: una línea más clara. */
  accent?: boolean;
}) {
  const plana = useSinTarjetas();
  return (
    <View style={[plana ? styles.plana : styles.card, accent && styles.accent, style]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    // Más aire dentro: la tarjeta respira y el contenido deja de tocar el borde.
    padding: spacing.lg - 2,
  },
  plana: {
    borderTopWidth: 1,
    borderColor: colors.hairlineFaint,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  accent: { borderColor: colors.hairline },
});
