import React from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { RestTimer } from './RestTimer';
import { useActiveRest } from '../lib/restTimerStore';
import { useLayout } from '../lib/responsive';
import { spacing } from '../lib/theme';

/** Lo que ocupa el menú de abajo (lib/navTheme.ts). */
const ALTO_DEL_MENU = Platform.OS === 'web' ? 66 : 84;
/** En el entreno no hay menú, pero sí su botón de "Serie hecha". */
const ALTO_DEL_BOTON = 104;

/**
 * El descanso, montado una sola vez en el marco del alumno: sigue corriendo y
 * a la vista aunque se vaya a Progreso o a un curso a mitad de descanso.
 * Encogido, se apoya encima de lo que haya abajo en cada pantalla.
 */
export function GlobalRestTimer() {
  const rest = useActiveRest();
  const ruta = usePathname();
  const { sidebar } = useLayout();
  if (!rest) return null;
  const abajo = enLaPantallaDeEntreno(ruta) ? ALTO_DEL_BOTON : sidebar ? 0 : ALTO_DEL_MENU;
  return <RestTimer key={rest.id} rest={rest} abajo={abajo + spacing.sm} />;
}

/** ¿Es la pantalla de entreno? */
export function enLaPantallaDeEntreno(ruta: string | null | undefined): boolean {
  return /(^|\/)workout\/?$/.test(ruta ?? '');
}
