#!/usr/bin/env node
/**
 * Prueba de las reglas de Firestore contra el emulador.
 *
 * Existe por un fallo concreto: al pasar los cobros a fechas exactas, la app
 * empezó a escribir `billingAnchorDay` en el alumno, pero ese campo no estaba
 * en la lista de los que el entrenador puede tocar. Resultado: TODA
 * confirmación de cobro fallaba con "permisos insuficientes", y no se detectó
 * porque el emulador de desarrollo no cargaba las reglas.
 *
 * Comprueba las dos caras: que la app puede hacer lo que necesita, y que NO
 * puede hacer lo que no debe. Un permiso de más es tan fallo como uno de menos.
 *
 * Uso (con el emulador levantado y las reglas cargadas):
 *   node scripts/seed-emulator.mjs && node scripts/check-rules.mjs
 */
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  addDoc,
  deleteDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  deleteField,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';

const HOST = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST || '127.0.0.1';
const app = initializeApp({ apiKey: 'demo', projectId: 'calico-demo', appId: '1:1:web:1' });
const auth = getAuth(app);
const db = getFirestore(app);
connectAuthEmulator(auth, `http://${HOST}:9099`, { disableWarnings: true });
connectFirestoreEmulator(db, HOST, 8080);

const PW = 'Demo1234';
let fallos = 0;

/** Ejecuta una escritura y comprueba si el resultado es el esperado. */
async function comprobar(descripcion, esperado, accion) {
  let permitido;
  try {
    await accion();
    permitido = true;
  } catch (e) {
    if (e.code !== 'permission-denied') throw e;
    permitido = false;
  }
  const bien = permitido === esperado;
  if (!bien) fallos++;
  const signo = bien ? '✔' : '✖';
  const real = permitido ? 'permitido' : 'rechazado';
  const quiero = esperado ? 'permitido' : 'rechazado';
  console.log(`  ${signo} ${descripcion}: ${real}${bien ? '' : ` (se esperaba ${quiero})`}`);
}

const coach = await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
const alumnos = await getDocs(
  query(collection(db, 'users'), where('trainerId', '==', coach.user.uid))
);
if (alumnos.empty) {
  console.error('✖ No hay alumnos sembrados. Ejecuta antes scripts/seed-emulator.mjs');
  process.exit(1);
}
const alumno = alumnos.docs[0];
console.log(`\n(alumno de prueba: ${alumno.data().name} / ${alumno.data().email})`);

/**
 * Un valor de ancla DISTINTO del que ya tiene el alumno.
 *
 * `affectedKeys()` compara el documento antes y después: escribir el mismo
 * valor que ya había no cuenta como cambio, así que la comprobación pasaría
 * aunque el campo estuviese prohibido. Con un valor nuevo, el campo entra
 * de verdad en el diff y la regla se pone a prueba.
 */
const anclaNueva = ((alumno.data().billingAnchorDay ?? 1) % 28) + 1;

console.log('\nEl entrenador sobre un alumno suyo');
await comprobar('confirmar un cobro (con billingAnchorDay)', true, () =>
  setDoc(
    doc(db, 'users', alumno.id),
    {
      paymentStatus: 'paid',
      nextPaymentDate: Date.now() + 30 * 86400000,
      billingAnchorDay: anclaNueva,
      paymentReportedAt: deleteField(),
    },
    { merge: true }
  )
);
await comprobar('cambiar la cuota mensual', true, () =>
  setDoc(
    doc(db, 'users', alumno.id),
    { monthlyFeeEur: (alumno.data().monthlyFeeEur ?? 0) + 1 },
    { merge: true }
  )
);
// El enlace con el que paga ESE alumno. Va por alumno porque cada plan tiene
// su precio; lo pone el entrenador junto a la cuota.
await comprobar('ponerle su enlace de pago', true, () =>
  setDoc(
    doc(db, 'users', alumno.id),
    { paymentLink: `https://buy.stripe.com/${Date.now()}` },
    { merge: true }
  )
);
await comprobar('y quitárselo', true, () =>
  setDoc(doc(db, 'users', alumno.id), { paymentLink: deleteField() }, { merge: true })
);
await comprobar('cambiarle el nombre', false, () =>
  setDoc(doc(db, 'users', alumno.id), { name: 'No debería' }, { merge: true })
);
await comprobar('regalarle suscripción', false, () =>
  setDoc(doc(db, 'users', alumno.id), { subscriptionUntil: Date.now() + 1e10 }, { merge: true })
);

console.log('\nEl entrenador sobre sí mismo');
await comprobar('regalarse suscripción', false, () =>
  setDoc(
    doc(db, 'users', coach.user.uid),
    { subscriptionUntil: Date.now() + 1e10 },
    { merge: true }
  )
);
await comprobar('falsear su recuento de alumnos', false, () =>
  setDoc(doc(db, 'users', coach.user.uid), { clientCount: 0 }, { merge: true })
);
// El alta de 1 € da 5 plazas UNA vez; si el coach pudiera escribir este campo,
// se regalaría plazas y el control de multicuentas no valdría nada.
await comprobar('regalarse plazas de alumno', false, () =>
  setDoc(doc(db, 'users', coach.user.uid), { clientSlots: 999 }, { merge: true })
);
await comprobar('falsear la huella de su tarjeta', false, () =>
  setDoc(doc(db, 'users', coach.user.uid), { payerFingerprint: 'otra' }, { merge: true })
);
// Todo el muro de alta se sostiene sobre este campo: si la propia cuenta
// pudiera escribirlo, el euro sería voluntario y la tarjeta no se conocería.
await comprobar('darse el alta a sí mismo', false, () =>
  setDoc(doc(db, 'users', coach.user.uid), { entryPaidAt: Date.now() }, { merge: true })
);
// La tarjeta de fundador vale porque el número lo reparte el servidor: si se
// pudiera escribir, cualquiera sería el número 1.
await comprobar('nombrarse fundador', false, () =>
  setDoc(doc(db, 'users', coach.user.uid), { founderNumber: 1 }, { merge: true })
);
await comprobar('cambiar su propio nombre', true, () =>
  setDoc(doc(db, 'users', coach.user.uid), { name: 'Luis Tena' }, { merge: true })
);

