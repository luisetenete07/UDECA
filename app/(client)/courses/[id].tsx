import React, { useEffect, useMemo, useState } from 'react';
import { frase, t } from '../../../lib/idioma';
import { useLocalSearchParams } from 'expo-router';
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../../../components/Texto';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingScreen } from '../../../components/LoadingScreen';
import { PressableScale } from '../../../components/PressableScale';
import { MiniaturaCurso } from '../../../components/MiniaturaCurso';
import { ProgressRing } from '../../../components/ProgressRing';
import { ScreenContainer } from '../../../components/ScreenContainer';
import { VideoPlayer } from '../../../components/VideoPlayer';
import {
  BotonLeerEntero,
  EmbeddedDoc,
  LectorAPantallaCompleta,
} from '../../../components/LectorDePdf';
import { VisorDeVideo } from '../../../components/VisorDeVideo';
import { esEbook } from '../../../lib/visorDeEbook';
import {
  useProteccionDePantalla,
  useSinCopiaEnWeb,
} from '../../../components/MarcaDeAgua';
import { avisoDeCaptura, avisoDeProteccion } from '../../../lib/marcaDeAgua';
import { showToast } from '../../../components/Toast';
import { guardarPdf, tamanoLegible } from '../../../lib/firestore/materiales';
import { useAuth } from '../../../lib/auth-context';
import { getCourse } from '../../../lib/firestore/courses';
import { getCourseProgress, setLessonsSeen } from '../../../lib/firestore/courseProgress';
import { contenidosDeLeccion, estadoDeCurso, tieneContenido } from '../../../lib/courseProgress';
import { numeroDeMini, numerosDeLecciones } from '../../../lib/curso';
import { claseCerrada, cuantasCerradas, cursoParaMi, esVip } from '../../../lib/vip';
import { colors, fonts, radius, spacing, typography } from '../../../lib/theme';
import type { ContenidoDeCurso, Course, Lesson } from '../../../lib/types';

const DAY_MS = 24 * 60 * 60 * 1000;

