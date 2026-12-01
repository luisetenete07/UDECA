import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from './Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { DragList } from './DragList';
import { MiniaturaCurso } from './MiniaturaCurso';
import { Opciones } from './Opciones';
import { TextField } from './TextField';
import { colors, fieldLabel, fonts, radius, spacing, typography } from '../lib/theme';
import { LARGO_DEL_NUMERO, numeroDeMini } from '../lib/curso';
import { useAuth } from '../lib/auth-context';
import { elegirPdf, motivoParaNoSubir, subirPdf, tamanoLegible } from '../lib/firestore/materiales';
import { frase, t } from '../lib/idioma';
import type { ContenidoDeCurso, Lesson, MiniClase } from '../lib/types';

/** Hasta dónde llegan las notas de una clase: el curso entero vive en un documento. */
const MAX_NOTAS = 2000;

/**
 * El número de la lección, a mano.
 *
 * Una casilla pequeña al lado de "Lección": vacía, enseña de pista el número
 * que le toca por su posición (y ese es el que ve el alumno); escrito, manda el
 * de Luis. Se guarda tal cual se escribe y se recorta al mostrarlo: recortar
 * mientras se teclea no dejaría escribir "3 bis".
 */
function CasillaDeNumero({
  valor,
  automatico,
  pequena,
  onCambiar,
}: {
  valor?: string;
  automatico: string;
  pequena?: boolean;
  onCambiar: (numero: string | undefined) => void;
}) {
  return (
    <TextInput
      value={valor ?? ''}
      onChangeText={(v) => onCambiar(v.slice(0, LARGO_DEL_NUMERO) || undefined)}
      placeholder={automatico}
      placeholderTextColor={colors.textFaint}
      maxLength={LARGO_DEL_NUMERO}
      autoCorrect={false}
      accessibilityLabel={`Número (vacío: ${automatico})`}
      style={[styles.casilla, pequena && styles.casillaPequena]}
    />
  );
}

/**
 * Una lección dentro del editor de cursos, con sus mini clases.
 *
 * Vive aparte porque una lección ya no es un par de campos: tiene tipo,
 * enlace, duración, miniatura, candado y una lista de mini clases que se
 * pueden reordenar. Todo eso dentro de la pantalla del curso convertía el
 * editor en una pared de cuatrocientas líneas donde no se distinguía qué
 * pertenecía a qué.
 *
 * Las mini clases empiezan PLEGADAS y solo aparecen si el entrenador las pide.
 * La mayoría de las lecciones son una lección y ya está; enseñar siempre una
 * sección de "mini clases" vacía sugiere que falta rellenarla.
 */

/**
 * Los campos comunes: tipo, enlace y duración. Y la miniatura SOLO en las
 * lecciones: una mini clase usa la de la plataforma del enlace, porque las
 * fotos subidas viven dentro del documento del curso y se lo comen (ver
 * lib/video.ts).
 */
