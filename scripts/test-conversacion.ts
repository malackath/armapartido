// CV1–CV12: intérprete de mensajes de WhatsApp (reglas, sin Firebase). Correr: npx tsx scripts/test-conversacion.ts
import assert from 'node:assert/strict';
import { BOTON, franjasParaElegir, horaDelTexto, interpretar } from '../functions/src/conversacion/reglas';

const HOY = '2037-03-05';
const MAN = '2037-03-06';
const r: string[] = [];
const t = (name: string, fn: () => void) => {
  try { fn(); r.push(`OK   ${name}`); } catch (e) { r.push(`FALLA ${name}: ${(e as Error).message}`); }
};
const I = (texto: string) => interpretar({ texto }, HOY, MAN);

t('CV1. Código de vinculación', () => {
  assert.deepEqual(I('ARMA 123456'), { tipo: 'vincular', codigo: '123456' });
  assert.deepEqual(I('arma123456'), { tipo: 'vincular', codigo: '123456' });
  assert.notEqual(I('ARMA 12345').tipo, 'vincular');
});
t('CV2. Saludo y menú', () => {
  for (const s of ['hola', 'Hola!', 'menú', 'Buenas tardes', '']) assert.equal(I(s).tipo, 'menu', s);
});
t('CV3. Me sumo / No puedo por texto', () => {
  for (const s of ['me sumo', 'Dale', 'sí', 'voy']) assert.equal(I(s).tipo, 'me_sumo', s);
  for (const s of ['no puedo', 'No', 'paso']) assert.equal(I(s).tipo, 'no_puedo', s);
});
t('CV4. Quiero jugar hoy a las 19 → franja 18:30 a 19:30 de hoy', () => {
  assert.deepEqual(I('quiero jugar hoy a las 19'), { tipo: 'quiero_jugar', franja: { date: HOY, fromMinute: 1110, toMinute: 1170 }, dia: 'hoy' });
});
t('CV5. "mañana a las 7" = mañana 19 h (el club abre de 8 a 24)', () => {
  const x = I('quiero jugar mañana a las 7');
  assert.equal(x.tipo, 'quiero_jugar');
  assert.equal(x.tipo === 'quiero_jugar' && x.franja?.date, MAN);
  assert.equal(x.tipo === 'quiero_jugar' && x.franja?.fromMinute, 19 * 60 - 30);
});
t('CV6. "hoy de mañana" es la franja de la mañana de hoy', () => {
  const x = I('armar partido hoy de mañana');
  assert.ok(x.tipo === 'quiero_jugar' && x.franja?.date === HOY && x.franja.fromMinute === 480 && x.franja.toMinute === 720, JSON.stringify(x));
});
t('CV7. "a la noche" y "19:30"', () => {
  const n = I('hay partido a la noche?');
  assert.ok(n.tipo === 'quiero_jugar' && n.franja?.fromMinute === 1200, JSON.stringify(n));
  assert.equal(horaDelTexto('a las 19:30'), 1170);
  assert.equal(horaDelTexto('somos 2'), null);
});
t('CV8. Quiero jugar sin hora pide elegir', () => {
  assert.deepEqual(I('quiero jugar'), { tipo: 'quiero_jugar' });
  assert.deepEqual(I('quiero jugar mañana'), { tipo: 'quiero_jugar', dia: 'manana' });
});
t('CV9. Mis partidos y bajarme', () => {
  assert.equal(I('mis partidos').tipo, 'mis_partidos');
  assert.equal(I('me bajo del partido').tipo, 'bajarme');
});
t('CV10. Botones: ids válidos e inválidos', () => {
  assert.deepEqual(interpretar({ botonId: BOTON.sumo('fs_abc') }, HOY, MAN), { tipo: 'me_sumo', searchId: 'fs_abc' });
  assert.deepEqual(interpretar({ botonId: BOTON.noPuedo('fs_abc') }, HOY, MAN), { tipo: 'no_puedo', searchId: 'fs_abc' });
  assert.deepEqual(interpretar({ botonId: BOTON.bajarOk('pm_1') }, HOY, MAN), { tipo: 'bajarme_ok', matchId: 'pm_1' });
  assert.deepEqual(interpretar({ botonId: BOTON.franja({ date: MAN, fromMinute: 1020, toMinute: 1230 }) }, HOY, MAN), { tipo: 'quiero_jugar', franja: { date: MAN, fromMinute: 1020, toMinute: 1230 } });
  // Un id raro no ejecuta nada: cae al texto.
  assert.equal(interpretar({ botonId: 'sumo:../../x', texto: '' }, HOY, MAN).tipo, 'menu');
});
t('CV11. Franjas para elegir: solo con 1 h por delante, máximo 10', () => {
  const f = franjasParaElegir(HOY, MAN, 18 * 60);
  assert.ok(f.every((x) => x.date === MAN || x.fromMinute >= 19 * 60), JSON.stringify(f));
  assert.ok(f.length <= 10 && f.some((x) => x.date === HOY && x.titulo === 'Hoy noche'));
  assert.ok(f.every((x) => x.titulo.length <= 24));
});
t('CV12. Texto sin sentido → no entiendo', () => {
  assert.equal(I('cuánto sale la cerveza').tipo, 'no_entiendo');
});

console.log(r.join('\n'));
const bad = r.filter((x) => x.startsWith('FALLA')).length;
console.log(`\n${r.length - bad}/${r.length} OK`);
process.exit(bad ? 1 : 0);
