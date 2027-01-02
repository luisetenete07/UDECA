import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { abrirApuntar } from '../../lib/apuntarStore';

/**
 * El "+" del menú no es una pantalla: abre la hoja de apuntar encima de donde
 * estés (components/Apuntar.tsx). Si alguien llega aquí por la dirección, se
 * abre sobre Hoy.
 */
export default function MasScreen() {
  useEffect(() => abrirApuntar(), []);
  return <Redirect href="/(client)/dashboard" />;
}
