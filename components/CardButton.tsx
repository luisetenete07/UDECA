import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSinTarjetas } from './Card';
import { colors, radius, spacing } from '../lib/theme';

interface CardButtonProps {
  children: React.ReactNode;
  onPress: () => void;
  /** Mantener pulsado: atajo a las acciones rápidas de esa tarjeta. */
  onLongPress?: () => void;
  delayLongPress?: number;
  /** Destacada: una línea más clara. */
  accent?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}

/**
 * Tarjeta que se puede pulsar, con los estados que se esperan de un producto
 * cuidado: reposo, cursor encima y pulsada.
 *
 * Existe porque hasta ahora las listas eran `<Pressable><Card>…</Card></Pressable>`
 * sin ninguna respuesta visual: en el ordenador no había forma de saber que una
 * fila era pulsable hasta hacer clic, y en el móvil no se notaba el toque. Es de
 * las cosas que no se saben nombrar cuando faltan, pero que separan una app que
 * parece terminada de una que no.
 *
 * Al pasar el cursor se aclara la superficie y el borde en vez de mover la
 * tarjeta: un desplazamiento haría "saltar" las filas de una lista larga.
 */
export function CardButton({
  children,
  onPress,
  onLongPress,
  delayLongPress,
  accent,
  style,
  disabled,
}: CardButtonProps) {
  // Del lado del alumno, una fila entre líneas (ver Card.tsx).
  const plana = useSinTarjetas();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      disabled={disabled}
      role="button"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        plana ? styles.plana : styles.card,
        accent && styles.accent,
        hovered && !disabled && (plana ? styles.planaTocada : styles.hovered),
        pressed && !disabled && (plana ? styles.planaTocada : styles.pressed),
        disabled && styles.disabled,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  plana: {
    borderTopWidth: 1,
    borderColor: colors.hairlineFaint,
    paddingVertical: spacing.md,
  },
  planaTocada: { opacity: 0.7 },
  accent: { borderColor: colors.hairline },
  hovered: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.hairline,
  },
  pressed: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.hairline,
    opacity: 0.92,
  },
  disabled: { opacity: 0.5 },
});
