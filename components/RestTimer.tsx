import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Image, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import { Text } from './Texto';
import { PROPORCION_DE_LA_CINTA } from './Cinta';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { playBeep, primeAudio } from '../lib/sound';
import { t } from '../lib/idioma';
import { mmss } from '../lib/cronoLibre';
import { cancelRestEndNotification, scheduleRestEndNotification } from '../lib/notifications';
import { alargarDescanso, restantes, stopRestSiEs, verDescansoEnGrande, type ActiveRest } from '../lib/restTimerStore';
import { showToast } from './Toast';
import { colors, fonts, radius, spacing, tabularNums, typography } from '../lib/theme';

/** El último descanso que ya avisó: avisa una vez aunque se monte dos veces. */
let yaAviso = 0;

/**
 * EL DESCANSO ENTRE SERIES, A PANTALLA COMPLETA.
 *
 * Lo eligió Luis así: números enormes que se leen con el móvil en el suelo, la
 * cinta del logo vaciándose, lo que viene después y tres botones (−15 s,
 * Saltar, +15 s). Con un toque se encoge en una barra abajo, para mirar otra
 * cosa mientras corre, y con otro vuelve.
 *
 * La hora a la que acaba vive en el estado global (lib/restTimerStore.ts), no
 * aquí: grande o encogido cuenta lo mismo, y no vuelve a empezar al cambiar.
 * Suena y avisa al terminar aunque la pantalla esté apagada.
 */
export function RestTimer({ rest, abajo }: { rest: ActiveRest; /** Hueco de la barra encogida hasta el borde. */ abajo: number }) {
  const [remaining, setRemaining] = useState(() => restantes(rest));
  const restRef = useRef(rest);
  restRef.current = rest;
  const lleno = useRef(new Animated.Value(rest.seconds > 0 ? restantes(rest) / rest.seconds : 0)).current;

  // Cierra el descanso una sola vez: avisa (háptica/sonido) y lo para.
  const finish = () => {
    const r = restRef.current;
    if (yaAviso === r.id) return;
    yaAviso = r.id;
    cancelRestEndNotification();
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      playBeep();
    }
    // Aviso rápido en pantalla: se cierra solo en ~2 s.
    showToast('Descanso terminado · a por la siguiente serie');
    setTimeout(() => stopRestSiEs(r.id), 600);
  };

  // La cinta se vacía sin saltos: acompaña la cuenta atrás segundo a segundo.
  useEffect(() => {
    Animated.timing(lleno, {
      toValue: rest.seconds > 0 ? Math.max(remaining - 1, 0) / rest.seconds : 0,
      duration: 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  }, [remaining, rest.seconds, lleno]);

  // El descanso empieza tras un gesto (marcar serie): se prepara el audio para
  // poder sonar al terminar (política de autoplay web) y se programa una
  // notificación local que suena aunque la pantalla esté apagada. Con cada
  // cambio del final ("+15 s") se vuelve a programar.
  useEffect(() => {
    primeAudio();
    const rem = restantes(rest);
    if (rem > 0) scheduleRestEndNotification(rem);
  }, [rest.id, rest.endsAt]);

  useEffect(() => {
    const tick = () => {
      const rem = restantes(restRef.current);
      setRemaining((prev) => (prev === rem ? prev : rem));
      if (rem <= 0) finish();
    };
    tick();
    // Ticks frecuentes para reengancharse rápido al volver de segundo plano.
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [rest.id]);

  // Al volver a primer plano (desbloquear el móvil o reabrir la pestaña), se
  // recalcula lo que queda contra el reloj real de inmediato.
  useEffect(() => {
    const resync = () => {
      const rem = restantes(restRef.current);
      setRemaining(rem);
      if (rem <= 0) finish();
    };
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const onVis = () => {
        if (document.visibilityState === 'visible') resync();
      };
      document.addEventListener('visibilitychange', onVis);
      window.addEventListener('focus', resync);
      return () => {
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('focus', resync);
      };
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') resync();
    });
    return () => sub.remove();
  }, []);

  const saltar = () => {
    cancelRestEndNotification();
    stopRestSiEs(rest.id);
  };

  return rest.grande ? (
    <EnGrande rest={rest} quedan={remaining} lleno={lleno} onSaltar={saltar} />
  ) : (
    <Encogido rest={rest} quedan={remaining} lleno={lleno} onSaltar={saltar} abajo={abajo} />
  );
}

interface Vista {
  rest: ActiveRest;
  quedan: number;
  /** De 1 (recién empezado) a 0. */
  lleno: Animated.Value;
  onSaltar: () => void;
}