// El "otro alumno" tiene que ser DISTINTO del de prueba: si coincide, estaría
// escribiendo en su propio documento y la comprobación no probaría nada.
const otroEmail =
  alumno.data().email === 'alumno2@demo.test' ? 'alumno@demo.test' : 'alumno2@demo.test';
const otro = await signInWithEmailAndPassword(auth, otroEmail, PW);
console.log(`\nUn alumno (${otroEmail}) sobre OTRO alumno`);
await comprobar('marcarle como pagado', false, () =>
  setDoc(doc(db, 'users', alumno.id), { paymentStatus: 'paid' }, { merge: true })
);
await comprobar('quitarle el entrenador', false, () =>
  setDoc(doc(db, 'users', alumno.id), { trainerId: otro.user.uid }, { merge: true })
);

// El enlace del grupo privado puede vivir en `config/comunidad`. Si se pudiera
// leer desde la app, el formulario de la comunidad dejaría de ser una puerta.
await comprobar('leer los ajustes del servidor (config)', false, () =>
  getDoc(doc(db, 'config', 'comunidad'))
);

/*
 * LA VERSIÓN MÍNIMA ES LA EXCEPCIÓN, Y TIENE QUE SERLO
 *
 * `config/version` dice qué versión de la app ha dejado de valer, y la app
 * necesita leerla para saber si le toca el muro de "actualiza para seguir". Si
 * no pudiera, el muro no aparecería NUNCA: es tanto como no tenerlo.
 *
 * Escribirla sigue prohibido, y esta es de las prohibiciones que más importan
 * de todo el fichero: quien pudiera escribir ahí una versión altísima dejaría
 * fuera de la app a todos los usuarios a la vez, de golpe.
 */
await comprobar('leer la versión mínima', true, () => getDoc(doc(db, 'config', 'version')));
await comprobar('dejar a todos fuera subiendo la versión mínima', false, () =>
  setDoc(doc(db, 'config', 'version'), { minima: '99.0.0' })
);

/*
 * LA RUTINA DIARIA: la pone el entrenador, la hace el alumno.
 *
 * Las dos mitades importan. Si el alumno pudiera escribir la rutina, se
 * quitaría lo que no le apetece y su entrenador seguiría creyendo que lo hace.
 * Y si el entrenador pudiera marcar lo hecho, el registro dejaría de ser lo que
 * el alumno ha hecho para ser lo que su entrenador cree.
 */
console.log('\nRutina diaria');
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador le pone la rutina diaria a su alumno', true, () =>
  setDoc(doc(db, 'rutinasDiarias', alumno.id), {
    trainerId: coach.user.uid,
    clientId: alumno.id,
    activa: true,
    nombre: 'Diaria',
    ejercicios: [{ id: 'e1', nombre: 'Pino', objetivo: '3 series de 30 s' }],
    updatedAt: Date.now(),
  })
);
// Un entrenador no puede escribirle la rutina a quien no es suyo.
await comprobar('pero no a un alumno que no es suyo', false, () =>
  setDoc(doc(db, 'rutinasDiarias', 'de-otro-cualquiera'), {
    trainerId: coach.user.uid,
    clientId: 'de-otro-cualquiera',
    activa: true,
    nombre: 'Diaria',
    ejercicios: [],
    updatedAt: Date.now(),
  })
);

await signInWithEmailAndPassword(auth, alumno.data().email, PW);
await comprobar('el alumno la LEE', true, () => getDoc(doc(db, 'rutinasDiarias', alumno.id)));
// Quitarse el ejercicio que no apetece dejaría al entrenador creyendo que se
// hace: la rutina la escribe quien la manda.
await comprobar('pero no se la reescribe', false, () =>
  setDoc(doc(db, 'rutinasDiarias', alumno.id), {
    trainerId: coach.user.uid,
    clientId: alumno.id,
    activa: false,
    nombre: 'Ya no',
    ejercicios: [],
    updatedAt: Date.now(),
  })
);
const claveDia = `${alumno.id}_2026-01-01`;
await comprobar('y marca lo que ha hecho hoy', true, () =>
  setDoc(doc(db, 'rutinasDiariasDias', claveDia), {
    clientId: alumno.id,
    trainerId: coach.user.uid,
    date: Date.now(),
    hechos: ['e1'],
    updatedAt: Date.now(),
  })
);

await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador ve lo que lleva hecho', true, () =>
  getDoc(doc(db, 'rutinasDiariasDias', claveDia))
);
// El historial de su grease the groove (components/SeriesDelGtg.tsx): lista
// los días de SU alumno, filtrando por su propio trainerId.
await comprobar('y su historial de días', true, () =>
  getDocs(
    query(
      collection(db, 'rutinasDiariasDias'),
      where('clientId', '==', alumno.id),
      where('trainerId', '==', coach.user.uid),
      where('date', '>=', 0)
    )
  )
);
await comprobar('pero no los de cualquiera', false, () =>
  getDocs(query(collection(db, 'rutinasDiariasDias'), where('clientId', '==', alumno.id)))
);
// Dar por hecho el ejercicio de otro no es una función: es falsear su registro.
await comprobar('pero no puede darlo por hecho él', false, () =>
  setDoc(doc(db, 'rutinasDiariasDias', claveDia), {
    clientId: alumno.id,
    trainerId: coach.user.uid,
    date: Date.now(),
    hechos: ['e1', 'e2'],
    updatedAt: Date.now(),
  })
);

// Un alta pagada en la web queda apuntada a un correo. Si se pudiera leer o
// escribir desde la app, cualquiera se regalaría el euro o se llevaría la
// lista de correos de quien ha pagado.
await comprobar('leer las altas pagadas en la web', false, () =>
  getDoc(doc(db, 'entryPayments', 'loquesea'))
);
await comprobar('inventarse un alta pagada', false, () =>
  setDoc(doc(db, 'entryPayments', 'loquesea'), { email: 'yo@ejemplo.com', paidAt: Date.now() })
);

