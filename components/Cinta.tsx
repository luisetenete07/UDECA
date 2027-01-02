import React from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { gradients } from '../lib/theme';

/** Ancho entre alto de assets/cinta.webp (la escribe scripts/hacer-logos.py). */
export const PROPORCION_DE_LA_CINTA = 1400 / 1464;

const IMAGEN = require('../assets/cinta.webp');

/**
 * LA CINTA DEL LOGO, EN GRANDE: LO QUE HACE QUE LA APP SEA SENSE.
 *
 * Es la S del logo a toda pantalla, sobre el mismo negro puro que la app, así
 * que no tiene borde ni recuadro. Dos usos:
 *
 *  - `portada`: arriba de una pantalla, grande y a plena luz, y se funde en el
 *    negro para dejar leer el título que va encima.
 *  - `fondo`: entera y muy tenue, detrás de lo que se está leyendo. Da
 *    ambiente sin competir con los números.
 *
 * No se toca ni se lee en voz alta: es decoración.
 */
export function Cinta({ tipo, alto = 470 }: { tipo: 'portada' | 'fondo'; alto?: number }) {
  const { width } = useWindowDimensions();

  if (tipo === 'fondo') {
    const ancho = Math.min(Math.max(width * 1.25, 480), 900);
    return (
      <View style={styles.capa} pointerEvents="none" aria-hidden>
        <Image
          source={IMAGEN}
          style={{
            position: 'absolute',
            width: ancho,
            height: ancho / PROPORCION_DE_LA_CINTA,
            top: 40,
            left: (width - ancho) / 2,
            opacity: 0.13,
          }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }

  // En el móvil sale más ancha que la pantalla y se corta a los lados: se ve la
  // curva, no un logo puesto en el medio.
  const ancho = Math.min(Math.max(width * 1.3, 500), 760);
  return (
    <View style={[styles.portada, { height: alto }]} pointerEvents="none" aria-hidden>
      <Image
        source={IMAGEN}
        style={{
          position: 'absolute',
          width: ancho,
          height: ancho / PROPORCION_DE_LA_CINTA,
          // Por debajo de la firma y de la foto: blanco sobre blanco no se lee.
          top: 34,
          right: width < 700 ? -ancho * 0.26 : Math.max((width - 980) / 2, 0),
        }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <LinearGradient
        colors={gradients.fundido}
        locations={[0.2, 0.68, 0.98]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  portada: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});
