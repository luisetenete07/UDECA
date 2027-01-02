import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { t } from '../lib/idioma';
import { colors } from '../lib/theme';

/**
 * La flecha de las cabeceras, y siempre hay una.
 *
 * La de serie solo sale si hay pantalla anterior en esa pila: al abrir la
 * rutina desde el "+", o al recargar la app dentro de una ficha, no había
 * forma de volver. Ahora, si no hay anterior, sube un nivel: de la rutina a la
 * ficha, de la ficha a la lista.
 */
export function VolverDeCabecera({ canGoBack }: { canGoBack?: boolean }) {
  const router = useRouter();
  const ruta = usePathname();
  const arriba = () => {
    const [seccion, id, ...resto] = ruta.split('/').filter(Boolean);
    // De un ciclo se sube a la planificación, que es de donde cuelga.
    const padre =
      resto[0] === 'cycles' ? `${seccion}/${id}/planning` : resto.length > 0 ? `${seccion}/${id}` : seccion;
    router.replace(`/(trainer)/${padre}` as never);
  };
  return (
    <Pressable
      onPress={() => (canGoBack ? router.back() : arriba())}
      hitSlop={8}
      style={({ pressed }) => [styles.boton, pressed && { opacity: 0.6 }]}
      accessibilityRole="button"
      accessibilityLabel={t('Volver')}
    >
      <Ionicons name="chevron-back" size={28} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
