import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Texto';
import { textoDeDescanso } from '../lib/combinarRutinas';
import { cifraGrande, letraDe, seriesDe, vueltasDe, vueltasHechas, type SeriesHechas } from '../lib/entrenoDelDia';
import { frase, t } from '../lib/idioma';
import { esSuperserie, type Bloque } from '../lib/superserie';
import { clusterBlocks, GRIP_LABEL, resolveLoad, type ExerciseMeasure, type RoutineExercise } from '../lib/types';
import { colors, fonts, radius, spacing, tabularNums, typography } from '../lib/theme';

/** Lo que necesita saber de cada ejercicio quien lo pinta. */
export interface DatosDelEjercicio {
  medidaDe: (ex: RoutineExercise) => ExerciseMeasure | undefined;
  /** "RIR 1", "RPE 8"… o null si no se enseña o no lleva. */
  objetivoDe: (ex: RoutineExercise) => string | null;
  /** El vídeo de técnica, si Luis lo puso. */
  videoDe: (ex: RoutineExercise) => string | undefined;
  onVideo: (url: string, titulo: string) => void;
}

/** Lo que cambia cómo se hace: lastre, agarre, clúster, esfuerzo, objetivo. */
export function detallesDe(ex: RoutineExercise, objetivo: string | null): string[] {
  const carga = resolveLoad(ex);
  return [
    carga === 'weighted' ? t('Lastrado') : carga === 'assisted' ? t('Con goma') : null,
    objetivo,
    ex.grip ? frase`Agarre ${GRIP_LABEL[ex.grip].toLowerCase()}` : null,
    // El clúster cambia cómo se hace cada serie: tiene que verse.
    ex.cluster
      ? frase`En clúster: ${clusterBlocks(ex.cluster)} bloques, ${ex.cluster.restSeconds} s entre bloques`
      : null,
    ex.goal ? frase`Objetivo: ${ex.goal}` : null,
  ].filter((x): x is string => !!x);
}

/** Cuanto más larga la cifra, más pequeña: "6" se ve a tres metros, "8 + 8" a dos. */
function tamanoDeCifra(cifra: string, junto: boolean): number {
  const n = cifra.length;
  const base = n <= 2 ? 118 : n <= 3 ? 100 : n <= 5 ? 78 : n <= 8 ? 54 : 34;
  return junto ? Math.round(base * 0.56) : base;
}

/**
 * EL EJERCICIO DE AHORA, EN GRANDE.
 *
 * El móvil está apoyado en el suelo y se mira entre serie y serie: el nombre,
 * cuántas repeticiones y por qué serie va se leen sin acercarse. Lo demás
 * (agarre, lastre, la nota de Luis, la técnica) está debajo, para cuando se
 * coge el móvil.
 *
 * En una superserie van los dos juntos, A1 y A2, porque se hacen seguidos: no
 * hay que volver al móvil entre uno y otro.
 */
export function EjercicioActual({
  ejercicios,
  bloque,
  hechas,
  datos,
  onMarca,
}: {
  ejercicios: RoutineExercise[];
  bloque: Bloque;
  hechas: SeriesHechas;
  datos: DatosDelEjercicio;
  /** Apuntar una marca de este ejercicio. */
  onMarca: (ex: RoutineExercise) => void;
}) {
  const juntos = esSuperserie(bloque);
  const total = vueltasDe(ejercicios, bloque);
  const llevadas = vueltasHechas(ejercicios, hechas, bloque);
  const suyos = ejercicios.slice(bloque.inicio, bloque.fin + 1);
  const transicion = suyos[1]?.transicionSegundos;
  const terminado = llevadas >= total;

  // Por qué serie va, pegado a la cifra: es lo otro que se mira desde lejos.
  const series = (
    <View style={styles.series} accessible accessibilityLabel={frase`${llevadas} de ${total} series`}>
      <Text style={styles.porDonde}>
        {terminado
          ? t('Terminado')
          : juntos
            ? frase`Vuelta ${llevadas + 1} de ${total}`
            : frase`Serie ${llevadas + 1} de ${total}`}
      </Text>
      <View style={styles.tramos}>
        {Array.from({ length: total }, (_, n) => (
          <View
            key={n}
            style={[styles.tramo, n < llevadas && styles.tramoHecho, n === llevadas && styles.tramoAhora]}
          />
        ))}
      </View>
    </View>
  );

  return (
    <View>
      {juntos ? (
        <Text style={styles.superserie}>
          {transicion
            ? frase`Superserie · ${textoDeDescanso(transicion)} para cambiar`
            : t('Superserie · sin descanso entre ellos')}
        </Text>
      ) : null}
      {juntos ? series : null}

      {suyos.map((ex, k) => {
        const i = bloque.inicio + k;
        const { cifra, unidad } = cifraGrande(ex, datos.medidaDe(ex));
        const tamano = tamanoDeCifra(cifra, juntos);
        const detalles = detallesDe(ex, datos.objetivoDe(ex));
        const video = datos.videoDe(ex)?.trim();
        const letra = letraDe(ejercicios, i);
        // El que lleva menos series que su pareja deja de hacerse antes.
        const yaNo = juntos && !terminado && llevadas >= seriesDe(ex);
        return (
          <View key={ex.id ?? i} style={[k > 0 && styles.segundo, yaNo && styles.yaNo]}>
            <Text style={[styles.nombre, juntos && styles.nombreJunto]}>
              {letra ? <Text style={styles.letra}>{`${letra}  `}</Text> : null}
              {ex.name}
            </Text>
            <View style={styles.cifraFila}>
              <Text
                style={[styles.cifra, { fontSize: tamano, lineHeight: Math.round(tamano * 1.1) }]}
                maxFontSizeMultiplier={1}
              >
                {cifra}
              </Text>
              {unidad ? (
                <Text style={[styles.unidad, { marginBottom: Math.round(tamano * 0.17) }]}>{unidad}</Text>
              ) : null}
            </View>
            {juntos ? null : series}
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
        );
      })}

    </View>
  );
}

export function Pastilla({
  icono,
  texto,
  etiqueta,
  onPress,
}: {
  icono: React.ComponentProps<typeof Ionicons>['name'];
  texto: string;
  etiqueta?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pastilla, pressed && { opacity: 0.6 }]}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
    >
      <Ionicons name={icono} size={16} color={colors.text} />
      <Text style={styles.pastillaTexto}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  superserie: { ...typography.small, color: colors.textMuted, marginBottom: spacing.sm },
  segundo: { marginTop: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.hairlineFaint },
  yaNo: { opacity: 0.35 },
  nombre: { ...typography.hero, color: colors.text },
  nombreJunto: { fontSize: 25, lineHeight: 31, letterSpacing: -0.7 },
  letra: { color: colors.textFaint, fontFamily: fonts.displaySemiBold },
  cifraFila: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap', columnGap: spacing.sm + 4 },
  cifra: { color: colors.text, fontFamily: fonts.display, letterSpacing: -4, ...tabularNums },
  unidad: { ...typography.h3, color: colors.textMuted, fontFamily: fonts.medium },
  detalles: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold, marginTop: 2 },
  nota: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  pastilla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  pastillaTexto: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  series: { marginTop: spacing.sm, marginBottom: spacing.lg },
  tramos: { flexDirection: 'row', gap: 5 },
  tramo: { flex: 1, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.16)' },
  tramoHecho: { backgroundColor: colors.primary },
  tramoAhora: { backgroundColor: 'rgba(255,255,255,0.45)' },
  porDonde: { ...typography.h3, color: colors.text, marginBottom: spacing.sm },
});
