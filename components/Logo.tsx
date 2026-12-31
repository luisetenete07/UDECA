import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { COLOR_DEL_LOGO, FIRMA, MARCA, MARCA_ABAJO, MARCA_ARRIBA } from '../lib/marca';
import { colors, fonts, spacing } from '../lib/theme';

/**
 * El logo: la S y, debajo, SENSE grande, en el blanco de la S, y
 * @luistenafit más pequeño. Lo mismo que se lee arriba a la izquierda dentro
 * de la app.
 */
const EMBLEMA = require('../assets/emblema.png');
/** Ancho entre alto de la S recortada (assets/emblema.png). */
const PROPORCION = 391 / 410;
export function Logo({ compact }: { compact?: boolean }) {
  return (
    <View
      style={compact ? styles.containerCompact : styles.container}
      accessibilityRole="header"
      accessibilityLabel={MARCA}
    >
      <Image
        source={EMBLEMA}
        style={compact ? styles.emblemaCompact : styles.emblema}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text style={[styles.arriba, compact && styles.arribaCompact]} numberOfLines={1}>
        {MARCA_ARRIBA}
      </Text>
      <Text style={[styles.abajo, compact && styles.abajoCompact]} numberOfLines={1}>
        {MARCA_ABAJO}
      </Text>
      {!compact ? <Text style={styles.credit}>{FIRMA}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  containerCompact: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  // Más alta de lo que parece hacer falta: las puntas de la S son muy finas y
  // se llevan parte del alto.
  emblema: { width: 104 * PROPORCION, height: 104, marginBottom: spacing.md },
  emblemaCompact: { width: 68 * PROPORCION, height: 68, marginBottom: spacing.sm },
  arriba: {
    fontSize: 34,
    fontFamily: fonts.display,
    letterSpacing: 5,
    color: COLOR_DEL_LOGO,
  },
  arribaCompact: { fontSize: 26, letterSpacing: 4 },
  abajo: {
    fontSize: 12,
    fontFamily: fonts.semiBold,
    letterSpacing: 0.6,
    color: colors.textMuted,
    marginTop: 2,
  },
  abajoCompact: { fontSize: 11, letterSpacing: 0.5 },
  credit: {
    fontSize: 11,
    fontFamily: fonts.body,
    color: colors.textFaint,
    marginTop: spacing.sm,
  },
});
