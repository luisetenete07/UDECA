import React, { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Texto';
import { Ionicons } from '@expo/vector-icons';
import { BotonRedondo } from '../../../components/BotonRedondo';
import { Card } from '../../../components/Card';
import { EmptyState } from '../../../components/EmptyState';
import { LoadingScreen } from '../../../components/LoadingScreen';
import { ScreenContainer } from '../../../components/ScreenContainer';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { DragList } from '../../../components/DragList';
import { moveItem } from '../../../lib/useDragReorder';
import { ListSkeleton } from '../../../components/Skeleton';
import { useAuth } from '../../../lib/auth-context';
import { getCoursesForTrainer, updateCourse } from '../../../lib/firestore/courses';
import { leccionesContables } from '../../../lib/courseProgress';
import { colors, radius, spacing, typography } from '../../../lib/theme';
import type { Course } from '../../../lib/types';

export default function TrainerCoursesScreen() {
  const { profile } = useAuth();
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!profile) return;
    const data = await getCoursesForTrainer(profile.uid);
    data.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);
    setCourses(data);
    setLoading(false);
    setRefreshing(false);
  }, [profile]);

  // Reordena el curso (intercambio con el vecino) y persiste el orden.
  // Reordenar arrastrando (mantener pulsado y mover). Se guarda el nuevo
  // `order` de los cursos que hayan cambiado de sitio.
  const reordenar = (from: number, to: number) => {
    const next = moveItem(courses, from, to);
    setCourses(next);
    next.forEach((c, i) => {
      if ((c.order ?? -1) !== i) updateCourse(c.id, { order: i }).catch(() => {});
    });
  };


  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Esqueleto en sitio, con la cabecera ya pintada: cambiar a esta pestaña no
  // "apaga" la pantalla mientras llegan los datos.
  if (loading) {
    return (
      <ScreenContainer maxWidth={860}>
        <ScreenHeader title="Cursos" subtitle="Cargando..." />
        <ListSkeleton rows={4} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      maxWidth={860}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <ScreenHeader
        title="Cursos"
        actions={
          <BotonRedondo relleno etiqueta="Nuevo curso" onPress={() => router.push('/(trainer)/courses/new')} />
        }
      />

      {courses.length === 0 ? (
        <EmptyState
          icon="school-outline"
          title="Aún no tienes cursos"
          subtitle="Crea tu primer curso, organízalo en secciones y sube tus lecciones en vídeo."
        />
      ) : (
        <DragList
          items={courses}
          keyOf={(c) => c.id}
          onReorder={reordenar}
          handleOnly
          renderItem={(course, index, arrastrando, asa) => (
            <Pressable onPress={() => router.push(`/(trainer)/courses/${course.id}`)}>
              <Card style={[styles.card, arrastrando && styles.cardDragging]}>
                {course.coverURL ? (
                  <Image source={{ uri: course.coverURL }} style={styles.cover} resizeMode="cover" />
                ) : (
                  <View style={styles.cardIcon}>
                    <Ionicons name="play-circle" size={26} color={colors.primary} />
                  </View>
                )}
                {/* El distintivo iba a la derecha del título y le robaba el
                    ancho: "Planche desde cero" se partía en dos líneas y el
                    recuento en otras dos. Abajo, junto al recuento, cabe todo
                    en una tarjeta de dos líneas. */}
                <View style={{ flex: 1 }}>
                  {/* Dos líneas. Al lado de la portada quedan 122 píxeles, y
                      "Planche desde cero" pide 160: en una sola línea no había
                      forma de que cupiera sin cortar el nombre del curso. */}
                  <Text style={styles.courseTitle} numberOfLines={2}>
                    {course.title}
                  </Text>
                  <View style={styles.metaFila}>
                    <View style={[styles.punto, course.published && styles.puntoOn]} />
                    <Text style={styles.courseMeta}>{course.published ? 'Publicado' : 'Borrador'}</Text>
                  </View>
                  <View>
                    {/* Solo las lecciones: las secciones se ven al abrir el
                        curso. Es además lo mismo que ve el alumno. */}
                    <Text style={styles.courseMeta} numberOfLines={1}>
                      {leccionesContables(course).length}{' '}
                      {leccionesContables(course).length === 1 ? 'lección' : 'lecciones'}
                    </Text>
                  </View>
                </View>
                {/* Asa para reordenar: mantener pulsado aquí y mover. Va
                    aparte porque tocar la tarjeta abre el curso. */}
                <View {...asa} style={styles.dragHandle}>
                  <Ionicons name="reorder-three" size={26} color={colors.textMuted} />
                </View>
              </Card>
            </Pressable>
          )}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cardDragging: { borderColor: colors.hairline },
  dragHandle: { padding: spacing.xs },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.lg },
  cardIcon: {
    width: 112,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: { width: 112, height: 64, borderRadius: radius.sm },
  courseTitle: { ...typography.h3, color: colors.text },
  courseMeta: { ...typography.body, color: colors.textMuted, flexShrink: 1 },
  metaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    columnGap: spacing.sm,
  },
  // Publicado, punto lleno; borrador, hueco.
  punto: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.textMuted },
  puntoOn: { backgroundColor: colors.success, borderColor: colors.success },
});
