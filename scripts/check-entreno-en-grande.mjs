/**
 * EL ALUMNO, EN GRANDE: Hoy, el entreno de una cosa cada vez, la semana y el
 * menú con el "+". Es lo que eligió Luis para que la app fuera más cómoda.
 *
 * Lo que se protege: que el entreno pase solo al siguiente cuando toca, que el
 * descanso sea el que puso él, que el día se marque una vez y en su fecha
 * (también sin cobertura), y que lo que se apunta esté siempre en el mismo
 * botón.
 *
 *   node --experimental-strip-types --import ./scripts/_ts-hook.mjs scripts/check-entreno-en-grande.mjs
 */
import { readFileSync } from 'node:fs';
import {
  bloqueQueToca,
  bloquesDelDia,
  cifraGrande,
  claveDelEntreno,
  conVuelta,
  cuentaDelDia,
  descansoTrasVuelta,
  diaTerminado,
  letraDe,
  textoCorto,
  vueltasDe,
  vueltasHechas,
} from '../lib/entrenoDelDia.ts';
import { claveDelDia, estaHecho, semanaDe } from '../lib/diasHechos.ts';
import { inicioDeLaSemana, inicioDelDia, masDias } from '../lib/fechas.ts';

let fallos = 0;
const ok = (desc, bien, extra = '') => {
  console.log(`  ${bien ? '✔' : '✖'} ${desc}${bien || !extra ? '' : ` — ${extra}`}`);
  if (!bien) fallos++;
};
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const lee = (f) => sinComentarios(readFileSync(f, 'utf8'));

const ej = (id, sets, mas = {}) => ({ id, exerciseId: id, name: id, sets, reps: '8', ...mas });

console.log('\nUna cosa cada vez');
{
  const dia = [ej('dom', 2, { restSeconds: 180 }), ej('fon', 2, { restSeconds: 120 })];
  const [a, b] = bloquesDelDia(dia);
  ok('se empieza por el primero', bloqueQueToca(dia, {})?.inicio === 0);
  let h = conVuelta(dia, {}, a, 1);
  ok('hecha la primera serie, se sigue en el mismo', bloqueQueToca(dia, h)?.inicio === 0 && vueltasHechas(dia, h, a) === 1);
  ok('y se descansa lo suyo', descansoTrasVuelta(dia, a, bloqueQueToca(dia, h)) === 180);
  h = conVuelta(dia, h, a, 1);
  ok('con sus series hechas, pasa solo al siguiente', bloqueQueToca(dia, h)?.inicio === 1);
  ok('y se descansa lo del siguiente', descansoTrasVuelta(dia, a, bloqueQueToca(dia, h)) === 120);
  ok('una serie de más no cuenta', vueltasHechas(dia, conVuelta(dia, h, a, 1), a) === 2);
  ok('por dónde va', JSON.stringify(cuentaDelDia(dia, h)) === '{"hechas":2,"total":4}');
  h = conVuelta(dia, conVuelta(dia, h, b, 1), b, 1);
  ok('con todo hecho, el día está terminado', diaTerminado(dia, h) && bloqueQueToca(dia, h) === null);
  ok('tras la última no hay descanso', descansoTrasVuelta(dia, b, null) === 0);
  ok('deshacer la última lo reabre', !diaTerminado(dia, conVuelta(dia, h, b, -1)));
  ok('no se baja de cero', vueltasHechas(dia, conVuelta(dia, {}, a, -1), a) === 0);
  // Saltarse uno porque el banco está ocupado no lo da por hecho.
  const saltado = conVuelta(dia, conVuelta(dia, {}, b, 1), b, 1);
  ok('si se saltó uno, vuelve a él al final', bloqueQueToca(dia, saltado, 1)?.inicio === 0);
  ok('un día sin ejercicios no está terminado', !diaTerminado([], {}));
}

console.log('\nLa superserie, por vueltas');
{
  const dia = [ej('a', 4), ej('b', 3, { supersetWithPrevious: true, restSeconds: 90 }), ej('c', 2, { restSeconds: 60 })];
  const [ss] = bloquesDelDia(dia);
  ok('van juntos', ss.inicio === 0 && ss.fin === 1 && bloquesDelDia(dia).length === 2);
  ok('tantas vueltas como el que más series lleva', vueltasDe(dia, ss) === 4);
  const h = conVuelta(dia, {}, ss, 1);
  ok('una vuelta cuenta en los dos', h.a === 1 && h.b === 1);
  ok('el descanso, al acabar la vuelta', descansoTrasVuelta(dia, ss, ss) === 90);
  ok('con su letra', letraDe(dia, 0) === 'A1' && letraDe(dia, 1) === 'A2' && letraDe(dia, 2) === null);
}

