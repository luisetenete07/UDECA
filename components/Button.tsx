import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './Texto';
import * as Haptics from 'expo-haptics';
import { colors, radius, spacing, typography } from '../lib/theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * Menos margen a los lados, para botones que van VARIOS EN UNA FILA.
   *
   * El relleno de siempre (24 a cada lado) está pensado para un botón que se
   * lee solo y ocupa el ancho. Metidos tres en una fila de móvil, esos 48
   * píxeles salen del texto: al botón le quedan sesenta y pocos para una
   * palabra que mide ochenta, y la palabra se corta.
   */
  compacto?: boolean;
  /**
   * Deja que la etiqueta ocupe dos líneas.
   *
   * Se pide a mano y no se da por defecto: un botón con el texto envuelto casi
   * siempre es un texto demasiado largo, y lo que hay que arreglar es el texto.
   * Pero hay etiquetas que llevan una fecha dentro —"Registrar el entreno del
   * 14 de agosto"— y esas no se pueden acortar sin quitarles lo que dicen.
   */
  dosLineas?: boolean;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  style,
  compacto,
  dosLineas,
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(
        variant === 'danger'
          ? Haptics.ImpactFeedbackStyle.Heavy
          : Haptics.ImpactFeedbackStyle.Light
      );
    }
    onPress();
  };

  const inner = loading ? (
    <ActivityIndicator color={variant === 'primary' ? colors.onPrimary : colors.text} />
  ) : (
    /*
     * Una línea, y sin partir palabras.
     *
     * Sin esto, un botón más estrecho que su texto no encoge la letra ni pone
     * puntos suspensivos: parte la palabra por donde le cabe. "Borrador" salía
     * como "Borrado" y una "r" suelta en la línea de abajo, que no se lee como
     * un texto largo sino como una app rota.
     *
     * Quien de verdad no quepa se corta con puntos suspensivos, que al menos
     * se entiende. Y para que no llegue a pasar, los botones que van en fila
     * llevan un ancho mínimo y la fila se parte en dos.
     */
    <Text
      style={[styles.text, variant === 'primary' && styles.textPrimary]}
      numberOfLines={dosLineas ? 2 : 1}
    >
      {title}
    </Text>
  );

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      role="button"
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.outer,
        isDisabled && styles.disabled,
        hovered && !isDisabled && styles.hovered,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      <View style={[styles.base, compacto && styles.baseCompacta, variantStyles[variant]]}>{inner}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Una pastilla, como las curvas del logo: se distingue de un vistazo de
  // cualquier otra cosa que haya en la pantalla.
  outer: {
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  base: {
    minHeight: 54,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  baseCompacta: { paddingHorizontal: spacing.sm },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  hovered: {
    opacity: 0.92,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    ...typography.h3,
    color: colors.text,
    letterSpacing: 0,
  },
  textPrimary: {
    color: colors.onPrimary,
  },
});

const variantStyles: Record<NonNullable<ButtonProps['variant']>, ViewStyle> = {
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.hairline },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.dangerMuted, borderWidth: 1, borderColor: colors.danger },
};
