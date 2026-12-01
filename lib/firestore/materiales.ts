import { Platform } from 'react-native';
import { collection, deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { ArchivoDeClase } from '../types';
import { frase, t } from '../idioma';

export type { ArchivoDeClase };

/**
 * LOS PDF QUE SE SUBEN COMO ARCHIVO (material complementario de una clase).
 *
 * Luis puede poner el PDF de una clase de dos formas:
 *  - por ENLACE (Drive, Dropbox…): el alumno lo lee dentro de la app, sin
 *    poder descargarlo. Es la forma protegida.
 *  - como ARCHIVO, subido desde la app: el alumno lo DESCARGA. Desprotegido a
 *    propósito, para lo que se quiere que se lleven (una plantilla, una guía).
 *
 * La app no tiene almacenamiento de archivos (Firebase Storage pide el plan de
 * pago), así que el archivo se guarda en Firestore, en TROZOS: un documento con
 * sus datos (`materiales/{id}`) y sus partes (`materiales/{id}/partes/{n}`),
 * cada una por debajo del mega que admite un documento. Cada parte lleva el
 * `trainerId` para que las reglas decidan sin otra lectura.
 *
 * Las partes se escriben primero y el documento principal al final: si la
 * subida se corta, no queda un archivo "a medias" que parezca entero.
 */

/** Hasta dónde se deja subir: lo que pesa se lee de Firestore cada vez que alguien lo descarga. */
export const MAX_BYTES_PDF = 10 * 1024 * 1024;

/** Caracteres de base64 por parte (≈ 525 KB de PDF): holgado bajo el mega de Firestore. */
const POR_PARTE = 700_000;

/** "2,3 MB", "640 KB". */
export function tamanoLegible(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '').replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Si un archivo se puede subir, o por qué no. */
export function motivoParaNoSubir(archivo: { size: number; type?: string; name?: string }): string | null {
  const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name ?? '');
  if (!esPdf) return t('Tiene que ser un PDF.');
  if (archivo.size > MAX_BYTES_PDF) {
    return frase`Pesa ${tamanoLegible(archivo.size)} y el máximo es ${tamanoLegible(MAX_BYTES_PDF)}. Para uno más grande, ponlo por enlace.`;
  }
  return null;
}

/** Abre el selector de archivos para elegir un PDF (solo en la web). */
export function elegirPdf(): Promise<File | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

function aBase64(archivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result).replace(/^data:[^,]*,/, ''));
    lector.onerror = () => reject(lector.error ?? new Error('No se pudo leer el archivo'));
    lector.readAsDataURL(archivo);
  });
}

/** Sube el PDF en partes y devuelve lo que se guarda en la clase. */
export async function subirPdf(
  archivo: File,
  trainerId: string,
  onProgreso?: (hechas: number, total: number) => void
): Promise<ArchivoDeClase> {
  const datos = await aBase64(archivo);
  const id = doc(collection(db, 'materiales')).id;
  const total = Math.max(1, Math.ceil(datos.length / POR_PARTE));
  for (let n = 0; n < total; n++) {
    await setDoc(doc(db, 'materiales', id, 'partes', String(n)), {
      trainerId,
      n,
      datos: datos.slice(n * POR_PARTE, (n + 1) * POR_PARTE),
    });
    onProgreso?.(n + 1, total);
  }
  const nombre = archivo.name || 'documento.pdf';
  await setDoc(doc(db, 'materiales', id), {
    trainerId,
    nombre,
    bytes: archivo.size,
    partes: total,
    tipo: 'application/pdf',
    createdAt: Date.now(),
  });
  return { id, nombre, bytes: archivo.size };
}

/** Junta las partes y devuelve el PDF. */
export async function descargarPdf(id: string): Promise<Blob> {
  const meta = await getDoc(doc(db, 'materiales', id));
  if (!meta.exists()) throw new Error(t('Este PDF ya no está disponible.'));
  const total = Number(meta.data().partes) || 0;
  const partes = await Promise.all(
    Array.from({ length: total }, (_, n) => getDoc(doc(db, 'materiales', id, 'partes', String(n))))
  );
  const base64 = partes.map((p) => String(p.data()?.datos ?? '')).join('');
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: 'application/pdf' });
}

/** Lo guarda en el dispositivo con su nombre (en la web, como una descarga). */
export async function guardarPdf(id: string, nombre: string): Promise<void> {
  const blob = await descargarPdf(id);
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    throw new Error(t('La descarga solo está disponible en la web.'));
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = /\.pdf$/i.test(nombre) ? nombre : `${nombre}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Borra el PDF entero (las partes y sus datos). Sin errores si ya no estaba. */
export async function borrarPdf(id: string): Promise<void> {
  const meta = await getDoc(doc(db, 'materiales', id)).catch(() => null);
  const total = meta?.exists() ? Number(meta.data().partes) || 0 : 0;
  await deleteDoc(doc(db, 'materiales', id)).catch(() => {});
  await Promise.all(
    Array.from({ length: total }, (_, n) => deleteDoc(doc(db, 'materiales', id, 'partes', String(n))).catch(() => {}))
  );
}

/** Los archivos que usa un curso (para borrar los que se quitan al guardar). */
export function archivosDelCurso(sections: { lessons: { pdfArchivo?: ArchivoDeClase; minis?: { pdfArchivo?: ArchivoDeClase }[] }[] }[]): string[] {
  const ids: string[] = [];
  for (const s of sections) {
    for (const l of s.lessons) {
      if (l.pdfArchivo) ids.push(l.pdfArchivo.id);
      for (const m of l.minis ?? []) if (m.pdfArchivo) ids.push(m.pdfArchivo.id);
    }
  }
  return ids;
}
