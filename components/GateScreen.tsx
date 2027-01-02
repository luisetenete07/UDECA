import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { SinTarjetas } from './Card';
import { Cinta } from './Cinta';
import { Logo } from './Logo';
import { ScreenContainer } from './ScreenContainer';
import { colors, spacing, typography } from '../lib/theme';

/**
 * La pantalla que dice "todavía no puedes entrar", y solo hay una.
 *
 * En CALICO hay cinco puertas —verificar el correo, vincularse con un
 * entrenador, pagar el alta, renovar la suscripción y desbloquear una cuota
 * atrasada— y cada una se había escrito por su cuenta. El resultado era que
 * las cinco decían lo mismo con cinco caras distintas: el círculo del icono
 * medía 68, 64 o 52 px; el título era h1 o h2; la salida era un botón fantasma
 * en unas y un enlace subrayado en otras; y dos de ellas no hacían scroll, así
 * que en un móvil pequeño el botón de pagar podía quedarse fuera de la
 * pantalla.
 *
 * Que se parezcan no es cuestión de gusto. Estas cinco pantallas aparecen sin
 * avisar y siempre son malas noticias; si además cada una parece de una app
 * distinta, la sensación no es "me falta un paso", es "algo va mal". Un mismo
 * marco convierte cinco sustos en un trámite reconocible.
 *
 * Lo que cambia de una a otra —el icono, el texto, los botones— entra por
 * props. Lo que no cambia vive aquí: el logo, el marco, el ancho, el scroll y
 * la salida siempre en el mismo sitio.
 */
export function GateScreen({
  icono,
  titulo,
  texto,
  children,
  nota,
  salida = 'Cerrar sesión',
  onSalir,
}: {
  /** El icono del círculo. Es lo primero que se mira: que diga de qué va. */
  icono: keyof typeof Ionicons.glyphMap;
  titulo: string;
  /** Una o dos frases. Qué pasa y qué hay que hacer. */
  texto?: React.ReactNode;
  /** Lo propio de esta puerta: campos, precio, botones. */
  children: React.ReactNode;
  /** Letra pequeña bajo la tarjeta. */
  nota?: React.ReactNode;
  /** Texto de la salida ("Usar otra cuenta" cuando la cuenta es el problema). */
  salida?: string;
  onSalir: () => void;
}) {
  const { height } = useWindowDimensions();
  return (
    <ScreenContainer
      contentStyle={styles.contenido}
      maxWidth={520}
      portada={<Cinta tipo="portada" alto={Math.round(height * 0.62)} />}
    >
      <Logo />
      <Ionicons name={icono} size={30} color={colors.text} style={styles.icono} />
      <Text style={styles.titulo}>{titulo}</Text>
      {typeof texto === 'string' ? <Text style={styles.texto}>{texto}</Text> : texto}
      {/* Sin caja: como el resto de la app del alumno. */}
      <SinTarjetas>{children}</SinTarjetas>

      {nota ? <Text style={styles.nota}>{nota}</Text> : null}

      <Pressable onPress={onSalir} style={styles.salida} hitSlop={8}>
        <Text style={styles.salidaTexto}>{salida}</Text>
      </Pressable>
    </ScreenContainer>
  );
}

/**
 * El párrafo de estas pantallas, para el contenido que va dentro de `children`
 * y quiere el mismo aire que el de arriba.
 */
export function GateText({ children }: { children: React.ReactNode }) {
  return <Text style={styles.texto}>{children}</Text>;
}

const styles = StyleSheet.create({
  // Abajo, al alcance del pulgar; la cinta respira arriba.
  contenido: { flexGrow: 1, justifyContent: 'flex-end' },
  icono: { marginBottom: spacing.sm },
  titulo: { ...typography.hero, color: colors.text },
  texto: { ...typography.body, fontSize: 17, lineHeight: 25, color: colors.textMuted, marginTop: spacing.xs },
  nota: { ...typography.small, color: colors.textMuted, marginTop: spacing.md },
  salida: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: spacing.md },
  salidaTexto: { ...typography.body, color: colors.textMuted },
});
