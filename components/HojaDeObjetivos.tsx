import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Texto';
import { Button } from './Button';
import { Realismo } from './RealismoDelObjetivo';
import { Sheet } from './Sheet';
import { TextField } from './TextField';
import { showToast } from './Toast';
import { useAuth } from '../lib/auth-context';
import { updateUserProfile } from '../lib/firestore/users';
import { MAX_OBJETIVO, objetivosDe, objetivosParaGuardar, PLAZOS, type Objetivos } from '../lib/objetivos';
import { colors, fonts, spacing, typography } from '../lib/theme';

/**
 * LOS TRES OBJETIVOS, EN UNA HOJA.
 *
 * Corto, medio y largo plazo, cada uno con lo realista que tiene que ser
 * (lib/objetivos.ts): "Realista 3/3", "2/3" y "1/3". En la portada solo va el
 * próximo, en una línea; al tocarlo se abren los tres aquí, y aquí mismo se
 * cambian. Luis los ve en la ficha del alumno.
 */
export function HojaDeObjetivos({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { profile, refreshProfile } = useAuth();
  const [borrador, setBorrador] = useState<Objetivos>(objetivosDe(profile));
  const [guardando, setGuardando] = useState(false);

  // Al abrir, lo que hay guardado: un borrador a medias de otro día confunde.
  useEffect(() => {
    if (visible) setBorrador(objetivosDe(profile));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const guardar = async () => {
    if (!profile) return;
    setGuardando(true);
    try {
      await updateUserProfile(profile.uid, objetivosParaGuardar(borrador));
      await refreshProfile();
      onClose();
      showToast('Objetivos guardados');
    } catch {
      showToast('No se pudieron guardar. Inténtalo otra vez.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      titulo="Tus objetivos"
      descripcion="Uno por plazo, en una línea. Cámbialos cuando quieras: según avanzas, los de ahora se quedan cortos."
    >
      {PLAZOS.map((p) => (
        <View key={p.clave} style={styles.campo}>
          <View style={styles.fila}>
            <Text style={styles.plazo}>{p.etiqueta}</Text>
            <Realismo plazo={p} />
          </View>
          <Text style={styles.pista}>{p.pista}</Text>
          <TextField
            value={borrador[p.clave]}
            onChangeText={(v) => setBorrador((b) => ({ ...b, [p.clave]: v.slice(0, MAX_OBJETIVO) }))}
            placeholder={p.ejemplo}
            maxLength={MAX_OBJETIVO}
            containerStyle={{ marginBottom: 0 }}
          />
        </View>
      ))}
      <Button title="Guardar objetivos" onPress={guardar} loading={guardando} style={{ marginTop: spacing.sm }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  campo: { marginBottom: spacing.lg, gap: 4 },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  plazo: { ...typography.h3, color: colors.text, fontFamily: fonts.heading },
  pista: { ...typography.small, color: colors.textMuted, marginBottom: 4 },
});
