import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { Pastilla, detallesDe, type DatosDelEjercicio } from './EjercicioActual';
import { cuantoDe } from '../lib/emom';
import { bloquesDelDia, letraDe, seriesDe, vueltasDe, vueltasHechas, type SeriesHechas } from '../lib/entrenoDelDia';
import { frase } from '../lib/idioma';
import type { RoutineExercise } from '../lib/types';
import { colors, fonts, spacing, tabularNums, typography } from '../lib/theme';

/**
 * EL RESTO DEL DÍA, UNA LÍNEA POR EJERCICIO.
 *
 * Con `onElegir` (el entreno normal) tocar uno lo pone en grande: por si la
 * barra está ocupada y se hace antes el de abajo. Sin él (EMOM y todo el día,
 * que no van serie a serie) tocar abre ahí mismo cómo se hace y su técnica.
 */
export function ListaDelDia({
  ejercicios,
  hechas,
  datos,
  actual,
  onElegir,
  onMarca,
}: {
  ejercicios: RoutineExercise[];
  hechas?: SeriesHechas;
  datos: DatosDelEjercicio;
  /** El bloque que está en grande (su primer ejercicio): no se repite aquí. */
  actual?: number;
  onElegir?: (inicio: number) => void;
  onMarca: (ex: RoutineExercise) => void;
}) {
  const [abierto, setAbierto] = useState<string | null>(null);

  return (
    <View>
      {bloquesDelDia(ejercicios).map((b) => {
        if (b.inicio === actual) return null;
        const total = vueltasDe(ejercicios, b);
        const llevadas = hechas ? vueltasHechas(ejercicios, hechas, b) : 0;
        const terminado = llevadas >= total;
        return ejercicios.slice(b.inicio, b.fin + 1).map((ex, k) => {
          const i = b.inicio + k;
          const clave = ex.id ?? String(i);
          const letra = letraDe(ejercicios, i);
          const cuanto = cuantoDe(ex, datos.medidaDe(ex));
          const desplegado = !onElegir && abierto === clave;
          const detalles = detallesDe(ex, datos.objetivoDe(ex));
          const video = datos.videoDe(ex)?.trim();
          return (
            <View key={clave} style={k === 0 && styles.separada}>
              <Pressable
                onPress={() => (onElegir ? onElegir(b.inicio) : setAbierto(desplegado ? null : clave))}
                style={({ pressed }) => [styles.fila, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                accessibilityLabel={`${ex.name}, ${seriesDe(ex)} × ${cuanto}`}
                aria-expanded={onElegir ? undefined : desplegado}
              >
                {letra ? <Text style={styles.letra}>{letra}</Text> : null}
                <Text style={[styles.nombre, terminado && styles.apagado]} numberOfLines={2}>
                  {ex.name}
                </Text>
                <Text style={[styles.cuanto, terminado && styles.apagado]}>
                  {llevadas > 0 && !terminado ? frase`${llevadas} de ${total}` : `${seriesDe(ex)} × ${cuanto || '—'}`}
                </Text>
                {terminado ? <Ionicons name="checkmark" size={20} color={colors.textFaint} /> : null}
              </Pressable>
              {desplegado ? (
                <View style={styles.detalle}>
                  {detalles.length > 0 ? <Text style={styles.detalles}>{detalles.join('  ·  ')}</Text> : null}
                  {ex.notes ? <Text style={styles.nota}>{ex.notes}</Text> : null}
                  <View style={styles.acciones}>
                    {video ? (
                      <Pastilla
                        icono="play"
                        texto="Técnica"
                        etiqueta={frase`Técnica de ${ex.name}`}
                        onPress={() => datos.onVideo(video, ex.name)}
                      />
                    ) : null}
                    <Pastilla
                      icono="add"
                      texto="Apuntar marca"
                      etiqueta={frase`Apuntar una marca de ${ex.name}`}
                      onPress={() => onMarca(ex)}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          );
        });
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  separada: { borderTopWidth: 1, borderTopColor: colors.hairlineFaint },
  fila: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, minHeight: 58, paddingVertical: spacing.sm },
  letra: { ...typography.body, color: colors.textFaint, fontFamily: fonts.semiBold, width: 26 },
  nombre: { ...typography.h3, color: colors.text, fontFamily: fonts.semiBold, flex: 1 },
  cuanto: { ...typography.body, color: colors.textMuted, ...tabularNums },
  apagado: { color: colors.textFaint },
  detalle: { paddingBottom: spacing.md },
  detalles: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold },
  nota: { ...typography.body, color: colors.textMuted, marginTop: 2 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm + 2 },
});
