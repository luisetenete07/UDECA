import { Redirect } from 'expo-router';

/**
 * Las notificaciones viven en la pestaña "Luis" (app/(client)/luis.tsx). Esta
 * dirección se queda porque los avisos que ya están en los móviles y los
 * enlaces guardados apuntan aquí.
 */
export default function NotificacionesScreen() {
  return <Redirect href="/(client)/luis" />;
}
