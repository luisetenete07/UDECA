import React, { useMemo, useState } from 'react';
import { frase, t } from '../lib/idioma';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './Button';
import { Cinta } from './Cinta';
import { FadeIn } from './FadeIn';
import { MacroCalculator } from './MacroCalculator';
import { TextField } from './TextField';
import type { Goal, MacroResult } from '../lib/nutritionCalc';
import { Chip, ChipRow } from './Chip';
import { colors, fonts, spacing, typography } from '../lib/theme';

/** Sugerencias rápidas de objetivo (calistenia) para el paso del onboarding. */
const GOAL_SUGGESTIONS = [
  'Mi primera dominada',
  'Ganar músculo',
  'Perder grasa',
  'Front lever',
  'Handstand',
  'Más resistencia',
];

/**
 * Bienvenida del alumno (se muestra UNA vez): lo justo para saber usar la app.
 * Qué toca, cómo se entrena y dónde se apunta; en web, además, cómo instalarla
 * (se omite si ya lo está). Con la cinta del logo detrás, como la portada.
 */

interface Slide {
  title: string;
  lines: string[];
}

/** true si ya corre instalada (PWA en modo standalone o app nativa). */
function isInstalled(): boolean {
  if (Platform.OS !== 'web') return true;
  try {
    return window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/** true si el navegador es iOS (Safari): instrucciones de instalación distintas. */
function isIOSWeb(): boolean {
  if (Platform.OS !== 'web') return false;
  try {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent);
  } catch {
    return false;
  }
}

export function Onboarding({
  name,
  onDone,
}: {
  name?: string;
  /**
   * Se llama al terminar; con los macros calculados (si los rellenó), el objetivo
   * de nutrición y el objetivo principal en texto libre (si lo definió).
   */
  onDone: (targets?: MacroResult, goal?: Goal, mainGoal?: string) => void;
}) {
  const { height } = useWindowDimensions();
  const slides = useMemo<Slide[]>(() => {
    const base: Slide[] = [
      {
        title: name ? frase`Bienvenido a SENSE, ${name.split(' ')[0]}` : t('Bienvenido a SENSE'),
        lines: ['Tu plan, tus marcas y tus cursos con Luis, en un solo sitio.'],
      },
      {
        title: 'Hoy te dice qué toca',
        lines: [
          'Toca “Empezar a entrenar” y verás un ejercicio en grande.',
          'Al acabar cada serie, toca el botón: arranca tu descanso y pasa sola al siguiente.',
        ],
      },
      {
        title: 'Con el + apuntas',
        lines: ['Una marca, tu peso con foto o tus objetivos. Luis lo ve y ajusta tu plan.'],
      },
    ];
    if (!isInstalled()) {
      base.push({
        title: 'Instálala como app',
        lines: isIOSWeb()
          ? [
              'En Safari: toca el botón Compartir (cuadrado con flecha, abajo).',
              'Elige “Añadir a pantalla de inicio” y confirma. Quedará como una app más.',
            ]
          : [
              'En Chrome: toca el menú ⋮ (arriba a la derecha).',
              'Elige “Instalar aplicación” o “Añadir a pantalla de inicio”. Quedará como una app más.',
            ],
      });
    }
    return base;
  }, [name]);

  // Pasos finales: definir el objetivo principal y calcular los macros.
  const totalSteps = slides.length + 2;
  const [step, setStep] = useState(0);
  const [mainGoal, setMainGoal] = useState('');
  const isGoalStep = step === slides.length;
  const isCalculator = step === slides.length + 1;
  const isLastSlide = step === slides.length - 1;
  const goalArg = mainGoal.trim() || undefined;

  const Dots = (
    <View style={styles.dots}>
      {Array.from({ length: totalSteps }).map((_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
      ))}
    </View>
  );

  if (isCalculator) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.formulario} showsVerticalScrollIndicator={false}>
          <View style={styles.columna}>
            <Text style={styles.title}>Tus macros en 30 segundos</Text>
            <Text style={styles.line}>
              Calcula tus calorías y macros y los tendrás en Progreso, en Nutrición. Podrás
              recalcularlos cuando quieras.
            </Text>
            {Dots}
            <MacroCalculator
              submitLabel="Guardar y empezar"
              onDone={(result, goal) => onDone(result, goal, goalArg)}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (isGoalStep) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView contentContainerStyle={styles.formulario} showsVerticalScrollIndicator={false}>
          <View style={styles.columna}>
            <Text style={styles.title}>¿Cuál es tu objetivo?</Text>
            <Text style={styles.line}>
              El próximo, el que vas a conseguir sí o sí. Podrás cambiarlo cuando quieras con el +.
            </Text>
            {Dots}
            <TextField
              label="Mi objetivo"
              value={mainGoal}
              onChangeText={setMainGoal}
              placeholder="Ej. Conseguir mi primera dominada"
            />
            {/* Sugerencias: rellenan el campo de arriba. Se marcan cuando el
                texto coincide, que es lo que responde a "¿ya he elegido?". */}
            <ChipRow>
              {GOAL_SUGGESTIONS.map((g) => (
                <Chip key={g} texto={g} activo={mainGoal === g} onPress={() => setMainGoal(g)} />
              ))}
            </ChipRow>
            <Button title="Siguiente" onPress={() => setStep((s) => s + 1)} style={{ marginTop: spacing.lg }} />
            <Pressable onPress={() => setStep((s) => s + 1)} hitSlop={8} style={styles.skip}>
              <Text style={styles.skipText}>Definirlo más tarde</Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const slide = slides[step];
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Cinta tipo="portada" alto={Math.round(height * 0.6)} />
      <View style={styles.pantalla}>
        <View style={styles.columna}>
          <FadeIn key={step}>
            <Text style={styles.titleGrande}>{slide.title}</Text>
            {slide.lines.map((l) => (
              <Text key={l} style={styles.line}>
                {l}
              </Text>
            ))}
          </FadeIn>
          {Dots}
          <Button title={isLastSlide ? 'Definir mi objetivo' : 'Siguiente'} onPress={() => setStep((s) => s + 1)} />
          <Pressable onPress={() => onDone(undefined, undefined, goalArg)} hitSlop={8} style={styles.skip}>
            <Text style={styles.skipText}>Saltar</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  // Lo que se lee y lo que se toca, abajo: al alcance del pulgar.
  pantalla: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', padding: spacing.lg },
  formulario: { alignItems: 'center', padding: spacing.lg, paddingTop: spacing.xl, paddingBottom: 48 },
  columna: { width: '100%', maxWidth: 460 },
  titleGrande: { fontSize: 44, lineHeight: 47, letterSpacing: -1.6, color: colors.text, fontFamily: fonts.display, marginBottom: spacing.md },
  title: { ...typography.hero, color: colors.text, marginBottom: spacing.sm },
  line: { ...typography.body, fontSize: 17, lineHeight: 25, color: colors.textMuted, marginBottom: spacing.xs },
  dots: { flexDirection: 'row', gap: 6, marginVertical: spacing.lg },
  dot: { width: 22, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)' },
  dotActive: { backgroundColor: colors.primary },
  skip: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  skipText: { ...typography.body, color: colors.textMuted, fontFamily: fonts.semiBold },
});