// Borrarse la cuenta exige poder llevarse el nombre de la clasificación.
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('borrar su propia ficha de la clasificación', true, () =>
  setDoc(doc(db, 'socialStats', otro.user.uid), {
    uid: otro.user.uid,
    trainerId: coach.user.uid,
    name: 'Prueba',
    updatedAt: Date.now(),
  }).then(() => deleteDoc(doc(db, 'socialStats', otro.user.uid)))
);

/*
 * EN QUÉ CLASIFICACIÓN PUEDE APARECER CADA UNO
 *
 * El grupo lo dice el perfil, que solo escribe el entrenador al aceptar a
 * alguien. Antes lo decía quien escribía la ficha, y eso valía para dos cosas
 * malas: colarse en el ranking de cualquier entrenador con el nombre que se
 * quisiera, y —la que se notaba— volver solo al grupo del que te acababan de
 * expulsar, porque la app del alumno seguía escribiendo con el perfil viejo.
 */
await comprobar('meterse en la clasificación de otro entrenador', false, () =>
  setDoc(doc(db, 'socialStats', otro.user.uid), {
    uid: otro.user.uid,
    // Un entrenador que no es el suyo: el propio alumno.
    trainerId: alumno.id,
    name: 'Colado',
    updatedAt: Date.now(),
  })
);
await comprobar('publicar en la clasificación de SU entrenador', true, () =>
  setDoc(doc(db, 'socialStats', otro.user.uid), {
    uid: otro.user.uid,
    trainerId: otro.user.uid === coach.user.uid ? otro.user.uid : coach.user.uid,
    name: 'Prueba',
    updatedAt: Date.now(),
  })
);
// Y el entrenador puede sacarlo, que es lo que pasa al expulsarlo.
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador saca a un alumno de la clasificación', true, () =>
  deleteDoc(doc(db, 'socialStats', otro.user.uid))
);

/*
 * Y SE DEVUELVE LO BORRADO.
 *
 * Esta comprobación borra de verdad una ficha que viene de la semilla. Sin
 * reponerla, la siguiente prueba que mire la clasificación se encuentra un
 * miembro menos y falla por algo que no tiene nada que ver con lo que estaba
 * probando — que es la peor manera de perder una tarde.
 */
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('y la ficha se repone para la siguiente prueba', true, () =>
  setDoc(doc(db, 'socialStats', otro.user.uid), {
    uid: otro.user.uid,
    trainerId: coach.user.uid,
    name: otro.user.displayName || (otroEmail === 'alumno2@demo.test' ? 'Ana Gil' : 'Marcos Ruiz'),
    currentStreak: 0,
    sessionsThisWeek: 0,
    totalWorkouts: 0,
    updatedAt: Date.now(),
  })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);

console.log('\nEsfuerzo (RIR) y programación de la semana');
// El RIR se lo activa el ENTRENADOR a su alumno: si se lo pudiera activar (o
// quitar) el propio alumno, el dato dejaría de significar lo que el entrenador
// cree que significa.
//
// Primero se lo pone el entrenador, aquí y no en la semilla: borrar un campo
// que NO existe es un no-op, y las reglas lo dejan pasar porque no cambia
// nada. Sin esta línea, la comprobación de más abajo aprobaba sin probar
// nada — y solo cuando al sorteo le tocaba el alumno que ya lo llevaba puesto.
await comprobar('el entrenador se lo activa (preparación)', true, () =>
  setDoc(doc(db, 'users', otro.user.uid), { trackRir: true }, { merge: true })
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
// Se prueba QUITÁRSELO, que es el caso que hace daño: si el alumno pudiera
// apagarlo, el entrenador seguiría creyendo que ese dato existe. (Ponerlo al
// valor que ya tiene no cambia nada, así que no probaría nada.)
await comprobar('el alumno NO se apaga el RIR que le puso su entrenador', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { trackRir: false }, { merge: true })
);
await comprobar('ni se lo borra del perfil', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { trackRir: deleteField() }, { merge: true })
);
// Quién es y con quién entrena no lo decide el alumno. Cambiarse el rol a
// entrenador sería entrar gratis como cuenta de pago; ponerse de entrenador a
// sí mismo era lo que hacía el atleta que se entrenaba solo, que ya no existe.
await comprobar('el alumno NO se cambia el rol a entrenador', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { role: 'trainer' }, { merge: true })
);
await comprobar('ni se hace su propio entrenador', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { trainerId: otro.user.uid }, { merge: true })
);
// Su periodo de coaching lo pone su entrenador. Si el alumno pudiera tocarlo,
// se lo alargaría él solo y la pausa al acabar no pararía a nadie.
await comprobar('el alumno NO se alarga su periodo de coaching', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { nextPaymentDate: Date.now() + 365 * 86400000 }, { merge: true })
);
await comprobar('ni se pone "al día"', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { paymentStatus: 'free' }, { merge: true })
);
await comprobar('ni se sale del grupo por su cuenta', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { trainerId: deleteField() }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador SÍ se lo activa a su alumno', true, () =>
  setDoc(doc(db, 'users', alumno.id), { trackRir: true }, { merge: true })
);
await comprobar('pero no puede colar otra cosa de paso', false, () =>
  setDoc(
    doc(db, 'users', alumno.id),
    { trackRir: true, subscriptionUntil: Date.now() + 999999999 },
    { merge: true }
  )
);

