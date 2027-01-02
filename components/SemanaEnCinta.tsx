import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Text } from './Texto';
import { diaDeLaSemana } from '../lib/fechas';
import { t } from '../lib/idioma';
import type { DiaDeLaSemana } from '../lib/diasHechos';
import { WEEKDAY_LABELS } from '../lib/types';
import { colors, fonts, typography } from '../lib/theme';

const ALTO = 66;
/** Lo que se ensancha la cinta en un día entrenado, y el hilo de los demás. */
const GRUESO = 11;
const FINO = 0.75;

/**
 * LA SEMANA, DIBUJADA COMO LA CINTA DEL LOGO.
 *
 * Un solo trazo de lunes a domingo que ondula como la S. Donde ha entrenado,
 * la cinta se ensancha; donde no, queda en un hilo. Hoy lleva un aro y los
 * días que tocan, un punto hueco. Se entiende sin leer: más cinta, más semana.
 *
 * Los días que ya han pasado se tocan para marcarlos (o quitarlos): quien
 * entrenó sin el móvil no pierde su día. Los que aún no han llegado, no.
 */
export function SemanaEnCinta({
  dias,
  onTocar,
}: {
  dias: DiaDeLaSemana[];
  onTocar?: (dia: DiaDeLaSemana) => void;
}) {
  const [ancho, setAncho] = useState(0);
  const margen = 15;
  const paso = ancho > 0 ? (ancho - margen * 2) / 6 : 0;
  const x = (i: number) => margen + paso * i;
  const y = (px: number) => ALTO / 2 + Math.sin(((px - margen) / Math.max(1, paso * 6)) * Math.PI * 2 + 0.5) * 11;

  const cinta = useMemo(() => {
    if (ancho <= 0) return '';
    const medio = (px: number) => {
      // Entre un día y el siguiente se pasa de grueso a fino sin esquinas.
      const pos = Math.min(6, Math.max(0, (px - margen) / paso));
      const a = Math.floor(pos);
      const b = Math.min(6, a + 1);
      const f = pos - a;
      const s = f * f * (3 - 2 * f);
      const g = (i: number) => (dias[i]?.hecho ? GRUESO : FINO);
      // Las puntas acaban redondas, no cortadas.
      const u = Math.min(1, px / margen, (ancho - px) / margen);
      return Math.max(0.35, (g(a) + (g(b) - g(a)) * s) * Math.sqrt(1 - (1 - u) * (1 - u)));
    };
    const arriba: string[] = [];
    const abajo: string[] = [];
    for (let px = 0; px <= ancho; px += 2) {
      const c = y(px);
      const m = medio(px);
      arriba.push(`${px.toFixed(1)} ${(c - m).toFixed(1)}`);
      abajo.unshift(`${px.toFixed(1)} ${(c + m).toFixed(1)}`);
    }
    return `M${arriba.join('L')}L${abajo.join('L')}Z`;
    // `y` y `x` salen de `ancho`: con él basta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancho, paso, dias]);

  return (
    <View onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
      <View style={{ height: ALTO }} aria-hidden>
        {ancho > 0 ? (
          <Svg width={ancho} height={ALTO}>
            <Defs>
              <LinearGradient id="cinta" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#FFFFFF" />
                <Stop offset="0.55" stopColor="#F2F2F2" />
                <Stop offset="1" stopColor="#B4B4B4" />
              </LinearGradient>
            </Defs>
            <Path d={cinta} fill="url(#cinta)" />
            {dias.map((d, i) => {
              if (d.hecho) return d.esHoy ? <Circle key={i} cx={x(i)} cy={y(x(i))} r={4} fill="#000000" /> : null;
              if (d.esHoy)
                return <Circle key={i} cx={x(i)} cy={y(x(i))} r={10} fill="#000000" stroke="#FFFFFF" strokeWidth={2.5} />;
              return d.toca ? (
                <Circle
                  key={i}
                  cx={x(i)}
                  cy={y(x(i))}
                  r={5}
                  fill="#000000"
                  stroke={d.pasado ? '#5A5A5A' : '#B8B8B8'}
                  strokeWidth={1.5}
                />
              ) : null;
            })}
          </Svg>
        ) : null}
      </View>
      <View style={styles.letras} aria-hidden>
        {dias.map((d, i) => (
          <View key={i} style={[styles.dia, { left: ancho > 0 ? x(i) - 15 : 0 }]}>
            <Text style={[styles.letra, d.hecho && styles.letraHecha, d.esHoy && styles.letraHoy]}>
              {WEEKDAY_LABELS[i]}
            </Text>
          </View>
        ))}
      </View>
      {/* Lo que se toca: cada día de arriba abajo, cinta y letra juntas. */}
      <View style={styles.toques}>
        {dias.map((d, i) => {
          const seToca = !!onTocar && (d.pasado || d.esHoy);
          return (
            <Pressable
              key={i}
              onPress={seToca ? () => onTocar(d) : undefined}
              disabled={!seToca}
              style={({ pressed }) => [styles.toque, pressed && { opacity: 0.5 }]}
              accessibilityRole={seToca ? 'checkbox' : undefined}
              aria-checked={seToca ? d.hecho : undefined}
              accessibilityLabel={`${diaDeLaSemana(d.ts)}: ${
                d.hecho ? t('hecho') : d.toca ? t('toca entrenar') : t('descanso')
              }${d.esHoy ? `, ${t('hoy')}` : ''}`}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  toques: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  toque: { flex: 1 },
  letras: { height: 22, marginTop: 2 },
  dia: { position: 'absolute', width: 30, alignItems: 'center' },
  letra: { ...typography.small, color: colors.textFaint, fontFamily: fonts.medium },
  letraHecha: { color: colors.textMuted },
  letraHoy: { color: colors.text, fontFamily: fonts.heading },
});