export default function ClientCourseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [vistas, setVistas] = useState<string[]>([]);

  // Antigüedad del alumno (días desde que se creó su cuenta): abre candados.
  const memberDays = profile ? Math.floor((Date.now() - profile.createdAt) / DAY_MS) : 0;
  const isLocked = (lesson: Lesson) =>
    !!lesson.unlockAfterDays && memberDays < lesson.unlockAfterDays;

  const vip = esVip(profile);
  /**
   * Lo que este alumno puede abrir: con eso se cuenta todo (el anillo, el
   * siguiente, el "terminado"). La lista pinta el curso entero; si contara las
   * clases con candado, su avance no llegaría nunca al 100 %.
   */
  const accesible = useMemo(() => (course ? cursoParaMi(course, vip) : null), [course, vip]);

  /** Lo que se dice al tocar una clase VIP. Sin precio: se habla con Luis. */
  const avisarVip = () =>
    showToast('Esta clase es VIP. Si quieres acceder, háblalo con Luis.');

  // Secciones desplegadas (todas empiezan CERRADAS: el índice primero).
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!id) return;
    (async () => {
      // El curso ENTERO: lo VIP también se enseña, con candado (ver
      // lib/vip.ts). Lo que se cuenta sale de `accesible`, más abajo.
      const c = await getCourse(id);
      setCourse(c);
      // Nada de autoseleccionar la primera lección: el curso se abre por su
      // índice de secciones y el alumno elige dónde entrar.
      setLoading(false);
    })();
    if (profile) {
      getCourseProgress(profile.uid)
        .then((m) => setVistas(m[id] ?? []))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, profile?.uid]);

  /**
   * Marcar o desmarcar una lección.
   *
   * Se pinta al momento y se guarda detrás: nadie debería esperar a la red
   * para ver un check. Si el guardado falla se deshace y se avisa, que es la
   * única forma honesta de hacerlo — dejar el check puesto sería mentirle al
   * alumno y, de paso, a su entrenador.
   */
  const alternarVista = (lessonId: string) => {
    if (!profile || !id) return;
    const antes = vistas;
    const ahora = antes.includes(lessonId)
      ? antes.filter((x) => x !== lessonId)
      : [...antes, lessonId];
    setVistas(ahora);
    setLessonsSeen(profile.uid, id, ahora).catch(() => {
      setVistas(antes);
      showToast('No se pudo guardar. Inténtalo de nuevo.');
    });
  };

  /**
   * Lo que se está viendo, que puede ser una lección o una mini clase suya.
   *
   * Se busca en los dos niveles porque para el alumno son lo mismo: un vídeo
   * que se abre. La diferencia —que una esté dentro de otra— es cosa de cómo
   * el entrenador lo ha organizado, no de cómo se ve.
   */
  const activeLesson = useMemo<ContenidoDeCurso | null>(() => {
    if (!course || !activeLessonId) return null;
    for (const section of course.sections) {
      for (const l of section.lessons) {
        if (l.id === activeLessonId) return l;
        const mini = (l.minis ?? []).find((m) => m.id === activeLessonId);
        if (mini) return mini;
      }
    }
    return null;
  }, [course, activeLessonId]);

  /** La lección a la que pertenece lo que se ve (para su candado y su texto). */
  const leccionDeLoActivo = useMemo<Lesson | null>(() => {
    if (!course || !activeLessonId) return null;
    for (const section of course.sections) {
      for (const l of section.lessons) {
        if (l.id === activeLessonId || (l.minis ?? []).some((m) => m.id === activeLessonId)) {
          return l;
        }
      }
    }
    return null;
  }, [course, activeLessonId]);

  if (loading) return <LoadingScreen />;
  if (!course || !accesible) return <EmptyState title="Curso no encontrado" />;

  const enElCurso = course.sections.reduce((sum, s) => sum + s.lessons.length, 0);
  const totalLessons = accesible.sections.reduce((sum, s) => sum + s.lessons.length, 0);
  const estado = estadoDeCurso(accesible, vistas, memberDays);
  const conCandado = cuantasCerradas(course, vip);
  const vista = (lessonId: string) => vistas.includes(lessonId);

  return (
    <ScreenContainer maxWidth={860}>
      {/* La portada del curso, no el vídeo: el vídeo se abre a pantalla
          completa al tocar una lección (ver ReproductorLeccion). Antes se
          cambiaba aquí arriba y había que subir a buscarlo cada vez, en móvil
          y en ordenador. */}
      {course.coverURL ? (
        <Image source={{ uri: course.coverURL }} style={styles.courseCover} resizeMode="cover" />
      ) : null}

      <View style={styles.privateBadge}>
        <Ionicons name="lock-closed" size={13} color={colors.primary} />
        <Text style={styles.privateText}>Contenido privado · solo para miembros</Text>
      </View>

      <View style={styles.courseHead}>
        {estado.total > 0 ? (
          <ProgressRing
            size={62}
            thickness={5}
            progress={estado.ratio}
            value={`${estado.hechas}/${estado.total}`}
            label="vistas"
          />
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.courseTitle}>{course.title}</Text>
          <Text style={styles.courseMeta}>
            {/* El total es el del anillo —lo que se puede ver hoy—, no todas
                las lecciones creadas: dos cifras distintas a dos dedos una de
                otra hacen dudar de las dos. Lo que falta por subir se dice
                aparte, que es una noticia buena y no un descuadre. */}
            {estado.terminado
              ? 'Curso completado'
              : `${course.sections.length} ${course.sections.length === 1 ? 'sección' : 'secciones'} · ${estado.total} ${estado.total === 1 ? 'vídeo' : 'vídeos'}`}
            {totalLessons > estado.total
              ? ` · ${totalLessons - estado.total} en camino`
              : ''}
            {conCandado > 0 ? frase` · ${conCandado} solo VIP` : ''}
          </Text>
        </View>
      </View>

      {enElCurso === 0 ? (
        <EmptyState title="Este curso aún no tiene lecciones" />
      ) : (
        course.sections.map((section) => {
          const open = !!openSections[section.id];
          return (
          <View key={section.id} style={styles.section}>
            {/* Cabecera de la sección: se toca para entrar/salir. La miniatura
                va pequeña al lado del título, nunca a pantalla completa. */}
            <Pressable
              onPress={() => setOpenSections((p) => ({ ...p, [section.id]: !open }))}
            >
              <Card style={[styles.sectionHead, open && styles.sectionHeadOpen]}>
                {section.coverURL ? (
                  <Image
                    source={{ uri: section.coverURL }}
                    style={styles.sectionThumb}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.sectionThumb, styles.sectionThumbEmpty]}>
                    <Ionicons name="albums-outline" size={18} color={colors.textFaint} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionName}>{section.title}</Text>
                  <View style={styles.sectionMetaFila}>
                    <Text style={styles.sectionMeta}>
                      {(() => {
                        // Se cuenta lo que se puede VER: una lección que solo
                        // agrupa mini clases no es un vídeo más, y contarla haría
                        // que los números de la sección no cuadraran con las filas.
                        const n = section.lessons.reduce(
                          (t, l) => t + contenidosDeLeccion(l).length,
                          0
                        );
                        const cerradas = cuantasCerradas({ ...course, sections: [section] }, vip);
                        return `${n} ${n === 1 ? 'vídeo' : 'vídeos'}${cerradas > 0 ? frase` · ${cerradas} solo VIP` : ''}`;
                      })()}
                    </Text>
                    {/* La duración que puso Luis al módulo: lo que va a llevar
                        antes de abrirlo. */}
                    {section.durationLabel ? (
                      <View style={styles.sectionDuracion}>
                        <Ionicons name="time-outline" size={12} color={colors.textMuted} />
                        <Text style={styles.sectionDuracionTexto}>{section.durationLabel}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Ionicons
                  name={open ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={colors.textMuted}
                />
              </Card>
            </Pressable>
            {open
              ? section.lessons.map((lesson, index) => {
                  // El número que puso Luis, o el que toca (lib/curso.ts).
                  const numeroLeccion = numerosDeLecciones(section.lessons)[index].numero;
                  const locked = isLocked(lesson);
                  const daysLeft = locked ? lesson.unlockAfterDays! - memberDays : 0;
                  // VIP manda sobre el tiempo: aunque pasaran los días, sin
                  // ser VIP seguiría cerrada.
                  const cerradaVip = claseCerrada(lesson, vip);
                  const minis = lesson.minis ?? [];
                  // Una lección puede ser solo un contenedor: sin vídeo propio
                  // y con mini clases dentro. Entonces la fila no se abre, se
                  // usa para agrupar.
                  const abrible = tieneContenido(lesson);
                  return (
                    <View key={lesson.id}>
                      <FilaDeContenido
                        contenido={lesson}
                        thumbURL={lesson.thumbURL}
                        numero={numeroLeccion}
                        bloqueada={locked || cerradaVip}
                        soloVip={cerradaVip}
                        diasQueFaltan={daysLeft}
                        activa={lesson.id === activeLessonId}
                        vista={vista(lesson.id)}
                        abrible={abrible}
                        sub={
                          minis.length > 0
                            ? `${minis.length} ${minis.length === 1 ? 'mini clase' : 'mini clases'}`
                            : undefined
                        }
                        onAbrir={() => {
                          if (cerradaVip) {
                            avisarVip();
                            return;
                          }
                          if (locked) {
                            showToast(frase`Se desbloquea en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`);
                            return;
                          }
                          if (abrible) setActiveLessonId(lesson.id);
                        }}
                        onMarcar={() => alternarVista(lesson.id)}
                      />

                      {/* Las mini clases van sangradas y con la miniatura más
                          pequeña: se ve de un vistazo que son de la lección de
                          arriba y no lecciones sueltas. */}
                      {minis.map((mini, j) => {
                        const miniVip = claseCerrada(mini, vip, lesson);
                        return (
                        <FilaDeContenido
                          key={mini.id}
                          contenido={mini}
                          numero={numeroDeMini(numeroLeccion, mini, j)}
                          bloqueada={locked || miniVip}
                          soloVip={miniVip}
                          diasQueFaltan={daysLeft}
                          activa={mini.id === activeLessonId}
                          vista={vista(mini.id)}
                          abrible={tieneContenido(mini)}
                          sangrada
                          onAbrir={() => {
                            if (miniVip) {
                              avisarVip();
                              return;
                            }
                            if (locked) {
                              showToast(
                                frase`Se desbloquea en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`
                              );
                              return;
                            }
                            if (tieneContenido(mini)) setActiveLessonId(mini.id);
                          }}
                          onMarcar={() => alternarVista(mini.id)}
                        />
                        );
                      })}
                    </View>
                  );
                })
              : null}
          </View>
          );
        })
      )}

      <ReproductorLeccion
        contenido={activeLesson}
        leccion={leccionDeLoActivo}
        profile={profile}
        vista={activeLesson ? vista(activeLesson.id) : false}
        haySiguiente={
          !!estado.siguiente && !!activeLesson && estado.siguiente.id !== activeLesson.id
        }
        onCerrar={() => setActiveLessonId(null)}
        onMarcar={() => {
          if (!activeLesson) return;
          alternarVista(activeLesson.id);
          const resto = estadoDeCurso(accesible, [...vistas, activeLesson.id], memberDays).siguiente;
          // Encadenar sin cerrar: terminar una lección y empezar la siguiente
          // son dos gestos que siempre van juntos, así que aquí es uno.
          if (resto && resto.id !== activeLesson.id) setActiveLessonId(resto.id);
          else setActiveLessonId(null);
        }}
      />
    </ScreenContainer>
  );
}

/**
 * La lección, a pantalla completa.
 *
 * Antes el vídeo se cambiaba en una tarjeta arriba del todo y la lista estaba
 * debajo: al tocar la lección catorce había que subir a buscarlo, en móvil y
 * en ordenador. Ahora se abre encima, ocupando la pantalla, y al cerrar la
 * lista sigue justo donde estaba.
 *
 * Es también lo que se espera de un vídeo hoy: se toca y se ve, sin pasos.
 */
function ReproductorLeccion({
  contenido,
  leccion,
  vista,
  haySiguiente,
  onCerrar,
  onMarcar,
  profile,
}: {
  contenido: ContenidoDeCurso | null;
  leccion: Lesson | null;
  vista: boolean;
  haySiguiente: boolean;
  onCerrar: () => void;
  onMarcar: () => void;
  profile: ReturnType<typeof useAuth>['profile'];
}) {
  const esPdf = esEbook(contenido);
  const [pillado, setPillado] = useState(false);
  /** La clase abierta a pantalla completa (components/VisorDeVideo). */
  const [ampliado, setAmpliado] = useState(false);
  /** El e-book de apoyo de una clase de vídeo, abierto a pantalla completa. */
  const [leyendo, setLeyendo] = useState(false);
  /**
   * Si esta ventana ya ha terminado de abrirse.
   *
   * La clase se abre a pantalla completa ENCIMA de esta ventana, y en el
   * iPhone una ventana no se puede abrir mientras la de debajo todavía está
   * entrando: el sistema la descarta sin avisar y el vídeo no sale. Así que se
   * espera a que esta termine (`onShow`) y entonces se abre la otra.
   */
  const [mostrada, setMostrada] = useState(false);
  const conVideo = !!contenido?.videoUrl && !esPdf;
  // Las notas de la clase (su material complementario). Una mini clase sin
  // notas propias enseña las de su lección, que le dan el contexto.
  const notas = contenido?.description?.trim() || leccion?.description?.trim() || '';
  // El PDF complementario de una clase de vídeo (en un e-book, el PDF es la clase).
  const pdfComplementario = conVideo ? contenido?.pdfUrl : undefined;
  // O subido como archivo: ese no se protege, se descarga (lo eligió Luis).
  const archivo = conVideo ? contenido?.pdfArchivo : undefined;
  const [descargando, setDescargando] = useState(false);
  const descargar = async () => {
    if (!archivo) return;
    setDescargando(true);
    try {
      await guardarPdf(archivo.id, archivo.nombre);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo descargar');
    } finally {
      setDescargando(false);
    }
  };
  // La portada, del ancho de la columna de texto: es una foto con un play,
  // no el vídeo, y a lo ancho de un monitor sería un cartel.
  const { width: ancho } = useWindowDimensions();
  const anchoPortada = Math.max(0, Math.min(ancho - spacing.md * 2, 860));
  // Mientras hay una clase abierta, el sistema no deja grabar la pantalla
  // (Android e iOS). Se apaga al cerrar: bloquearlo todo el rato impediría al
  // alumno hacerle una captura a su propio entreno.
  //
  // El aviso de captura es para donde el bloqueo no llega (un iOS antiguo): se
  // tapa la clase y hay que volver a destaparla a mano. No es una cerradura
  // —quien lo intenta ya tiene su captura—, es que sepa que se ha visto.
  //
  // Y si salta con la clase a pantalla completa, se cierra: la tapa va en esta
  // ventana, y por encima seguiría viéndose el vídeo.
  useProteccionDePantalla(!!contenido, () => {
    setPillado(true);
    setAmpliado(false);
  });
  // Y el PDF de una lección también es material del curso: mientras esté
  // abierto, en el navegador no hay menú, ni selección, ni arrastrar fuera.
  useSinCopiaEnWeb(!!contenido);
  /*
   * ABRIR UNA CLASE ES VERLA, A PANTALLA COMPLETA.
   *
   * Al tocar una clase de vídeo, el vídeo se abre directamente a pantalla
   * completa y empieza solo. Al cerrarlo queda esta ventana, con el texto de la
   * lección, el botón de marcarla vista y la portada para volver a verla.
   *
   * Lo mismo al encadenar con la siguiente ("Vista · ir a la siguiente"): este
   * reproductor no se desmonta entre lecciones —cambia lo que enseña—, y la
   * lección nueva se abre igual que si se hubiera tocado en la lista. El
   * e-book de la anterior, en cambio, se cierra.
   */
  useEffect(() => {
    if (!contenido) setMostrada(false);
  }, [!!contenido]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setAmpliado(mostrada && conVideo);
    setLeyendo(false);
  }, [contenido?.id, mostrada, conVideo]);
  if (!contenido) return null;
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onCerrar}
      onShow={() => setMostrada(true)}
      transparent={false}
    >
      <View style={styles.repFondo}>
        <View style={styles.repCabecera}>
          <Pressable onPress={onCerrar} hitSlop={10} style={styles.repCerrar}>
            <Ionicons name="chevron-down" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.repCabeceraTexto} numberOfLines={1}>
            {contenido.title || 'Lección'}
          </Text>
        </View>

        {/*
         * CUANDO LA CLASE ES EL E-BOOK, EL E-BOOK ES LA PANTALLA.
         *
         * Antes caía dentro del mismo `ScrollView` que el texto, en una caja de
         * 480 px, y debajo quedaba media pantalla negra vacía. El navegador
         * encogía la página entera hasta que cabía en esa ranura: el documento
         * salía recortado por arriba y por abajo, y lo que quedaba era
         * demasiado pequeño para leerlo.
         *
         * Aquí no hay scroll nuestro, ni columna de texto, ni tarjeta: el
         * documento ocupa todo lo que hay entre la cabecera y el pie, y quien
         * pasa páginas es el visor. El título ya está arriba —repetirlo debajo
         * era robarle sitio a lo único que importa— y del texto de la lección
         * quedan dos líneas, que es lo que se lee antes de empezar.
         */}
        {esPdf ? (
          <>
            {contenido.pdfUrl ? (
              <EmbeddedDoc url={contenido.pdfUrl} lleno />
            ) : (
              <View style={[styles.docPlaceholder, styles.docPlaceholderLleno]}>
                <Ionicons name="document-text-outline" size={28} color={colors.textFaint} />
                <Text style={styles.metaText}>Documento no disponible</Text>
              </View>
            )}
            <View style={styles.ebookPie}>
              {notas ? (
                <Text style={styles.ebookPieTexto} numberOfLines={2}>
                  {notas}
                </Text>
              ) : null}
              {tieneContenido(contenido) ? (
                <Button
                  title={vista ? 'Quitar de vistas' : haySiguiente ? 'Leída · ir a la siguiente' : 'Marcar como leída'}
                  variant={vista ? 'secondary' : 'primary'}
                  onPress={onMarcar}
                />
              ) : null}
            </View>
          </>
        ) : (
        <ScrollView contentContainerStyle={styles.repContenido}>
          {/* El nombre de quien está viendo la clase, encima de la clase. No
              impide copiar: hace que la copia lleve el nombre de quien la
              filtró, que contra una cámara apuntando a la pantalla es lo
              único que queda. */}
          {/* El vídeo no se ve aquí: se ve a pantalla completa, que es donde se
              abre al entrar en la clase. Aquí queda su portada para volver a
              verlo. Un solo reproductor a la vez: dos cargados eran dos
              vídeos sonando y el doble de datos. */}
          {contenido.videoUrl ? (
            <Pressable
              onPress={() => setAmpliado(true)}
              style={[styles.portada, { width: anchoPortada }]}
              accessibilityRole="button"
              accessibilityLabel={t('Ver la clase a pantalla completa')}
            >
              <MiniaturaCurso
                contenido={contenido}
                thumbURL={leccion && contenido.id === leccion.id ? leccion.thumbURL : undefined}
                tamano="ancha"
                vista={vista}
                style={styles.portadaImagen}
              />
              <View style={styles.portadaVelo} pointerEvents="none">
                <View style={styles.portadaPlay}>
                  <Ionicons name="play" size={30} color={colors.onPrimary} style={{ marginLeft: 3 }} />
                </View>
                <Text style={styles.portadaTexto}>Ver a pantalla completa</Text>
              </View>
            </Pressable>
          ) : (
            <View style={{ width: anchoPortada }}>
              <VideoPlayer url={undefined} />
            </View>
          )}
          <VisorDeVideo
            visible={ampliado}
            url={contenido.videoUrl}
            titulo={contenido.title}
            profile={profile}
            onCerrar={() => setAmpliado(false)}
          />

          {/* El texto se queda en su columna legible aunque el vídeo sea muy
              ancho: una línea de 2.000 px no la lee nadie. */}
          <View style={styles.repTexto}>
          {/* Se le dice lo que hay, y solo lo que hay: en móvil el sistema no
              deja grabar; en web no hay forma de impedirlo y prometerlo sería
              mentir. Lo que sí es verdad en las dos es que el vídeo lleva su
              nombre encima. */}
          {contenido.videoUrl ? (
            <View style={styles.avisoProteccion}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.textFaint} />
              <Text style={styles.avisoProteccionTexto}>{avisoDeProteccion(Platform.OS)}</Text>
            </View>
          ) : null}

          <Text style={styles.lessonTitle}>{contenido.title}</Text>
          {contenido.durationLabel ? (
            <View style={styles.metaRow}>
              <Ionicons name="time-outline" size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{contenido.durationLabel}</Text>
            </View>
          ) : null}
          {tieneContenido(contenido) ? (
            <Button
              title={vista ? 'Quitar de vistas' : haySiguiente ? 'Vista · ir a la siguiente' : 'Marcar como vista'}
              variant={vista ? 'secondary' : 'primary'}
              onPress={onMarcar}
              style={{ marginTop: spacing.md }}
            />
          ) : null}

          {/*
            MATERIAL COMPLEMENTARIO, DEBAJO DE LA CLASE: las notas de Luis y, en
            una clase de vídeo, su PDF. Es material de ESA clase, y fuera de
            ella se perdía.

            El PDF es una MUESTRA —debajo sigue habiendo página— y para leerlo
            está el botón: se abre a pantalla completa, igual que un e-book que
            sea la clase entera. El botón va ENCIMA de la muestra: debajo, el
            dedo que cruza un documento que se desplaza se queda dentro de él.
          */}
          {notas || pdfComplementario || archivo ? (
            <View style={styles.material}>
              <View style={styles.materialCab}>
                <Ionicons name="attach-outline" size={16} color={colors.primary} />
                <Text style={styles.materialTitulo}>Material complementario</Text>
              </View>
              {notas ? (
                <View style={styles.notas}>
                  <Text style={styles.notasRotulo}>Notas</Text>
                  <Text style={styles.lessonDesc}>{notas}</Text>
                </View>
              ) : null}
              {/* El PDF subido como archivo: se descarga tal cual. */}
              {archivo ? (
                <View style={styles.archivo}>
                  <Ionicons name="document-attach-outline" size={22} color={colors.primary} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.archivoNombre} numberOfLines={2}>
                      {archivo.nombre}
                    </Text>
                    <Text style={styles.lessonMeta}>{frase`PDF · ${tamanoLegible(archivo.bytes)}`}</Text>
                  </View>
                  <Button
                    title={descargando ? 'Descargando…' : 'Descargar PDF'}
                    variant="secondary"
                    onPress={descargar}
                    disabled={descargando}
                  />
                </View>
              ) : null}
              {pdfComplementario ? (
                <View style={styles.pdfBlock}>
                  <View style={styles.pdfHead}>
                    <Ionicons name="document-text-outline" size={15} color={colors.primary} />
                    <Text style={styles.pdfTitle}>PDF de la clase</Text>
                  </View>
                  <BotonLeerEntero onPress={() => setLeyendo(true)} />
                  <EmbeddedDoc url={pdfComplementario} />
                  <LectorAPantallaCompleta
                    visible={leyendo}
                    url={pdfComplementario}
                    titulo={contenido.title}
                    onCerrar={() => setLeyendo(false)}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          </View>
        </ScrollView>
        )}

        {/* Se ha detectado una captura: se tapa la clase. Hay que destaparla a
            mano, y al hacerlo se lee de quién es la copia que se acaba de
            llevar. Es lo único que se puede hacer donde el sistema no bloquea,
            y es más de lo que parece: lo que frena de verdad no es la
            cerradura, es saber que hay nombre puesto. */}
        {pillado ? (
          <View style={styles.tapa}>
            <Ionicons name="eye-off-outline" size={30} color={colors.text} />
            <Text style={styles.tapaTitulo}>Captura detectada</Text>
            <Text style={styles.tapaTexto}>{avisoDeCaptura(profile?.name)}</Text>
            <Button title="Seguir viendo la clase" onPress={() => setPillado(false)} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/**
 * Una fila de la lista del curso: lección o mini clase.
 *
 * Es la misma fila para las dos a propósito. Para el alumno son lo mismo —un
 * vídeo que se abre— y la única diferencia que necesita ver es la sangría, que
 * le dice de quién cuelga. Dos filas distintas para lo mismo darían dos sitios
 * donde arreglar el mismo detalle.
 */
function FilaDeContenido({
  contenido,
  thumbURL,
  numero,
  bloqueada,
  soloVip,
  diasQueFaltan,
  activa,
  vista,
  abrible,
  sangrada,
  sub,
  onAbrir,
  onMarcar,
}: {
  contenido: ContenidoDeCurso;
  /** Solo en lecciones: la portada que subió el entrenador. */
  thumbURL?: string;
  numero: string;
  bloqueada: boolean;
  /** Cerrada por ser VIP (y no por tiempo): lo dice en vez de los días. */
  soloVip?: boolean;
  diasQueFaltan: number;
  activa: boolean;
  vista: boolean;
  abrible: boolean;
  sangrada?: boolean;
  sub?: string;
  onAbrir: () => void;
  onMarcar: () => void;
}) {
  const esPdf = esEbook(contenido);
  return (
    <Pressable onPress={onAbrir}>
      <Card
        style={[
          styles.lessonRow,
          sangrada && styles.lessonRowMini,
          activa && styles.lessonRowActive,
          bloqueada && styles.lessonRowLocked,
        ]}
      >
        <MiniaturaCurso
          contenido={contenido}
          thumbURL={thumbURL}
          tamano={sangrada ? 'mini' : 'fila'}
          bloqueada={bloqueada}
          vista={vista}
        />
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.lessonName,
              sangrada && styles.lessonNameMini,
              activa && { color: colors.primary },
              bloqueada && { color: colors.textFaint },
            ]}
            numberOfLines={2}
          >
            {numero}. {contenido.title || 'Sin título'}
          </Text>
          {soloVip ? (
            <View style={styles.vipFila}>
              <Ionicons name="lock-closed" size={11} color={colors.primary} />
              <Text style={styles.vipTexto}>Solo VIP</Text>
            </View>
          ) : bloqueada ? (
            <Text style={styles.lessonMeta}>
              Se desbloquea en {diasQueFaltan} día{diasQueFaltan === 1 ? '' : 's'}
            </Text>
          ) : !abrible ? (
            <Text style={styles.lessonMeta}>{sub ?? 'Pronto'}</Text>
          ) : sub ? (
            <Text style={styles.lessonMeta}>{sub}</Text>
          ) : esPdf ? (
            <Text style={styles.lessonMeta}>E-book</Text>
          ) : null}
          {/* Lleva material complementario: se dice ya en la lista. */}
          {!bloqueada && !esPdf && (contenido.pdfUrl || contenido.pdfArchivo || contenido.description) ? (
            <View style={styles.vipFila}>
              <Ionicons name="attach-outline" size={12} color={colors.textMuted} />
              <Text style={styles.lessonMeta}>
                {(contenido.pdfUrl || contenido.pdfArchivo) && contenido.description
                  ? t('Con notas y PDF')
                  : contenido.pdfUrl || contenido.pdfArchivo
                    ? t('Con PDF')
                    : t('Con notas')}
              </Text>
            </View>
          ) : null}
        </View>
        {/* El check cierra la fila, no la abre: delante del vídeo competiría
            con el gesto de ver, que es a lo que se viene. */}
        {abrible && !bloqueada ? (
          <PressableScale
            haptic
            hitSlop={10}
            onPress={onMarcar}
            style={[styles.check, vista && styles.checkOn]}
          >
            <Ionicons
              name="checkmark"
              size={16}
              color={vista ? colors.onPrimary : colors.textFaint}
            />
          </PressableScale>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  vipFila: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  vipTexto: { ...typography.small, color: colors.primary, fontFamily: fonts.semiBold, fontSize: 12 },
  repFondo: { flex: 1, backgroundColor: colors.background },
  tapa: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  tapaTitulo: { ...typography.h2, color: colors.text, textAlign: 'center' },
  tapaTexto: {
    ...typography.small,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  repCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    // Sitio para la barra de estado: el reproductor ocupa la pantalla entera.
    paddingTop: Platform.OS === 'web' ? spacing.md : spacing.xl + spacing.sm,
    paddingBottom: spacing.sm,
  },
  repCerrar: { padding: 2 },
  repCabeceraTexto: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold, flex: 1 },
  avisoProteccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
  },
  avisoProteccionTexto: { ...typography.small, color: colors.textFaint, flex: 1, fontSize: 11 },
  // El contenido se centra y ya no lo estrangula un ancho de 860: el vídeo
  // manda y el texto de debajo se queda en su columna legible.
  repContenido: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
    width: '100%',
    alignItems: 'center',
  },
  portada: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#000' },
  portadaImagen: { borderRadius: radius.md, borderWidth: 0 },
  portadaVelo: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  portadaPlay: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  portadaTexto: {
    ...typography.small,
    color: '#fff',
    fontFamily: fonts.semiBold,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
  },
  repTexto: { width: '100%', maxWidth: 860 },
  lessonTitle: { ...typography.h2, color: colors.text, marginTop: spacing.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs },
  metaText: { ...typography.small, color: colors.textMuted },
  lessonDesc: { ...typography.body, color: colors.textMuted, marginTop: spacing.sm },
  docPlaceholder: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  docPlaceholderLleno: { flex: 1, aspectRatio: undefined, borderRadius: 0, borderWidth: 0 },
  pdfBlock: { marginTop: spacing.md },
  material: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  materialCab: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  archivo: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surfaceAlt,
  },
  archivoNombre: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold },
  materialTitulo: { ...typography.h3, color: colors.text },
  notas: { marginTop: spacing.sm },
  notasRotulo: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontSize: 11,
  },
  pdfHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  pdfTitle: { ...typography.small, color: colors.text, fontFamily: fonts.semiBold },
  ebookPie: {
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    // Sitio para el gesto de volver de iOS, que vive en el borde de abajo.
    paddingBottom: Platform.OS === 'web' ? spacing.md : spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  ebookPieTexto: { ...typography.small, color: colors.textMuted, lineHeight: 19 },
  privateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  privateText: { ...typography.small, color: colors.primary, fontFamily: fonts.medium },
  courseHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  courseTitle: { ...typography.h3, color: colors.text },
  courseMeta: { ...typography.small, color: colors.textMuted },
  check: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  section: { marginBottom: spacing.sm },
  courseCover: {
    width: '100%',
    maxWidth: 520,
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    alignSelf: 'flex-start',
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  sectionHeadOpen: { borderColor: colors.primary },
  sectionThumb: { width: 96, height: 54, borderRadius: radius.sm },
  sectionThumbEmpty: {
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionName: { ...typography.body, color: colors.text, fontFamily: fonts.semiBold },
  sectionMeta: { ...typography.small, color: colors.textMuted },
  sectionMetaFila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: 2, marginTop: 2 },
  sectionDuracion: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  sectionDuracionTexto: { ...typography.small, color: colors.textMuted, fontFamily: fonts.semiBold },
  lessonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  // Sangrada y algo más apagada: se ve que cuelga de la lección de arriba sin
  // necesidad de una línea ni de un título de grupo.
  lessonRowMini: { marginLeft: spacing.lg, backgroundColor: colors.surfaceAlt },
  lessonRowActive: { borderColor: colors.primary },
  lessonRowLocked: { opacity: 0.6 },
  lessonName: { ...typography.body, color: colors.text, fontFamily: fonts.medium },
  lessonNameMini: { ...typography.small, color: colors.textMuted },
  lessonMeta: { ...typography.small, color: colors.textFaint, marginTop: 2 },
});
