import React from 'react';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { colors, fonts, radius } from '../lib/theme';

/**
 * Icono de pestaña. En la que estás, relleno y en blanco; en las demás, el
 * contorno en gris. Con `aviso`, el número de cosas sin ver.
 */
export function TabIcon({
  focused,
  color,
  outline,
  filled,
  aviso = 0,
}: {
  focused: boolean;
  color: ColorValue;
  outline: keyof typeof Ionicons.glyphMap;
  filled: keyof typeof Ionicons.glyphMap;
  aviso?: number;
}) {
  return (
    <View>
      <Ionicons name={focused ? filled : outline} size={24} color={color} />
      {aviso > 0 ? (
        <View style={styles.aviso}>
          <Text style={styles.numero} maxFontSizeMultiplier={1}>
            {aviso > 9 ? '9+' : String(aviso)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  aviso: {
    position: 'absolute',
    top: -5,
    left: 14,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numero: { fontSize: 10, lineHeight: 13, color: colors.onPrimary, fontFamily: fonts.heading },
});
