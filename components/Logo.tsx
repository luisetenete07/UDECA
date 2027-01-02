import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { COLOR_DEL_LOGO, MARCA, MARCA_ABAJO, MARCA_ARRIBA } from '../lib/marca';
import { colors, fonts, spacing, typography } from '../lib/theme';

/**
 * La firma en grande, en las puertas de la app: SENSE en blanco y
 * @luistenafit debajo. Sin la S pequeña al lado: en estas pantallas la S es la
 * cinta que va detrás (components/Cinta), y dos eses en la misma pantalla
 * eran una de más. Lo mismo que se lee arriba a la izquierda dentro de la app.
 */
export function Logo() {
  return (
    <View style={styles.container} accessibilityRole="header" accessibilityLabel={MARCA}>
      <Text style={styles.arriba} numberOfLines={1}>
        {MARCA_ARRIBA}
      </Text>
      <Text style={styles.abajo} numberOfLines={1}>
        {MARCA_ABAJO}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: spacing.lg },
  arriba: {
    fontSize: 30,
    lineHeight: 34,
    fontFamily: fonts.display,
    letterSpacing: 4,
    color: COLOR_DEL_LOGO,
  },
  abajo: { ...typography.body, color: colors.textMuted },
});
