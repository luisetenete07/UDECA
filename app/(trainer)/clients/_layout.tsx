import { t } from '../../../lib/idioma';
import React from 'react';
import { Stack } from 'expo-router';
import { VolverDeCabecera } from '../../../components/VolverDeCabecera';
import { stackScreenOptions } from '../../../lib/navTheme';

export default function ClientsLayout() {
  return (
    <Stack
      screenOptions={{ ...stackScreenOptions, headerLeft: (p) => <VolverDeCabecera {...p} /> }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* Las que ya llevan su título dentro, grande, no lo repiten en la barra:
          se queda solo la flecha de volver. */}
      <Stack.Screen name="meal-books" options={{ title: '' }} />
      <Stack.Screen name="[id]/index" options={{ title: '' }} />
      <Stack.Screen name="[id]/routine" options={{ title: t('Rutina') }} />
      <Stack.Screen name="[id]/nutrition" options={{ title: '' }} />
      <Stack.Screen name="[id]/session" options={{ title: t('Sesión') }} />
      <Stack.Screen name="[id]/planning" options={{ title: '' }} />
      <Stack.Screen name="[id]/cycles/[cycleId]" options={{ title: '' }} />
    </Stack>
  );
}
