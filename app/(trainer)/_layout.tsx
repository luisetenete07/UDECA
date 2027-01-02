import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { ApuntarDelCoach } from '../../components/ApuntarDelCoach';
import { BotonDeApuntar } from '../../components/BotonDeApuntar';
import { TabIcon } from '../../components/TabIcon';
import { LoadingScreen } from '../../components/LoadingScreen';
import { VerifyEmailScreen } from '../../components/VerifyEmailScreen';
import { useAuth } from '../../lib/auth-context';
import { useTabScreenOptions } from '../../lib/navTheme';
import { useT } from '../../lib/idioma';
import { useLayout } from '../../lib/responsive';
import { fijarCoach } from '../../lib/coachUnico';
import { SinTarjetas } from '../../components/Card';

export default function TrainerLayout() {
  const { loading, firebaseUser, profile, emailVerified } = useAuth();
  // Antes de los `return` de abajo: un hook no puede quedarse sin llamar.
  const tabOptions = useTabScreenOptions();
  const t = useT();
  const { sidebar } = useLayout();

  // La cuenta de Luis se apunta como EL coach, para que los alumnos nuevos le
  // manden la solicitud sin código (lib/coachUnico.ts). Solo escribe si falta.
  useEffect(() => {
    void fijarCoach(profile);
  }, [profile]);

  if (loading) return <LoadingScreen />;
  if (!firebaseUser || !profile) return <Redirect href="/(auth)/login" />;
  if (profile.role !== 'trainer') return <Redirect href="/(client)/dashboard" />;
  // Correo sin verificar (cuentas que lo requieren): bloquea hasta verificar.
  if (profile.emailVerificationRequired && !emailVerified) return <VerifyEmailScreen />;
  // Sin muro de pago ni de alta: la app es de un solo entrenador y no cobra
  // nada a nadie. Esos muros eran de cuando cada coach pagaba su plan.

  return (
    <SinTarjetas>
      <View style={{ flex: 1 }}>
        <Tabs screenOptions={tabOptions}>
          {/* HOY: lo que le espera, su semana y lo que hay que revisar. */}
          <Tabs.Screen
            name="dashboard"
            options={{
              title: t('Hoy'),
              tabBarIcon: (props) => <TabIcon {...props} outline="today-outline" filled="today" />,
            }}
          />
          <Tabs.Screen
            name="clients"
            options={{
              title: t('Alumnos'),
              tabBarIcon: (props) => <TabIcon {...props} outline="people-outline" filled="people" />,
            }}
          />
          {/* EL "+": no lleva a ningún sitio, abre la hoja de crear. */}
          <Tabs.Screen name="mas" options={{ title: t('Crear'), tabBarButton: () => <BotonDeApuntar texto="Crear" /> }} />
          <Tabs.Screen
            name="exercises"
            options={{
              title: t('Ejercicios'),
              tabBarIcon: (props) => <TabIcon {...props} outline="barbell-outline" filled="barbell" />,
            }}
          />
          <Tabs.Screen
            name="courses"
            options={{
              title: t('Cursos'),
              tabBarIcon: (props) => <TabIcon {...props} outline="school-outline" filled="school" />,
            }}
          />
          {/* Se abren desde Hoy: el mes entero, y las llamadas con sus horarios. */}
          <Tabs.Screen name="agenda" options={{ href: null, title: t('Calendario') }} />
          <Tabs.Screen name="llamadas" options={{ href: null, title: t('Llamadas') }} />
          {/* El perfil se abre tocando su foto en Hoy. En el ordenador hay sitio
              de sobra en la columna y se queda a la vista. */}
          <Tabs.Screen
            name="profile"
            options={{
              href: sidebar ? undefined : null,
              title: t('Perfil'),
              tabBarIcon: (props) => <TabIcon {...props} outline="person-circle-outline" filled="person-circle" />,
            }}
          />
        </Tabs>
        {/* La hoja del "+", encima de la pantalla en la que se esté. */}
        <ApuntarDelCoach />
      </View>
    </SinTarjetas>
  );
}
