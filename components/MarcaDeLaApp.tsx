import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { ARROBA, COLOR_DEL_LOGO, MARCA, MARCA_CORTA } from '../lib/marca';
import { useLayout } from '../lib/responsive';
import { colors, fonts, spacing } from '../lib/theme';

/** Ancho entre alto de la S recortada (assets/emblema.png). */
const PROPORCION = 391 / 410;

/**
 * La firma de la app arriba a la izquierda: la S del logo, SENSE y, debajo,
 * @luistenafit.
 *
 * Lo pidió Luis tal cual: es su app, y lo primero que se lee al abrirla tiene
 * que ser suyo. Antes, en ese sitio ponía el nombre largo de la app y debajo el
 * rol de la cuenta ("Entrenador", "Alumno"): un rótulo de plataforma, no de
 * una persona.
 *
 * `tamano`: 'barra' para la columna lateral del ordenador, 'movil' para la
 * cabecera del inicio en el teléfono.
 */
export function MarcaDeLaApp({ tamano = 'barra' }: { tamano?: 'barra' | 'movil' }) {
  const movil = tamano === 'movil';
  // Tan alta como las dos líneas de texto: sus puntas finas se llevan parte.
  const alto = movil ? 42 : 46;
  return (
    <View style={styles.fila} accessible accessibilityLabel={`${MARCA}, ${ARROBA}`}>
      <Image
        source={require('../assets/emblema.png')}
        style={{ width: alto * PROPORCION, height: alto }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <View>
        {/* Nombres propios: no están en el diccionario, salen tal cual. */}
        <Text style={[styles.nombre, movil && styles.nombreMovil]} numberOfLines={1}>
          {MARCA_CORTA}
        </Text>
        <Text style={[styles.arroba, movil && styles.arrobaMovil]} numberOfLines={1}>
          {ARROBA}
        </Text>
      </View>
    </View>
  );
}

/**
 * La misma firma encima del inicio, pero solo en el teléfono. En el ordenador
 * y la tableta ya está en la barra lateral, justo a la izquierda: repetirla en
 * la pantalla sería ponerla dos veces una al lado de la otra.
 */
export function MarcaDeLaAppEnMovil() {
  const { sidebar } = useLayout();
  if (sidebar) return null;
  return (
    <View style={styles.enMovil}>
      <MarcaDeLaApp tamano="movil" />
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  nombre: {
    fontSize: 20,
    fontFamily: fonts.display,
    letterSpacing: 3.5,
    color: COLOR_DEL_LOGO,
  },
  nombreMovil: { fontSize: 18, letterSpacing: 3 },
  arroba: {
    fontSize: 12,
    fontFamily: fonts.semiBold,
    letterSpacing: 0.4,
    color: colors.textMuted,
    marginTop: 1,
  },
  arrobaMovil: { fontSize: 12 },
  enMovil: { marginBottom: spacing.lg },
});