function EnGrande({ rest, quedan, lleno, onSaltar }: Vista) {
  // El móvil suele estar en el suelo: que no se apague mientras descansa.
  useKeepAwake('descanso', { suppressDeactivateWarnings: true });
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const altoCinta = Math.round(Math.min(height * 0.4, width * 0.98, 430));
  const anchoCinta = altoCinta * PROPORCION_DE_LA_CINTA;
  // Que quepa "12:00" en un móvil estrecho sin partirse.
  const cifra = Math.round(Math.min(width * 0.33, height * 0.19, 168));

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.lg }]}>
      <Pressable
        onPress={() => verDescansoEnGrande(false)}
        style={styles.encoger}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('Encoger el descanso')}
      >
        <Ionicons name="chevron-down" size={26} color={colors.textMuted} />
      </Pressable>

      <View style={{ width: anchoCinta, height: altoCinta }} aria-hidden>
        <Image source={require('../assets/cinta.webp')} style={[styles.cinta, { width: anchoCinta, height: altoCinta, opacity: 0.17 }]} />
        <Animated.View
          style={[styles.parteLlena, { height: lleno.interpolate({ inputRange: [0, 1], outputRange: [0, altoCinta] }) }]}
        >
          <Image source={require('../assets/cinta.webp')} style={[styles.cinta, { width: anchoCinta, height: altoCinta }]} />
        </Animated.View>
      </View>

      <View style={styles.centro}>
        <Text style={styles.rotulo}>Descanso</Text>
        <Text
          style={[styles.tiempo, { fontSize: cifra, lineHeight: cifra * 1.08 }]}
          maxFontSizeMultiplier={1}
          accessibilityRole="timer"
        >
          {mmss(quedan)}
        </Text>
        {rest.despues ? (
          <View style={styles.despues}>
            <Text style={styles.despuesNombre} numberOfLines={2}>
              {rest.despues.nombre}
            </Text>
            {rest.despues.detalle ? <Text style={styles.despuesDetalle}>{rest.despues.detalle}</Text> : null}
          </View>
        ) : null}
      </View>

      <View style={styles.botones}>
        <Redondo texto="−15 s" etiqueta={t('Quitar 15 segundos')} onPress={() => alargarDescanso(-15)} />
        <Pressable
          onPress={onSaltar}
          style={({ pressed }) => [styles.saltar, pressed && styles.pulsado]}
          accessibilityRole="button"
        >
          <Text style={styles.saltarTexto}>Saltar</Text>
        </Pressable>
        <Redondo texto="+15 s" etiqueta={t('Añadir 15 segundos')} onPress={() => alargarDescanso(15)} />
      </View>
    </View>
  );
}

function Redondo({ texto, etiqueta, onPress }: { texto: string; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.redondo, pressed && styles.pulsado]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
    >
      <Text style={styles.redondoTexto}>{texto}</Text>
    </Pressable>
  );
}

function Encogido({ rest, quedan, lleno, onSaltar, abajo }: Vista & { abajo: number }) {
  return (
    <View style={[styles.barraSitio, { bottom: abajo }]} pointerEvents="box-none">
      <View style={styles.barra}>
        <Animated.View
          style={[styles.barraLlena, { width: lleno.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
        />
        <Pressable
          onPress={() => verDescansoEnGrande(true)}
          style={styles.barraToque}
          accessibilityRole="button"
          accessibilityLabel={t('Ver el descanso en grande')}
        >
          <Text style={styles.barraTiempo}>{mmss(quedan)}</Text>
          <Text style={styles.barraTexto} numberOfLines={1}>
            {rest.despues?.detalle ?? t('Descanso')}
          </Text>
          <Ionicons name="chevron-up" size={18} color={colors.textMuted} />
        </Pressable>
        <Pressable onPress={onSaltar} style={styles.barraSaltar} hitSlop={6} accessibilityRole="button">
          <Text style={styles.barraSaltarTexto}>Saltar</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    zIndex: 50,
  },
  encoger: { width: 48, height: 40, alignItems: 'center', justifyContent: 'center' },
  cinta: { position: 'absolute', left: 0, bottom: 0 },
  // Se vacía de arriba abajo: la parte encendida baja como un reloj de arena.
  parteLlena: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  centro: { alignItems: 'center', alignSelf: 'stretch' },
  rotulo: { ...typography.body, color: colors.textMuted },
  tiempo: { color: colors.text, fontFamily: fonts.display, letterSpacing: -4, ...tabularNums },
  despues: { alignItems: 'center', marginTop: spacing.sm, gap: 2 },
  despuesNombre: { ...typography.h2, color: colors.text, textAlign: 'center' },
  despuesDetalle: { ...typography.h3, color: colors.textMuted, fontFamily: fonts.medium, textAlign: 'center' },
  botones: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    alignSelf: 'stretch',
    maxWidth: 520,
    width: '100%',
    marginHorizontal: 'auto',
  },
  redondo: {
    width: 76,
    height: 62,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redondoTexto: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold, ...tabularNums },
  saltar: {
    flex: 1,
    height: 62,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saltarTexto: { ...typography.h3, color: colors.onPrimary },
  pulsado: { opacity: 0.75 },
  barraSitio: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center', zIndex: 50 },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 560,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: colors.hairline,
    overflow: 'hidden',
    paddingRight: 6,
  },
  barraLlena: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.12)' },
  barraToque: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    height: '100%',
    paddingLeft: spacing.lg - 2,
    paddingRight: spacing.sm,
  },
  barraTiempo: { fontSize: 24, lineHeight: 30, color: colors.text, fontFamily: fonts.display, letterSpacing: -0.8, ...tabularNums },
  barraTexto: { ...typography.small, color: colors.textMuted, flex: 1 },
  barraSaltar: {
    height: 46,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barraSaltarTexto: { ...typography.body, color: colors.onPrimary, fontFamily: fonts.semiBold },
});
