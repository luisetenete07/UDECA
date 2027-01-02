import { t } from '../../../lib/idioma';
import React from 'react';
import { Stack } from 'expo-router';
import { VolverDeCabecera } from '../../../components/VolverDeCabecera';
import { stackScreenOptions } from '../../../lib/navTheme';

export default function ExercisesLayout() {
  return (
    <Stack
      screenOptions={{ ...stackScreenOptions, headerLeft: (p) => <VolverDeCabecera {...p} /> }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="[id]" options={{ title: t('Ejercicio') }} />
    </Stack>
  );
}