console.log('\nLa cifra que se lee de lejos');
{
  ok('repeticiones', JSON.stringify(cifraGrande({ reps: '6' })) === '{"cifra":"6","unidad":"repeticiones"}');
  ok('una, en singular', cifraGrande({ reps: '1' }).unidad === 'repetición');
  ok('un aguante, en segundos', cifraGrande({ reps: '', seconds: '20' }, 'seconds').unidad === 'segundos');
  ok('por lados', cifraGrande({ reps: '8', side2: '8' }, 'repsDual').cifra === '8 + 8');
  ok('"Máx" se queda en "Máx"', JSON.stringify(cifraGrande({ reps: 'Máx' })) === '{"cifra":"Máx","unidad":""}');
  ok('el descanso, corto', textoCorto(120) === '2:00' && textoCorto(45) === '45 s' && textoCorto(90) === '1:30');
}

console.log('\nSu semana');
{
  const miercoles = new Date(2027, 0, 6, 19, 30).getTime();
  const lunes = inicioDeLaSemana(miercoles);
  ok('el día es su fecha, no un instante', claveDelDia(miercoles) === '2027-01-06' && claveDelDia(new Date(2027, 0, 6, 0, 5)) === '2027-01-06');
  const s = semanaDe(lunes, ['2027-01-04'], (ts) => [0, 2, 4].includes((new Date(ts).getDay() + 6) % 7), miercoles);
  ok('siete días desde el lunes', s.length === 7 && claveDelDia(s[0].ts) === '2027-01-04' && claveDelDia(s[6].ts) === '2027-01-10');
  ok('hecho el lunes, hoy miércoles', s[0].hecho && !s[2].hecho && s[2].esHoy && s.filter((d) => d.esHoy).length === 1);
  ok('lo que toca y lo que ya pasó', s[2].toca && !s[1].toca && s[1].pasado && !s[3].pasado);
  ok('sin nada apuntado no falla', !estaHecho(undefined) && semanaDe(lunes, undefined, () => false).every((d) => !d.hecho));
  // El cambio de hora no puede duplicar ni comerse un día.
  const marzo = inicioDeLaSemana(new Date(2027, 2, 25).getTime());
  ok('la semana del cambio de hora tiene siete días distintos', new Set(semanaDe(marzo, [], () => false).map((d) => claveDelDia(d.ts))).size === 7 && inicioDelDia(masDias(marzo, 6)) === masDias(marzo, 6));
  const marcar = lee('lib/marcarDia.ts');
  ok('sin cobertura se guarda en el móvil y se sube después', /AsyncStorage\.setItem\(clave\(uid\)/.test(marcar) && /while \(Object\.keys\(deLaMemoria\(uid\)\)\.length > 0\)/.test(marcar));
  ok('se añade el día sin pisar los demás', /arrayUnion/.test(lee('lib/firestore/users.ts')) && /arrayRemove/.test(lee('lib/firestore/users.ts')));
  const cinta = lee('components/SemanaEnCinta.tsx');
  ok('un día pasado se puede marcar; uno que no ha llegado, no', /const seToca = !!onTocar && \(d\.pasado \|\| d\.esHoy\);/.test(cinta) && /disabled=\{!seToca\}/.test(cinta));
}

console.log('\nAl terminar, solo marcar el día');
{
  const w = lee('app/(client)/workout.tsx');
  ok('se marca solo, sin preguntar nada', /marcarHoy\(true\)/.test(w) && !/esfuerzo del entreno|¿Cómo te ha ido\?/.test(w));
  ok('las series de hoy siguen ahí al cerrar la app', /AsyncStorage\.setItem\(/.test(lee('lib/seriesDeHoy.ts')) && claveDelEntreno('d1', 5) === 'mastery-series-d1-5');
}

console.log('\nEl menú, con el "+" en medio');
{
  const menu = lee('app/(client)/_layout.tsx');
  const orden = ['dashboard', 'courses', 'mas', 'progress', 'luis'].map((n) => menu.indexOf(`name="${n}"`));
  ok('Hoy, Cursos, +, Progreso y Luis, en ese orden', orden.every((x, i) => x > 0 && (i === 0 || x > orden[i - 1])), orden.join(' '));
  const mas = lee('components/Apuntar.tsx');
  ok('en el "+": una marca, el peso con foto y los objetivos', /titulo="Una marca"/.test(mas) && /titulo="Peso con foto"/.test(mas) && /titulo="Mis objetivos"/.test(mas));
  ok('lo que se apunta se ve al volver, sin recargar', /guardado/.test(lee('app/(client)/progress.tsx')) && /guardado/.test(lee('components/PanelDeNutricion.tsx')));
  ok('entrar por la dirección de avisos de antes sigue funcionando', /luis/.test(lee('app/(client)/notificaciones.tsx')));
  ok('del lado del alumno no hay cajas', /<SinTarjetas>/.test(menu));
}

console.log(fallos === 0 ? '\n✔ El alumno, en grande y de una cosa en una' : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);
