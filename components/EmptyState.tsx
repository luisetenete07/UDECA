import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { useSinTarjetas } from './Card';
import { PopIn } from './FadeIn';
import { colors, fonts, radius, spacing, typography } from '../lib/theme';

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  /** Icono ilustrativo opcional (se muestra en un halo dorado). */
  icon?: keyof typeof Ionicons.glyphMap;
  /** CTA opcional: texto + acción. */
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Estado vacío elegante: icono ilustrativo en halo, título, subtítulo y una
 * acción opcional. Sin icono ni acción se comporta como antes (compatible).
 */
export function EmptyState({ title, subtitle, icon, actionLabel, onAction }: EmptyStateProps) {
  const plana = useSinTarjetas();
  // Del lado del alumno, como todo lo demás: a la izquierda y sin adornos.
  return (
    <View style={[styles.container, plana && styles.plana]}>
      {icon && !plana ? (
        <PopIn>
          <View style={styles.iconWrap}>
            <Ionicons name={icon} size={30} color={colors.primary} />
          </View>
        </PopIn>
      ) : null}
      <Text style={[styles.title, plana && styles.izquierda]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, plana && styles.subtituloPlano]}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={styles.action} hitSlop={6}>
          <Text style={styles.actionText}>{actionLabel}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  plana: { alignItems: 'flex-start', paddingVertical: spacing.md, gap: spacing.xs },
  izquierda: { textAlign: 'left' },
  subtituloPlano: { ...typography.body, textAlign: 'left', maxWidth: 420 },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.small,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 320,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  actionText: { ...typography.small, color: colors.primary, fontFamily: fonts.semiBold },
});