// Ser VIP es el plan que ese alumno tiene contratado, no una casilla suya. Si
// pudiera marcárselo él, se llevaría gratis las clases del plan de arriba.
console.log('\nAlumno VIP (clases reservadas)');
await comprobar('el entrenador marca VIP a su alumno', true, () =>
  setDoc(doc(db, 'users', alumno.id), { vip: true }, { merge: true })
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('el alumno NO se marca VIP a sí mismo', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { vip: true }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador se lo quita', true, () =>
  setDoc(doc(db, 'users', alumno.id), { vip: false }, { merge: true })
);
await comprobar('y no puede colar la suscripción de paso', false, () =>
  setDoc(
    doc(db, 'users', alumno.id),
    { vip: true, subscriptionUntil: Date.now() + 999999999 },
    { merge: true }
  )
);
// No se deja puesto: el resto de comprobaciones no tienen por qué encontrarse
// un alumno VIP de la vez anterior.
await comprobar('limpieza', true, () =>
  setDoc(doc(db, 'users', alumno.id), { vip: false }, { merge: true })
);

// El enlace de pago lo pone el ENTRENADOR. Si el alumno pudiera cambiárselo,
// se pegaría un enlace de 5 € y estaría cambiándose la cuota.
await comprobar('el entrenador le pone un enlace (preparación)', true, () =>
  setDoc(
    doc(db, 'users', otro.user.uid),
    { paymentLink: 'https://buy.stripe.com/del-entrenador' },
    { merge: true }
  )
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('el alumno NO se cambia su enlace de pago', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { paymentLink: 'https://buy.stripe.com/5-euros' }, { merge: true })
);
await comprobar('ni se lo borra', false, () =>
  setDoc(doc(db, 'users', otro.user.uid), { paymentLink: deleteField() }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
// Se recoge lo que ha ensuciado la prueba: el enlace lo puso ella, no la
// semilla, y dejarlo puesto engaña a cualquier revisión posterior.
await setDoc(doc(db, 'users', otro.user.uid), { paymentLink: deleteField() }, { merge: true });
// Cursos: quién puede decir que ha visto una lección.
//
// El caso que importa es el del ENTRENADOR. Si pudiera marcar lecciones como
// vistas en nombre de su alumno, el porcentaje del panel dejaría de significar
// "lo ha visto" y pasaría a significar "alguien dijo que lo vio" — y él
// seguiría decidiendo sobre ese dato igualmente, que es lo que lo hace
// peligroso.
await comprobar('el entrenador NO marca lecciones por su alumno', false, () =>
  setDoc(
    doc(db, 'courseProgress', alumno.id),
    { uid: alumno.id, lessons: { c1: ['l1'] }, updatedAt: Date.now() },
    { merge: true }
  )
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('cada uno marca las suyas', true, () =>
  setDoc(
    doc(db, 'courseProgress', otro.user.uid),
    { uid: otro.user.uid, lessons: { c1: ['l1', 'l2'] }, updatedAt: Date.now() },
    { merge: true }
  )
);
await comprobar('pero no las de otro alumno', false, () =>
  setDoc(
    doc(db, 'courseProgress', alumno.id),
    { uid: alumno.id, lessons: { c1: ['l1'] }, updatedAt: Date.now() },
    { merge: true }
  )
);
await comprobar('ni cotillea por dónde va otro alumno', false, () =>
  getDoc(doc(db, 'courseProgress', alumno.id))
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador SÍ ve por dónde va su alumno', true, () =>
  getDoc(doc(db, 'courseProgress', otro.user.uid))
);

await comprobar('programa la semana de SU alumno', true, () =>
  addDoc(collection(db, 'trainingCycles'), {
    trainerId: coach.user.uid,
    clientId: alumno.id,
    level: 'micro',
    name: 'Semana de prueba',
    weekPlan: [{ exerciseId: 'x', sets: 4, reps: '8' }],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  })
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('el alumno NO se programa su propia semana', false, () =>
  addDoc(collection(db, 'trainingCycles'), {
    trainerId: coach.user.uid,
    clientId: otro.user.uid,
    level: 'micro',
    name: 'La mía',
    weekPlan: [{ exerciseId: 'x', sets: 99 }],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);

console.log('\nPlantillas de plan (planTemplates)');
// La plantilla es el método del entrenador. Ni sus alumnos ni otro entrenador
// tienen por qué verla: lo que el alumno necesita es SU plan, no el molde.
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
const plantilla = await addDoc(collection(db, 'planTemplates'), {
  trainerId: coach.user.uid,
  name: 'Mi método',
  blocks: [{ name: 'Bloque', weeks: [{ name: 'Semana 1', targetSessions: 4 }] }],
  createdAt: Date.now(),
});
await comprobar('el entrenador crea la suya', true, () => getDoc(plantilla));
await comprobar('no puede crearla a nombre de otro', false, () =>
  addDoc(collection(db, 'planTemplates'), {
    trainerId: 'otro-entrenador',
    name: 'Robada',
    blocks: [],
    createdAt: Date.now(),
  })
);
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('un alumno NO lee la plantilla de su entrenador', false, () =>
  getDoc(plantilla)
);
await comprobar('ni la borra', false, () => deleteDoc(plantilla));
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await deleteDoc(plantilla).catch(() => {});

console.log('\nTabla de progreso (progressTrackers)');
// Se limpia al final: esta prueba escribe en la misma base que usa la app para
// revisarla a mano, y dejar ejercicios inventados ahí ensucia la pantalla.
await comprobar('el alumno LEE su propia tabla', true, () =>
  getDoc(doc(db, 'progressTrackers', otro.user.uid))
);
await comprobar('el alumno NO puede escribir su tabla', false, () =>
  setDoc(
    doc(db, 'progressTrackers', otro.user.uid),
    { trainerId: otro.user.uid, clientId: otro.user.uid, exerciseIds: ['x'], updatedAt: Date.now() },
    { merge: true }
  )
);

await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador SÍ escribe la tabla de su alumno', true, () =>
  setDoc(
    doc(db, 'progressTrackers', alumno.id),
    {
      trainerId: coach.user.uid,
      clientId: alumno.id,
      exerciseIds: ['a', 'b'],
      updatedAt: Date.now(),
    },
    { merge: true }
  )
);

// Esta comprobación va AQUÍ y no antes: leer un documento que no existe está
// permitido a propósito (para que la pantalla cargue sin selección), así que
// solo prueba algo una vez el documento existe de verdad.
await signInWithEmailAndPassword(auth, otroEmail, PW);
await comprobar('un alumno NO lee la tabla de otro alumno', false, () =>
  getDoc(doc(db, 'progressTrackers', alumno.id))
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);

// Un documento con el dueño equivocado (de un fallo antiguo o de un cambio de
// entrenador) no puede quedar bloqueado: el entrenador actual lo recupera.
await comprobar('el entrenador recupera una tabla con dueño equivocado', true, () =>
  setDoc(
    doc(db, 'progressTrackers', alumno.id),
    { trainerId: coach.user.uid, exerciseIds: ['c'], updatedAt: Date.now() },
    { merge: true }
  )
);

// Deja la tabla como estaba: sin selección, que es el comportamiento por
// defecto (se muestran todos los ejercicios).
await deleteDoc(doc(db, 'progressTrackers', alumno.id)).catch(() => {});

/*
 * LA PROPAGACIÓN NECESITA PODER PREGUNTAR POR LAS RUTINAS DIARIAS DE SUS ALUMNOS
 *
 * Al corregir un ejercicio de la biblioteca, la app recorre las rutinas diarias
 * del entrenador para llevar el nombre y el vídeo nuevos a quien lo tuviera
 * puesto (ver lib/firestore/renombrarEjercicio.ts). Eso es una CONSULTA por
 * `trainerId`, no una lectura por id, y las reglas la tienen que admitir.
 *
 * Si no la admitieran, no saltaría ningún error visible: la propagación fallaría
 * en silencio y el entrenador vería el ejercicio bien en su biblioteca y mal en
 * la rutina diaria de sus alumnos, sin entender por qué.
 */
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
console.log('\nLa propagación de un ejercicio a las rutinas diarias');
await comprobar('el entrenador consulta las rutinas diarias de sus alumnos', true, () =>
  getDocs(query(collection(db, 'rutinasDiarias'), where('trainerId', '==', coach.user.uid)))
);
// Y no las de otro: la consulta sin filtro, o con el uid de otro, se rechaza.
await comprobar('pero no las de otro entrenador', false, () =>
  getDocs(query(collection(db, 'rutinasDiarias'), where('trainerId', '==', 'otro-cualquiera')))
);
await comprobar('ni todas de golpe', false, () => getDocs(collection(db, 'rutinasDiarias')));

/*
 * BIBLIOTECAS COMPARTIDAS CON UN CÓDIGO (lib/firestore/bibliotecas.ts).
 *
 * Se leen sabiendo el código, pero no se listan: si se pudieran listar, el
 * código no protegería nada. Y solo su entrenador las cambia.
 */
console.log('\nBibliotecas compartidas con un código');
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
const plantillaDePrueba = JSON.stringify({ app: 'calico', type: 'exercise-template', version: 1, exercises: [] });
await comprobar('el entrenador comparte la suya', true, () =>
  setDoc(doc(db, 'bibliotecas', 'PRUEBA'), { trainerId: coach.user.uid, nombre: 'Coach', plantilla: plantillaDePrueba, updatedAt: Date.now() })
);
await comprobar('y no a nombre de otro', false, () =>
  setDoc(doc(db, 'bibliotecas', 'PRUEB2'), { trainerId: 'otro-cualquiera', nombre: 'X', plantilla: plantillaDePrueba })
);
await comprobar('lista las suyas', true, () =>
  getDocs(query(collection(db, 'bibliotecas'), where('trainerId', '==', coach.user.uid)))
);
await comprobar('pero no todas', false, () => getDocs(collection(db, 'bibliotecas')));
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('cualquiera con sesión la lee con el código', true, () => getDoc(doc(db, 'bibliotecas', 'PRUEBA')));
await comprobar('pero no la cambia', false, () =>
  setDoc(doc(db, 'bibliotecas', 'PRUEBA'), { trainerId: coach.user.uid, nombre: 'Hack', plantilla: plantillaDePrueba })
);
await comprobar('un alumno no comparte biblioteca', false, () =>
  setDoc(doc(db, 'bibliotecas', 'ALUMN1'), { trainerId: auth.currentUser.uid, nombre: 'Yo', plantilla: plantillaDePrueba })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('su entrenador la borra', true, () => deleteDoc(doc(db, 'bibliotecas', 'PRUEBA')));

/*
 * LLAMADAS 1:1 (lib/llamadas.ts).
 *
 * El entrenador pone sus horas y sus planes; el alumno reserva un hueco de SU
 * entrenador, a su nombre y en el futuro. El id es la hora, así que un hueco
 * cogido no se puede volver a coger. Y el plan lo pone el entrenador.
 */
/*
 * GREASE THE GROOVE: el alumno sube o baja las series de hoy, y se guarda en
 * su entreno del día (`gtg.objetivo`). Lo demás del entreno no se mueve.
 */
console.log('\nSeries del grease the groove');
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
{
  const yo = auth.currentUser.uid;
  const entreno = await addDoc(collection(db, 'workoutLogs'), {
    trainerId: coach.user.uid, clientId: yo, routineId: 'r', routineName: 'R', dayName: 'Grease the groove',
    date: Date.now(), exercises: [], gtg: { objetivo: 6 }, createdAt: Date.now(),
  });
  await comprobar('cambia las series de hoy', true, () =>
    setDoc(doc(db, 'workoutLogs', entreno.id), { gtg: { objetivo: 8 } }, { merge: true })
  );
  await comprobar('pero no el día del entreno', false, () =>
    setDoc(doc(db, 'workoutLogs', entreno.id), { date: 1 }, { merge: true })
  );
  await comprobar('ve su historial de la rutina diaria', true, () =>
    getDocs(query(collection(db, 'rutinasDiariasDias'), where('clientId', '==', yo), where('date', '>=', 0)))
  );
  await deleteDoc(doc(db, 'workoutLogs', entreno.id));
}

console.log('\nLlamadas 1:1');
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
const coachId = coach.user.uid;
const ajustesDePrueba = { trainerId: coachId, activas: true, franjas: [], duracionMin: 30, planes: [], updatedAt: Date.now() };
await comprobar('el entrenador guarda sus horas y planes', true, () =>
  setDoc(doc(db, 'llamadasCoach', coachId), ajustesDePrueba)
);
await comprobar('pero no las de otro', false, () =>
  setDoc(doc(db, 'llamadasCoach', 'otro-cualquiera'), { ...ajustesDePrueba, trainerId: 'otro-cualquiera' })
);
const marcos = await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
const marcosId = marcos.user.uid;
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('le pone un plan a su alumno', true, () =>
  setDoc(doc(db, 'users', marcosId), { planId: 'premium' }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('el alumno lee las horas de su entrenador', true, () => getDoc(doc(db, 'llamadasCoach', coachId)));
await comprobar('pero no las cambia', false, () =>
  setDoc(doc(db, 'llamadasCoach', coachId), { ...ajustesDePrueba, activas: false })
);
await comprobar('ni se cambia el plan', false, () =>
  setDoc(doc(db, 'users', marcosId), { planId: 'otro' }, { merge: true })
);
// Una hora distinta en cada pasada: si se repite el script sin resembrar, la
// de la vez anterior no estorba.
const manana = Math.floor((Date.now() + 86400000) / 60000) * 60000 + Math.floor(Math.random() * 5000) * 60000;
const llamada = (inicio, extra = {}) => ({
  trainerId: coachId,
  clientId: marcosId,
  inicio,
  fin: inicio + 30 * 60000,
  createdAt: Date.now(),
  ...extra,
});
await comprobar('reserva un hueco de su entrenador', true, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${manana}`), llamada(manana))
);
await comprobar('ve las suyas', true, () =>
  getDocs(query(collection(db, 'llamadas'), where('clientId', '==', marcosId), where('trainerId', '==', coachId)))
);
const ayer = Math.floor((Date.now() - 86400000) / 60000) * 60000;
await comprobar('en el pasado, no', false, () => setDoc(doc(db, 'llamadas', `${coachId}_${ayer}`), llamada(ayer)));
await comprobar('con un id que no es su hora, no', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_1`), llamada(manana + 3600000))
);
await comprobar('con otro entrenador, no', false, () =>
  setDoc(doc(db, 'llamadas', `otro-cualquiera_${manana}`), llamada(manana, { trainerId: 'otro-cualquiera' }))
);
await comprobar('a nombre de otro alumno, no', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${manana + 3600000}`), llamada(manana + 3600000, { clientId: 'otro-cualquiera' }))
);
await comprobar('con campos de más, no', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${manana + 3600000}`), llamada(manana + 3600000, { nota: 'x' }))
);
await comprobar('de 5 horas, no', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${manana + 3600000}`), llamada(manana + 3600000, { fin: manana + 3600000 + 5 * 3600000 }))
);
// Una llamada o un entrenamiento en directo: lo elige el alumno al reservar.
const conEntreno = manana + 2 * 3600000;
await comprobar('reserva un entrenamiento en directo', true, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${conEntreno}`), llamada(conEntreno, { modo: 'entreno' }))
);
await comprobar('y lo cancela', true, () => deleteDoc(doc(db, 'llamadas', `${coachId}_${conEntreno}`)));
await comprobar('cualquier otra cosa, no', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${conEntreno}`), llamada(conEntreno, { modo: 'fiesta' }))
);
await signInWithEmailAndPassword(auth, 'alumno2@demo.test', PW);
await comprobar('otro alumno no coge el mismo hueco', false, () =>
  setDoc(doc(db, 'llamadas', `${coachId}_${manana}`), llamada(manana, { clientId: auth.currentUser.uid }))
);
await comprobar('pero ve qué horas están cogidas', true, () =>
  getDocs(query(collection(db, 'llamadas'), where('trainerId', '==', coachId), where('inicio', '>=', Date.now())))
);
await comprobar('y no la cancela', false, () => deleteDoc(doc(db, 'llamadas', `${coachId}_${manana}`)));
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador ve las suyas', true, () =>
  getDocs(query(collection(db, 'llamadas'), where('trainerId', '==', coachId), where('inicio', '>=', Date.now())))
);
await comprobar('y la puede cancelar', true, () => deleteDoc(doc(db, 'llamadas', `${coachId}_${manana}`)));
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('el alumno cancela la suya', true, async () => {
  await setDoc(doc(db, 'llamadas', `${coachId}_${manana}`), llamada(manana));
  await deleteDoc(doc(db, 'llamadas', `${coachId}_${manana}`));
});

/*
 * Lo que hace el alumno con sus llamadas, para "Por revisar" del entrenador.
 * Lo apunta él, a su nombre, para SU entrenador y con la hora del servidor.
 */
console.log('\nActividad de llamadas (Por revisar)');
const actividad = (extra = {}) => ({
  trainerId: coachId, clientId: marcosId, tipo: 'reservada', inicio: manana, cuando: serverTimestamp(), ...extra,
});
let apuntada = null;
await comprobar('el alumno apunta que ha reservado', true, async () => {
  apuntada = await addDoc(collection(db, 'actividadLlamadas'), actividad());
});
await comprobar('y que ha cancelado', true, () => addDoc(collection(db, 'actividadLlamadas'), actividad({ tipo: 'cancelada' })));
await comprobar('otra cosa, no', false, () => addDoc(collection(db, 'actividadLlamadas'), actividad({ tipo: 'pagada' })));
await comprobar('que era un entrenamiento en directo, sí', true, async () => {
  await deleteDoc(await addDoc(collection(db, 'actividadLlamadas'), actividad({ modo: 'entreno' })));
});
await comprobar('un modo que no existe, no', false, () =>
  addDoc(collection(db, 'actividadLlamadas'), actividad({ modo: 'fiesta' }))
);
await comprobar('para otro entrenador, no', false, () =>
  addDoc(collection(db, 'actividadLlamadas'), actividad({ trainerId: 'otro-cualquiera' }))
);
await comprobar('a nombre de otro alumno, no', false, () =>
  addDoc(collection(db, 'actividadLlamadas'), actividad({ clientId: 'otro-cualquiera' }))
);
await comprobar('con otra fecha que la del servidor, no', false, () =>
  addDoc(collection(db, 'actividadLlamadas'), actividad({ cuando: Timestamp.fromMillis(Date.now() - 86400000) }))
);
await comprobar('con campos de más, no', false, () =>
  addDoc(collection(db, 'actividadLlamadas'), actividad({ nota: 'x' }))
);
await comprobar('ni se cambia después', false, () =>
  setDoc(doc(db, 'actividadLlamadas', apuntada.id), { tipo: 'cancelada' }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'alumno2@demo.test', PW);
await comprobar('otro alumno no la ve', false, () => getDoc(doc(db, 'actividadLlamadas', apuntada.id)));
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador ve la de sus alumnos', true, () =>
  getDocs(query(collection(db, 'actividadLlamadas'), where('trainerId', '==', coachId), where('cuando', '>=', Timestamp.fromMillis(Date.now() - 14 * 86400000))))
);
await comprobar('pero no la apunta él', false, () => addDoc(collection(db, 'actividadLlamadas'), actividad()));
await comprobar('y la puede borrar (al borrar su cuenta)', true, () => deleteDoc(doc(db, 'actividadLlamadas', apuntada.id)));

await setDoc(doc(db, 'users', marcosId), { planId: deleteField() }, { merge: true });

/*
 * Las notificaciones del alumno: lo que su entrenador cambia del plan
 * (lib/avisosDelPlan.ts). Las apunta SU entrenador, con la hora del servidor.
 */
console.log('\nNotificaciones del plan');
const avisoDePrueba = (extra = {}) => ({
  trainerId: coachId,
  clientId: marcosId,
  tipo: 'plan',
  routineId: 'r1',
  plan: 'Fuerza',
  nuevo: false,
  dias: [{ dayId: 'd1', nombre: 'Empuje', indice: 0, estado: 'cambiado', ejercicios: [{ nombre: 'Dominadas', cuanto: '4 × 8', estado: 'cambiado', antes: '3 × 8' }] }],
  ajustes: [],
  cuando: serverTimestamp(),
  ...extra,
});
let avisoApuntado = null;
await comprobar('el entrenador avisa a su alumno', true, async () => {
  avisoApuntado = await addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba());
});
await comprobar('a quien no es su alumno, no', false, () =>
  addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba({ clientId: coachId }))
);
await comprobar('a nombre de otro entrenador, no', false, () =>
  addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba({ trainerId: 'otro-cualquiera' }))
);
await comprobar('con otra fecha que la del servidor, no', false, () =>
  addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba({ cuando: Timestamp.fromMillis(Date.now() + 86400000) }))
);
await comprobar('de otro tipo o con campos de más, no', false, () =>
  addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba({ tipo: 'mensaje', texto: 'hola' }))
);
await comprobar('ni se cambia después', false, () =>
  setDoc(doc(db, 'avisosDelPlan', avisoApuntado.id), { plan: 'Otro' }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('el alumno ve las suyas', true, () =>
  getDocs(query(collection(db, 'avisosDelPlan'), where('clientId', '==', marcosId), where('cuando', '>=', Timestamp.fromMillis(Date.now() - 60 * 86400000))))
);
await comprobar('pero no se las apunta él', false, () => addDoc(collection(db, 'avisosDelPlan'), avisoDePrueba()));
await comprobar('y guarda hasta dónde las ha visto', true, () =>
  setDoc(doc(db, 'users', marcosId), { avisosVistos: Date.now() }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'alumno2@demo.test', PW);
await comprobar('otro alumno no la ve', false, () => getDoc(doc(db, 'avisosDelPlan', avisoApuntado.id)));
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('y la borra con su cuenta', true, () => deleteDoc(doc(db, 'avisosDelPlan', avisoApuntado.id)));

/*
 * Las llamadas grupales (lib/llamadaGrupal.ts): las programa el entrenador y
 * las ven todos sus alumnos (las tienen fijadas en su inicio).
 */
console.log('\nLlamadas grupales');
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
const enUnaSemana = Math.floor((Date.now() + 7 * 86400000) / 60000) * 60000;
const grupal = (extra = {}) => ({
  trainerId: coachId,
  titulo: 'Preguntas y respuestas',
  nota: 'Traed vuestras dudas',
  enlace: 'https://meet.google.com/abc-defg-hij',
  inicio: enUnaSemana,
  duracionMin: 60,
  diasAntes: 7,
  createdAt: Date.now(),
  ...extra,
});
let grupalHecha = null;
await comprobar('el entrenador programa una para todos sus alumnos', true, async () => {
  grupalHecha = await addDoc(collection(db, 'llamadasGrupales'), grupal());
});
await comprobar('sin enlace ni nota, también', true, async () => {
  const sinNada = grupal();
  delete sinNada.enlace;
  delete sinNada.nota;
  await deleteDoc(await addDoc(collection(db, 'llamadasGrupales'), sinNada));
});
await comprobar('en el pasado, no', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ inicio: Date.now() - 3600000 }))
);
await comprobar('a nombre de otro entrenador, no', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ trainerId: 'otro-cualquiera' }))
);
await comprobar('con un enlace que no es un enlace, no', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ enlace: 'javascript:alert(1)' }))
);
await comprobar('fijada más de 60 días antes, no', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ diasAntes: 90 }))
);
await comprobar('con campos de más, no', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ alumnos: [marcosId] }))
);
await comprobar('la cambia (y le quita el enlace)', true, () =>
  setDoc(doc(db, 'llamadasGrupales', grupalHecha.id), { titulo: 'Q&A de noviembre', enlace: deleteField() }, { merge: true })
);
await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
await comprobar('su alumno ve las de su entrenador', true, () =>
  getDocs(query(collection(db, 'llamadasGrupales'), where('trainerId', '==', coachId), where('inicio', '>=', Date.now() - 6 * 3600000)))
);
await comprobar('y la abre', true, () => getDoc(doc(db, 'llamadasGrupales', grupalHecha.id)));
await comprobar('pero no las de otro entrenador', false, () =>
  getDocs(query(collection(db, 'llamadasGrupales'), where('trainerId', '==', 'otro-cualquiera')))
);
await comprobar('ni programa una él', false, () =>
  addDoc(collection(db, 'llamadasGrupales'), grupal({ trainerId: marcosId }))
);
await comprobar('ni la cambia', false, () =>
  setDoc(doc(db, 'llamadasGrupales', grupalHecha.id), { titulo: 'Otra' }, { merge: true })
);
await comprobar('ni la borra', false, () => deleteDoc(doc(db, 'llamadasGrupales', grupalHecha.id)));
await signInWithEmailAndPassword(auth, 'alumno2@demo.test', PW);
await comprobar('otro alumno del mismo entrenador también la ve', true, () =>
  getDoc(doc(db, 'llamadasGrupales', grupalHecha.id))
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('el entrenador la cancela', true, () => deleteDoc(doc(db, 'llamadasGrupales', grupalHecha.id)));

console.log('\nUn solo entrenador (lib/coachUnico.ts)');
// Una cuenta recién creada, sin perfil todavía: la que llega a "completar".
const nuevoCorreo = `nuevo-${Date.now()}@demo.test`;
const nuevo = await createUserWithEmailAndPassword(auth, nuevoCorreo, PW);
const nuevoId = nuevo.user.uid;
await comprobar('quien no es Luis no puede crearse como entrenador', false, () =>
  setDoc(doc(db, 'users', nuevoId), { uid: nuevoId, role: 'trainer', name: 'Otro coach', email: nuevoCorreo, createdAt: Date.now() })
);
await comprobar('ni nacer con suscripción, aunque sea alumno', false, () =>
  setDoc(doc(db, 'users', nuevoId), { uid: nuevoId, role: 'client', name: 'Nuevo', email: nuevoCorreo, createdAt: Date.now(), subscriptionUntil: Date.now() + 1e9 })
);
await comprobar('como alumno sí', true, () =>
  setDoc(doc(db, 'users', nuevoId), { uid: nuevoId, role: 'client', name: 'Nuevo', email: nuevoCorreo, createdAt: Date.now() })
);
await comprobar('y lee quién es el coach', true, () => getDoc(doc(db, 'config', 'coach')));
await comprobar('pero no puede apuntarse él como coach', false, () =>
  setDoc(doc(db, 'config', 'coach'), { trainerId: nuevoId, updatedAt: Date.now() })
);
await comprobar('su solicitud no puede ir a otro entrenador', false, () =>
  setDoc(doc(db, 'joinRequests', `${nuevoId}_otro-cualquiera`), {
    id: `${nuevoId}_otro-cualquiera`, trainerId: 'otro-cualquiera', clientId: nuevoId, name: 'Nuevo', email: nuevoCorreo, createdAt: Date.now(),
  })
);
await comprobar('al coach, sí', true, () =>
  setDoc(doc(db, 'joinRequests', `${nuevoId}_${coachId}`), {
    id: `${nuevoId}_${coachId}`, trainerId: coachId, clientId: nuevoId, name: 'Nuevo', email: nuevoCorreo, createdAt: Date.now(),
  })
);
await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
await comprobar('un entrenador que no es Luis no se apunta como coach', false, () =>
  setDoc(doc(db, 'config', 'coach'), { trainerId: coachId, updatedAt: Date.now() })
);
await comprobar('el coach acepta al alumno, sin plazas que contar', true, () =>
  setDoc(doc(db, 'users', nuevoId), { trainerId: coachId }, { merge: true })
);
await comprobar('y borra la solicitud', true, () => deleteDoc(doc(db, 'joinRequests', `${nuevoId}_${coachId}`)));
// El correo de Luis SIN verificar: decir que eres Luis no basta.
await signInWithEmailAndPassword(auth, 'luistenaf@gmail.com', PW);
await comprobar('el correo de Luis sin verificar no puede apuntarse como coach', false, () =>
  setDoc(doc(db, 'config', 'coach'), { trainerId: auth.currentUser.uid, updatedAt: Date.now() })
);

// ─── Los PDF subidos como archivo (lib/firestore/materiales.ts) ───
console.log('\nPDF subidos como archivo (materiales)');
{
  const yo = await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
  const coachUid = yo.user.uid;
  const mid = `prueba-${Date.now()}`;
  await comprobar('el coach sube una parte de su PDF', true, () =>
    setDoc(doc(db, 'materiales', mid, 'partes', '0'), { trainerId: coachUid, n: 0, datos: 'JVBERi0xLjQK' })
  );
  await comprobar('y sus datos', true, () =>
    setDoc(doc(db, 'materiales', mid), { trainerId: coachUid, nombre: 'guia.pdf', bytes: 9, partes: 1, tipo: 'application/pdf', createdAt: Date.now() })
  );
  await comprobar('no a nombre de otro entrenador', false, () =>
    setDoc(doc(db, 'materiales', `${mid}-b`), { trainerId: 'otro', nombre: 'x.pdf', bytes: 1, partes: 1, tipo: 'application/pdf', createdAt: Date.now() })
  );
  await comprobar('ni una parte de más de 800 KB', false, () =>
    setDoc(doc(db, 'materiales', `${mid}-c`, 'partes', '0'), { trainerId: coachUid, n: 0, datos: 'x'.repeat(800_001) })
  );
  await signInWithEmailAndPassword(auth, 'alumno@demo.test', PW);
  await comprobar('su alumno lo lee', true, () => getDoc(doc(db, 'materiales', mid)));
  await comprobar('y sus partes', true, () => getDoc(doc(db, 'materiales', mid, 'partes', '0')));
  await comprobar('pero no lo borra', false, () => deleteDoc(doc(db, 'materiales', mid)));
  await comprobar('ni sube uno', false, () =>
    setDoc(doc(db, 'materiales', `${mid}-d`, 'partes', '0'), { trainerId: coachUid, n: 0, datos: 'x' })
  );
  await signInWithEmailAndPassword(auth, 'luistenaf@gmail.com', PW);
  await comprobar('alguien que no es su alumno no lo lee', false, () => getDoc(doc(db, 'materiales', mid, 'partes', '0')));
  await signInWithEmailAndPassword(auth, 'coach@demo.test', PW);
  await comprobar('el coach lo borra', true, async () => {
    await deleteDoc(doc(db, 'materiales', mid, 'partes', '0'));
    await deleteDoc(doc(db, 'materiales', mid));
  });
}

console.log(
  fallos === 0
    ? '\n✔ Todas las comprobaciones de reglas pasan.\n'
    : `\n✖ ${fallos} comprobación(es) de reglas han fallado.\n`
);
process.exit(fallos === 0 ? 0 : 1);
