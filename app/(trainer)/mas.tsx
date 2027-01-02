import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { abrirApuntar } from '../../lib/apuntarStore';

/**
 * El "+" del menú no es una pantalla: abre la hoja de crear encima de donde
 * estés (components/ApuntarDelCoach.tsx).
 */
export default function MasDelCoachScreen() {
  useEffect(() => abrirApuntar(), []);
  return <Redirect href="/(trainer)/dashboard" />;
}
