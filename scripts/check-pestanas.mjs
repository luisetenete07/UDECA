/**
 * Cada cosa en su sitio: las pestañas del alumno y la ficha del coach.
 *
 *  - Al alumno no se le enseñan pestañas vacías ("Cursos" sin cursos), y si
 *    no se sabe, se enseña. "Social" ya no existe: era la clasificación.
 *  - La ficha del alumno va en tres pestañas, con el coaching en Resumen.
 *  - Y no hay clasificación del grupo en ninguna parte: Luis la quitó.
 *
 *   node scripts/check-pestanas.mjs
 */
import { readFileSync } from 'node:fs';

let fallos = 0;
const ok = (desc, bien, extra = '') => {
  console.log(`  ${bien ? '✔' : '✖'} ${desc}${bien || !extra ? '' : ` — ${extra}`}`);
  if (!bien) fallos++;
};
const lee = (f) => readFileSync(f, 'utf8');

console.log('\nLas pestañas del alumno');
{
  const l = lee('app/(client)/_layout.tsx');
  ok('"Cursos" se esconde sin cursos', /name="courses"\s*options=\{\{\s*href: pestanas\?\.cursos === false \? null : undefined,/.test(l));
  ok('sin pestaña "Social" (era la clasificación)', !/name="social"/.test(l));
  ok('si la consulta falla, se enseña', (l.match(/\.catch\(\(\) => true\)/g) ?? []).length === 1);
  ok('y se vuelve a mirar al volver a la app', /if \(s === 'active'\) mirar\(\);/.test(l));
}

console.log('\nLa ficha del alumno, en pestañas');
{
  const f = lee('app/(trainer)/clients/[id]/index.tsx');
  ok('Resumen · Entreno · Nutrición', /valor: 'resumen'[\s\S]{0,200}valor: 'entreno'[\s\S]{0,200}valor: 'nutricion'/.test(f));
  const resumen = f.indexOf("{pestana === 'resumen' ? (");
  const entreno = f.indexOf("{pestana === 'entreno' ? (");
  const nutri = f.indexOf("{pestana === 'nutricion' ? (");
  const dentro = (txt, desde, hasta) => {
    const i = f.indexOf(txt);
    return i > desde && i < hasta;
  };
  ok('el coaching, en Resumen', dentro('<PeriodoDeCoaching', resumen, entreno));
  ok('la rutina y su progreso completo, en Entreno', dentro('Rutina asignada', entreno, nutri) && dentro('Su progreso completo', entreno, nutri));
  ok('sin historial de entrenos (va en el PDF)', !/id="alumno-historial"/.test(f) && /Rutinas realizadas y cambios \(PDF\)/.test(f));
  ok('el plan y el peso, en Nutrición', dentro('id="alumno-nutricion"', nutri, f.length) && dentro('id="alumno-peso"', nutri, f.length));
  ok('la pestaña se recuerda de un alumno a otro', /let ultimaPestana: Pestana/.test(f) && /ultimaPestana = p;/.test(f));
}

console.log('\nSin clasificación');
{
  const { existsSync } = await import('node:fs');
  ok('Clientes ya no la enseña', !/ClasificacionDelGrupo/.test(lee('app/(trainer)/clients/index.tsx')));
  ok('ni el perfil del coach', !/subscribeSocialLeaderboard|coach-clasificacion/.test(lee('app/(trainer)/profile.tsx')));
  ok('ni hay pantalla de ranking', !existsSync('app/(client)/social.tsx') && !existsSync('components/ClasificacionDelGrupo.tsx'));
  // Ni la tarjeta de miembro del perfil, que decía el puesto: Luis la quitó.
  ok('ni tarjeta de miembro en el perfil', !existsSync('components/MemberCard.tsx') && ['app/(client)/profile.tsx', 'app/(trainer)/profile.tsx'].every((f) => !/<MemberCard/.test(lee(f))));
}

console.log(fallos === 0 ? '\n✔ Cada cosa en su sitio' : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);
