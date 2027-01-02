import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { t } from '../lib/idioma';
import { colors } from '../lib/theme';

/**
 * Encendido o apagado, en blanco y negro.
 *
 * El de serie salía verde azulado en la web (ahí el color del botón encendido
 * es otra propiedad) y blanco sobre blanco en el móvil. Este es el mismo en
 * los dos sitios: lleno cuando está puesto, hueco cuando no.
 */
export function Interruptor({
  value,
  onValueChange,
  etiqueta,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  etiqueta?: string;
}) {
  const x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [value, x]);
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      hitSlop={10}
      style={[styles.pista, value && styles.pistaSi]}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={etiqueta ? t(etiqueta) : undefined}
    >
      <Animated.View
        style={[
          styles.boton,
          value && styles.botonSi,
          { transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }] },
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pista: {
    width: 56,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.textFaint,
    paddingHorizontal: 3,
    justifyContent: 'center',
  },
  pistaSi: { backgroundColor: colors.primary, borderColor: colors.primary },
  boton: { width: 23, height: 23, borderRadius: 12, backgroundColor: colors.textMuted },
  botonSi: { backgroundColor: colors.onPrimary },
});
