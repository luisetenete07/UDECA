import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Card } from './Card';
import { Button } from './Button';
import { diaLargo, horaCorta } from '../lib/fechas';
import { frase, t } from '../lib/idioma';
import { esHoraDeEntrar, faltaPara, finDe, type Falta, type LlamadaGrupal } from '../lib/llamadaGrupal';
import { colors, fonts, spacing, tabularNums, typography } from '../lib/theme';

/** "Faltan 6 días", "Mañana", "Empieza en 20 min", "En directo". */
export function textoDeFalta(f: Falta): string {
  switch (f.cuando) {
    case 'directo':
      return t('En directo');
    case 'minutos':
      return frase`Empieza en ${f.n} min`;
    case 'hoy':
      return t('Hoy');
    case 'manana':
      return t('Mañana');
    case 'dias':
      return frase`Faltan ${f.n} días`;
  }
}

/**
 * LA LLAMADA GRUPAL, FIJADA EN EL INICIO DEL ALUMNO (lib/llamadaGrupal.ts).
 *
 * Sale desde los días antes que eligió su entrenador hasta que termina. Dice
 * qué es, cuándo y cuánto falta, y lleva el botón para entrar: un cuarto de
 * hora antes pasa a ser el botón principal, que es cuando se busca.
 */
export function LlamadaGrupalFijada({ llamada: l, ahora = Date.now() }: { llamada: LlamadaGrupal; ahora?: number }) {
  const falta = faltaPara(l, ahora);
  const ya = esHoraDeEntrar(l, ahora);
  const cerca = falta.cuando === 'directo' || falta.cuando === 'minutos' || falta.cuando === 'hoy';
  return (
    <Card accent style={styles.tarjeta}>
      <View style={styles.cabecera}>
        <Text style={styles.etiqueta}>Llamada grupal</Text>
        <View style={styles.falta}>
          {falta.cuando === 'directo' ? <View style={styles.enDirecto} /> : null}
          <Text style={[styles.faltaTexto, cerca && styles.faltaTextoCerca]}>{textoDeFalta(falta)}</Text>
        </View>
      </View>
      <Text style={styles.titulo}>{l.titulo}</Text>
      <Text style={styles.cuando}>{`${diaLargo(l.inicio)} · ${horaCorta(l.inicio)} – ${horaCorta(finDe(l))}`}</Text>
      {l.nota ? (
        <Text style={styles.nota} numberOfLines={4}>
          {l.nota}
        </Text>
      ) : null}
      {l.enlace ? (
        <Button
          title="Entrar a la llamada"
          variant={ya ? 'primary' : 'secondary'}
          compacto
          onPress={() => Linking.openURL(l.enlace!).catch(() => {})}
          style={styles.entrar}
        />
      ) : (
        <Text style={styles.sinEnlace}>Luis os dirá por dónde se hace.</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  tarjeta: { marginBottom: spacing.md },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  etiqueta: { ...typography.body, color: colors.textMuted, flex: 1 },
  falta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  faltaTexto: { ...typography.body, color: colors.textMuted, fontFamily: fonts.semiBold, ...tabularNums },
  faltaTextoCerca: { color: colors.text },
  enDirecto: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
  titulo: { ...typography.h2, color: colors.text, marginTop: 2 },
  cuando: { ...typography.body, color: colors.text, ...tabularNums },
  nota: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  entrar: { marginTop: spacing.md },
  sinEnlace: { ...typography.small, color: colors.textMuted, marginTop: spacing.sm },
});