function CamposDeContenido({
  contenido,
  onCambiar,
  thumbURL,
  onMiniatura,
  onQuitarMiniatura,
  compacto,
}: {
  contenido: ContenidoDeCurso;
  onCambiar: (campos: Partial<ContenidoDeCurso>) => void;
  /** Sin estas tres, no se ofrece subir nada: es una mini clase. */
  thumbURL?: string;
  onMiniatura?: () => void;
  onQuitarMiniatura?: () => void;
  compacto?: boolean;
}) {
  const esPdf = (contenido.kind ?? 'video') === 'pdf';
  // El material complementario empieza plegado, salvo que ya tenga algo.
  const conMaterial = !!contenido.description || (!esPdf && (!!contenido.pdfUrl || !!contenido.pdfArchivo));
  const [material, setMaterial] = useState(conMaterial);
  /*
   * EL PDF, POR ENLACE O COMO ARCHIVO (lo eligió Luis):
   *  - Enlace: se lee dentro de la app y no se puede descargar. Protegido.
   *  - Archivo: se sube desde aquí y el alumno lo descarga. Desprotegido.
   * Una clase lleva uno u otro: elegir uno quita el otro.
   */
  const { profile } = useAuth();
  const [modoPdf, setModoPdf] = useState<'enlace' | 'archivo'>(contenido.pdfArchivo ? 'archivo' : 'enlace');
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [errorPdf, setErrorPdf] = useState<string | null>(null);
  const subir = async () => {
    if (!profile) return;
    setErrorPdf(null);
    const archivo = await elegirPdf();
    if (!archivo) return;
    const motivo = motivoParaNoSubir(archivo);
    if (motivo) {
      setErrorPdf(motivo);
      return;
    }
    setSubiendo(frase`Subiendo… 0 %`);
    try {
      const subido = await subirPdf(archivo, profile.uid, (hechas, total) =>
        setSubiendo(frase`Subiendo… ${Math.round((hechas / total) * 100)} %`)
      );
      onCambiar({ pdfArchivo: subido, pdfUrl: undefined });
    } catch {
      setErrorPdf('No se pudo subir. Inténtalo otra vez.');
    } finally {
      setSubiendo(null);
    }
  };
  return (
    <>
      {/* Quién la ve. Va aquí arriba, junto al tipo de contenido, porque es
          una decisión del mismo orden: qué es esto y para quién es. */}
      <Pressable
        onPress={() => onCambiar({ vip: contenido.vip === true ? undefined : true })}
        style={styles.filaVip}
        hitSlop={6}
        accessibilityRole="switch"
        accessibilityState={{ checked: contenido.vip === true }}
      >
        <Ionicons
          name={contenido.vip === true ? 'lock-closed' : 'people-outline'}
          size={16}
          color={contenido.vip === true ? colors.primaryBright : colors.textMuted}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.vipTitulo, contenido.vip === true && { color: colors.primaryBright }]}>
            {contenido.vip === true ? 'Solo alumnos VIP' : 'Para todos tus alumnos'}
          </Text>
          {!compacto ? (
            <Text style={styles.vipPista}>
              {contenido.vip === true
                ? 'Solo la ven los alumnos que hayas marcado como VIP en su ficha. Para el resto no existe.'
                : 'Toca para reservarla a tus alumnos VIP.'}
            </Text>
          ) : null}
        </View>
        <View style={[styles.vipInterruptor, contenido.vip === true && styles.vipInterruptorOn]}>
          <View style={[styles.vipBola, contenido.vip === true && styles.vipBolaOn]} />
        </View>
      </Pressable>

      <Opciones
        opciones={[
          { valor: 'video', texto: 'Vídeo' },
          { valor: 'pdf', texto: 'E-book / PDF' },
        ]}
        valor={contenido.kind ?? 'video'}
        onChange={(k) => k && onCambiar({ kind: k as 'video' | 'pdf' })}
      />

      <TextField
        value={esPdf ? (contenido.pdfUrl ?? '') : (contenido.videoUrl ?? '')}
        onChangeText={(v) => onCambiar(esPdf ? { pdfUrl: v } : { videoUrl: v })}
        placeholder={
          esPdf
            ? 'Enlace de Drive, Dropbox o URL .pdf'
            : 'Enlace de Vimeo o URL .mp4'
        }
        autoCapitalize="none"
        containerStyle={{ marginTop: spacing.sm }}
      />

      {/* La duración y la miniatura, juntas: la duración se pinta encima de la
          imagen, así que se rellena mirándola. */}
      <View style={styles.filaMiniatura}>
        <Pressable onPress={onMiniatura} disabled={!onMiniatura} hitSlop={4}>
          <MiniaturaCurso
            contenido={contenido}
            thumbURL={thumbURL}
            tamano={compacto ? 'mini' : 'fila'}
          />
        </Pressable>
        <View style={{ flex: 1 }}>
          <TextField
            value={contenido.durationLabel ?? ''}
            onChangeText={(v) => onCambiar({ durationLabel: v })}
            placeholder="Duración (ej. 12 min)"
            containerStyle={{ marginBottom: spacing.xs }}
          />
          {/* Subir, quitar (y dejarla VACÍA, sin la del vídeo) o volver a la
              del vídeo. Las mini clases no suben, pero sí se pueden vaciar. */}
          <View style={styles.accionesMiniatura}>
            {onMiniatura ? (
              <Pressable onPress={onMiniatura} hitSlop={6}>
                <Text style={styles.enlaceMiniatura}>{thumbURL ? 'Cambiar miniatura' : 'Subir miniatura'}</Text>
              </Pressable>
            ) : null}
            {contenido.sinMiniatura ? (
              <Pressable onPress={() => onCambiar({ sinMiniatura: undefined })} hitSlop={6}>
                <Text style={styles.enlaceMiniatura}>Usar la del vídeo</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  onQuitarMiniatura?.();
                  onCambiar({ sinMiniatura: true });
                }}
                hitSlop={6}
              >
                <Text style={[styles.enlaceMiniatura, styles.enlaceQuitar]}>Quitar miniatura</Text>
              </Pressable>
            )}
          </View>
          {!onMiniatura ? (
            <Text style={styles.pistaMiniatura}>
              {contenido.sinMiniatura ? 'Sin miniatura.' : 'La miniatura la pone la plataforma del vídeo.'}
            </Text>
          ) : null}
        </View>
      </View>

      {/*
        MATERIAL COMPLEMENTARIO, DEBAJO DE CADA CLASE: unas notas y, si la
        clase es un vídeo, un PDF. El alumno lo ve debajo de la clase.

        El PDF va por ENLACE, como los e-books: la app no tiene dónde guardar
        archivos (el curso entero vive en un documento de Firestore, de un
        mega como mucho), y un enlace de Drive se lee dentro de la app sin
        poder descargarlo.
      */}
      <Pressable
        onPress={() => setMaterial((v) => !v)}
        style={styles.filaMaterial}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityState={{ expanded: material }}
      >
        <Ionicons name={material ? 'chevron-down' : 'chevron-forward'} size={16} color={colors.textMuted} />
        <Ionicons name="attach-outline" size={15} color={colors.primary} />
        <Text style={styles.tituloMaterial}>Material complementario</Text>
        {!material ? (
          <Text style={styles.pistaMinis}>
            {conMaterial
              ? [contenido.description ? 'notas' : null, !esPdf && (contenido.pdfUrl || contenido.pdfArchivo) ? 'PDF' : null]
                  .filter(Boolean)
                  .join(' y ')
              : esPdf
                ? 'notas'
                : 'notas o PDF'}
          </Text>
        ) : null}
      </Pressable>
      {material ? (
        <View style={styles.zonaMaterial}>
          <TextField
            label="Notas"
            value={contenido.description ?? ''}
            onChangeText={(v) => onCambiar({ description: v.slice(0, MAX_NOTAS) || undefined })}
            placeholder="Lo que quieras que lea debajo de la clase: puntos clave, errores típicos…"
            multiline
            numberOfLines={3}
            maxLength={MAX_NOTAS}
          />
          {!esPdf ? (
            <>
              <Text style={styles.rotuloPdf}>PDF complementario</Text>
              <Opciones
                opciones={[
                  { valor: 'enlace', texto: 'Enlace · protegido' },
                  { valor: 'archivo', texto: 'Archivo · descargable' },
                ]}
                valor={modoPdf}
                onChange={(m) => {
                  if (!m || m === modoPdf) return;
                  setModoPdf(m as 'enlace' | 'archivo');
                  setErrorPdf(null);
                  // Uno u otro: el que se deja se quita de la clase.
                  onCambiar(m === 'archivo' ? { pdfUrl: undefined } : { pdfArchivo: undefined });
                }}
              />
              {modoPdf === 'enlace' ? (
                <>
                  <TextField
                    value={contenido.pdfUrl ?? ''}
                    onChangeText={(v) => onCambiar({ pdfUrl: v.trim() ? v : undefined })}
                    placeholder="Enlace de Drive, Dropbox o URL .pdf"
                    autoCapitalize="none"
                    accessibilityLabel={t('Enlace del PDF complementario')}
                    containerStyle={{ marginTop: spacing.sm, marginBottom: spacing.xs }}
                  />
                  <Text style={styles.pista}>
                    Sube el PDF a Google Drive, compártelo como «Cualquier persona con el enlace» y pega
                    aquí el enlace. Tus alumnos lo leen dentro de la app, sin poder descargarlo.
                  </Text>
                </>
              ) : (
                <View style={styles.zonaArchivo}>
                  {contenido.pdfArchivo ? (
                    <View style={styles.archivo}>
                      <Ionicons name="document-attach-outline" size={20} color={colors.primary} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.archivoNombre} numberOfLines={1}>
                          {contenido.pdfArchivo.nombre}
                        </Text>
                        <Text style={styles.pistaMiniatura}>{tamanoLegible(contenido.pdfArchivo.bytes)}</Text>
                      </View>
                      <Pressable onPress={subir} hitSlop={6} disabled={!!subiendo}>
                        <Text style={styles.enlaceMiniatura}>Cambiar</Text>
                      </Pressable>
                      <Pressable onPress={() => onCambiar({ pdfArchivo: undefined })} hitSlop={6} disabled={!!subiendo}>
                        <Text style={[styles.enlaceMiniatura, styles.enlaceQuitar]}>Quitar</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Button
                      title={subiendo ?? 'Subir PDF'}
                      variant="secondary"
                      onPress={subir}
                      loading={false}
                      disabled={!!subiendo}
                    />
                  )}
                  {subiendo && contenido.pdfArchivo ? <Text style={styles.pista}>{subiendo}</Text> : null}
                  {errorPdf ? <Text style={styles.errorPdf}>{errorPdf}</Text> : null}
                  <Text style={styles.pista}>
                    {frase`Tus alumnos lo descargan tal cual: no va protegido. Hasta ${tamanoLegible(10 * 1024 * 1024)}.`}
                  </Text>
                </View>
              )}
            </>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

export function EditorDeLeccion({
  leccion,
  numero,
  automatico,
  onCambiar,
  onQuitar,
  onMiniatura,
  onQuitarMiniatura,
  onMiniCambiar,
  onMiniNueva,
  onMiniQuitar,
  onMiniReordenar,
  handleProps,
}: {
  leccion: Lesson;
  /** El número que se ve (el suyo o el que toca) y el que tendría sin el suyo. */
  numero: string;
  automatico: string;
  onCambiar: (campos: Partial<Lesson>) => void;
  onQuitar: () => void;
  onMiniatura: () => void;
  onQuitarMiniatura: () => void;
  onMiniCambiar: (miniId: string, campos: Partial<MiniClase>) => void;
  onMiniNueva: () => void;
  onMiniQuitar: (miniId: string) => void;
  onMiniReordenar: (de: number, a: number) => void;
  handleProps?: object;
}) {
  const minis = leccion.minis ?? [];
  const [abiertas, setAbiertas] = useState(minis.length > 0);

  return (
    <View style={styles.bloque}>
      <View style={styles.cabecera}>
        <View style={styles.asa} {...handleProps}>
          <Ionicons name="reorder-two-outline" size={20} color={colors.textFaint} />
        </View>
        <Text style={styles.numero}>Lección</Text>
        <CasillaDeNumero
          valor={leccion.numero}
          automatico={automatico}
          onCambiar={(n) => onCambiar({ numero: n })}
        />
        <View style={{ flex: 1 }} />
        <Pressable onPress={onQuitar} hitSlop={8}>
          <Ionicons name="close" size={16} color={colors.danger} />
        </Pressable>
      </View>

      <TextField
        value={leccion.title}
        onChangeText={(v) => onCambiar({ title: v })}
        placeholder="Título de la lección"
      />

      <CamposDeContenido
        contenido={leccion}
        onCambiar={onCambiar}
        thumbURL={leccion.thumbURL}
        onMiniatura={onMiniatura}
        onQuitarMiniatura={onQuitarMiniatura}
      />

      <TextField
        label="Candado (días)"
        value={leccion.unlockAfterDays ? String(leccion.unlockAfterDays) : ''}
        onChangeText={(v) => onCambiar({ unlockAfterDays: parseInt(v, 10) || undefined })}
        placeholder="Ej. 30"
        keyboardType="numeric"
        containerStyle={{ marginBottom: spacing.xs }}
      />
      <Text style={styles.pista}>
        Días que el alumno debe llevar en tu grupo para verla. Vacío: desde el
        primer día. Alcanza también a sus mini clases.
      </Text>

      {/* Mini clases: plegadas hasta que hagan falta. */}
      <Pressable onPress={() => setAbiertas((v) => !v)} style={styles.filaMinis} hitSlop={6}>
        <Ionicons
          name={abiertas ? 'chevron-down' : 'chevron-forward'}
          size={16}
          color={colors.textMuted}
        />
        <Text style={styles.tituloMinis}>
          Mini clases{minis.length > 0 ? ` · ${minis.length}` : ''}
        </Text>
        {!abiertas && minis.length === 0 ? (
          <Text style={styles.pistaMinis}>opcional</Text>
        ) : null}
      </Pressable>

      {abiertas ? (
        <View style={styles.zonaMinis}>
          {minis.length === 0 ? (
            <Text style={styles.pista}>
              Trocea la lección en vídeos más cortos. Si no la necesitas, déjala
              vacía: la lección funciona igual con su propio vídeo.
            </Text>
          ) : null}

          <DragList
            items={minis}
            keyOf={(m) => m.id}
            onReorder={onMiniReordenar}
            handleOnly
            gap={spacing.sm}
            renderItem={(mini, i, arrastrando, asa) => (
              <View style={[styles.mini, arrastrando && styles.miniArrastrando]}>
                <View style={styles.cabecera}>
                  <View style={styles.asa} {...asa}>
                    <Ionicons name="reorder-two-outline" size={18} color={colors.textFaint} />
                  </View>
                  <Text style={styles.numeroMini}>Mini</Text>
                  <CasillaDeNumero
                    valor={mini.numero}
                    automatico={numeroDeMini(numero, {}, i)}
                    pequena
                    onCambiar={(n) => onMiniCambiar(mini.id, { numero: n })}
                  />
                  <View style={{ flex: 1 }} />
                  <Pressable onPress={() => onMiniQuitar(mini.id)} hitSlop={8}>
                    <Ionicons name="close" size={15} color={colors.danger} />
                  </Pressable>
                </View>
                <TextField
                  value={mini.title}
                  onChangeText={(v) => onMiniCambiar(mini.id, { title: v })}
                  placeholder="Título de la mini clase"
                />
                <CamposDeContenido
                  contenido={mini}
                  onCambiar={(campos) => onMiniCambiar(mini.id, campos)}
                  compacto
                />
              </View>
            )}
          />

          <Button
            title="+ Añadir mini clase"
            variant="ghost"
            onPress={onMiniNueva}
            style={{ marginTop: spacing.sm }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloque: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceAlt,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  asa: { paddingVertical: 2, paddingRight: 2 },
  numero: { ...typography.label, color: colors.primary },
  numeroMini: { ...typography.label, color: colors.textMuted, fontSize: 11 },
  casilla: {
    ...typography.label,
    color: colors.primary,
    fontFamily: fonts.semiBold,
    width: 64,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    textAlign: 'center',
  },
  casillaPequena: { fontSize: 11, width: 56, paddingVertical: 2, color: colors.textMuted },
  pista: { ...typography.small, color: colors.textFaint, marginBottom: spacing.sm },
  filaVip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  vipTitulo: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  vipPista: { ...typography.small, color: colors.textFaint, fontSize: 11, marginTop: 1, lineHeight: 15 },
  vipInterruptor: {
    width: 38,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  vipInterruptorOn: { backgroundColor: colors.primaryMuted, borderColor: colors.hairline },
  vipBola: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.textFaint },
  vipBolaOn: { backgroundColor: colors.primary, alignSelf: 'flex-end' },
  filaMiniatura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  enlaceMiniatura: { ...typography.small, color: colors.primaryBright, fontFamily: fonts.semiBold },
  enlaceQuitar: { color: colors.danger },
  accionesMiniatura: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  pistaMiniatura: { ...typography.small, color: colors.textFaint, fontSize: 11 },
  filaMinis: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tituloMinis: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  filaMaterial: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  tituloMaterial: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  zonaMaterial: { paddingTop: spacing.xs },
  rotuloPdf: { ...fieldLabel },
  zonaArchivo: { marginTop: spacing.sm, gap: spacing.xs },
  archivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
  },
  archivoNombre: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  errorPdf: { ...typography.small, color: colors.danger },
  pistaMinis: { ...typography.small, color: colors.textFaint, flex: 1 },
  zonaMinis: { paddingLeft: spacing.sm, borderLeftWidth: 1, borderLeftColor: colors.border },
  mini: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
  },
  miniArrastrando: { borderColor: colors.hairline },
});
