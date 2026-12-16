import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { persona } from '../scripts/cliente-http.mjs';

const PORT = '8798', base = 'http://localhost:' + PORT, sha = (b) => createHash('sha256').update(b).digest('hex');
const clave = randomBytes(12).toString('hex'), eq = persona(base);
let serv, ana, beto, cAna, cBeto;
const original = randomBytes(3_000_000), muestra = randomBytes(200_000);
const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]), jpgMuestra = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 1]);
const falla = (p, estado) => assert.rejects(p, (e) => { assert.equal(e.estado, estado, e.message); return true; });
const bytes = async (r) => Buffer.from(await r.arrayBuffer());

async function pieza(cliente, { conMuestra, monto, publicar = true } = {}) {
  const { id, version } = await eq.datos('POST', 'equipo/piezas', { cliente: cliente.id, clase: 'video', nombre: 'Video ñ' });
  const a = (t) => `equipo/piezas/${id}/archivo?version=${version}&tipo=${t}`;
  await eq.subir(a('original'), original, 'Edición "final" ñ.mp4'); await eq.subir(a('mini'), jpg, 'm.jpg');
  if (conMuestra) { await eq.subir(a('muestra'), muestra, 'muestra.mp4'); await eq.subir(a('mini_muestra'), jpgMuestra, 'm.jpg'); }
  if (publicar) await eq.datos('POST', `equipo/piezas/${id}/publicar`, { version, monto });
  return { id, version, a };
}

before(async () => {
  serv = spawn(process.execPath, ['scripts/dev.mjs'], { env: { ...process.env, PORT, MAREA_DATOS: mkdtempSync(join(tmpdir(), 'marea-')) }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/instalacion')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 1000)); }
  await eq.datos('POST', 'instalacion', { nombre: 'Admin', correo: 'a@marea.test', clave });
  ana = await eq.datos('POST', 'equipo/clientes', { nombre: 'Ana', negocio: 'A' }); beto = await eq.datos('POST', 'equipo/clientes', { nombre: 'Beto', negocio: 'B' });
  cAna = persona(base); await cAna.datos('POST', 'entrar/codigo', { codigo: ana.codigo });
  cBeto = persona(base); await cBeto.datos('POST', 'entrar/codigo', { codigo: beto.codigo });
}, { timeout: 90000 });
after(() => { try { process.platform === 'win32' ? execSync(`taskkill /T /F /PID ${serv.pid}`, { stdio: 'ignore' }) : serv.kill(); } catch {} });

test('la descarga es idéntica al original, byte por byte', async () => {
  const p = await pieza(ana), r = await cAna.pedir('GET', `archivo/${p.id}/descargar`);
  assert.equal(r.status, 200); assert.equal(sha(await bytes(r)), sha(original));
  assert.match(r.headers.get('content-disposition'), /attachment.*filename\*=UTF-8''Edici%C3%B3n/);
});
test('se puede adelantar el video por partes', async () => {
  const p = await pieza(ana), r = await cAna.pedir('GET', `archivo/${p.id}/ver`, undefined, { range: 'bytes=1000-1999' });
  assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), 'bytes 1000-1999/3000000'); assert.deepEqual(await bytes(r), original.subarray(1000, 2000));
  const f = await cAna.pedir('GET', `archivo/${p.id}/ver`, undefined, { range: 'bytes=-5' }); assert.deepEqual(await bytes(f), original.subarray(-5));
  assert.equal((await cAna.pedir('GET', `archivo/${p.id}/ver`, undefined, { range: 'bytes=9000000-' })).status, 416);
});
test('quien debe nunca recibe el original, y al pagar se libera', async () => {
  const p = await pieza(ana, { conMuestra: true, monto: 70000 });
  for (const h of [{}, { range: 'bytes=0-' }]) assert.equal((await cAna.pedir('GET', `archivo/${p.id}/descargar`, undefined, h)).status, 402);
  assert.equal((await cAna.pedir('HEAD', `archivo/${p.id}/descargar`)).status, 402);
  for (const q of ['', '?muestra=0', '?original=1']) assert.equal(sha(await bytes(await cAna.pedir('GET', `archivo/${p.id}/ver${q}`))), sha(muestra));
  assert.deepEqual(await bytes(await cAna.pedir('GET', `archivo/${p.id}/mini`)), jpgMuestra);
  const ini = await cAna.datos('GET', 'cliente/inicio'), vista = ini.piezas.find((x) => x.id === p.id);
  assert.equal(vista.bloqueada, true); assert.equal(vista.peso, null); assert.equal(vista.debe, 70000);
  await cAna.datos('POST', `cliente/piezas/${p.id}/cambio`, { notas: [{ segundo: 12.7, texto: 'más suave' }] });
  const d = await eq.datos('GET', `equipo/piezas/${p.id}`); assert.equal(d.notas[0].segundo, 12);
  const ficha = await eq.datos('GET', 'equipo/clientes/' + ana.id), deuda = ficha.deudas.find((x) => x.pieza === p.id);
  await falla(cAna.datos('POST', `equipo/deudas/${deuda.id}/pagada`, {}), 403);
  await eq.datos('POST', `equipo/deudas/${deuda.id}/pagada`, {});
  assert.equal(sha(await bytes(await cAna.pedir('GET', `archivo/${p.id}/descargar`))), sha(original));
});
test('sin muestra no se envía a quien debe, ni se acepta el original como muestra', async () => {
  const p = await pieza(ana, { publicar: false });
  await falla(eq.datos('POST', `equipo/piezas/${p.id}/publicar`, { version: 1, monto: 5000 }), 409);
  await falla(eq.subir(p.a('muestra'), original, 'muestra.mp4'), 409);
  assert.equal((await cAna.pedir('GET', `archivo/${p.id}/ver`)).status, 404, 'un borrador no se ve');
});
test('cobrar algo ya enviado sin muestra no deja ver el original', async () => {
  const p = await pieza(beto);
  await eq.datos('POST', `equipo/clientes/${beto.id}/deuda`, { pieza: null, monto: 90000 });
  for (const m of ['ver', 'mini']) assert.equal((await cBeto.pedir('GET', `archivo/${p.id}/${m}`)).status, 404);
  assert.equal((await cBeto.pedir('GET', `archivo/${p.id}/descargar`)).status, 402);
  const v = await eq.datos('POST', `equipo/piezas/${p.id}/version`, {}); await eq.subir(`equipo/piezas/${p.id}/archivo?version=${v.version}&tipo=original`, original, 'b.mp4');
  await falla(eq.datos('POST', `equipo/piezas/${p.id}/publicar`, { version: v.version }), 409);
});
test('un cliente no alcanza nada de otro cliente ni del equipo', async () => {
  const p = await pieza(ana);
  for (const m of ['ver', 'mini', 'descargar']) { assert.equal((await cBeto.pedir('GET', `archivo/${p.id}/${m}`)).status, 404); assert.equal((await persona(base).pedir('GET', `archivo/${p.id}/${m}`)).status, 401); }
  for (const a of ['vista', 'aprobar']) await falla(cBeto.datos('POST', `cliente/piezas/${p.id}/${a}`, {}), 404);
  assert.equal((await cBeto.pedir('GET', 'foto/' + ana.id)).status, 404);
  for (const r of ['equipo/inicio', 'equipo/clientes/' + ana.id, 'equipo/carpetas', 'equipo/piezas/' + p.id]) { assert.equal((await cBeto.pedir('GET', r)).status, 403); assert.equal((await persona(base).pedir('GET', r)).status, 401); }
  await cAna.subir('cliente/envio', Buffer.from('<script>1</script>'), 'x.html');
  const rec = (await eq.datos('GET', 'equipo/clientes/' + ana.id)).recibidos[0];
  assert.equal((await cBeto.pedir('GET', `recibido/${rec.id}/ver`)).status, 404);
  const r = await eq.pedir('GET', `recibido/${rec.id}/ver`); assert.equal(r.headers.get('content-type'), 'application/octet-stream'); assert.match(r.headers.get('content-disposition'), /^attachment/);
});
test('otra página no puede actuar en nombre de nadie', async () => {
  assert.equal((await eq.pedir('POST', `equipo/clientes/${ana.id}/acceso`, { activo: false }, { origin: 'https://malo.example' })).status, 403);
});
test('el código sirve una vez, se reemplaza y quitar el acceso saca de inmediato', async () => {
  const c = await eq.datos('POST', 'equipo/clientes', { nombre: 'Caro', negocio: 'C' }), x = persona(base);
  const otro = await eq.datos('POST', `equipo/gente/${c.persona}/codigo`, {});
  if (otro.codigo !== c.codigo) await falla(x.datos('POST', 'entrar/codigo', { codigo: c.codigo }), 401);
  const dos = await Promise.allSettled([1, 2, 3].map(() => persona(base).datos('POST', 'entrar/codigo', { codigo: otro.codigo })));
  assert.equal(dos.filter((r) => r.status === 'fulfilled').length, 1);
  const n = await eq.datos('POST', `equipo/gente/${c.persona}/codigo`, {}); await x.datos('POST', 'entrar/codigo', { codigo: n.codigo }); await x.datos('GET', 'cliente/inicio');
  await eq.datos('POST', `equipo/clientes/${c.id}/acceso`, { activo: false }); await falla(x.datos('GET', 'cliente/inicio'), 401);
});
test('dueño y encargado comparten todo, y siempre se sabe quién hizo qué', async () => {
  const n = await eq.datos('POST', 'equipo/clientes', { nombre: 'Andrés Gil', negocio: 'Bar', cargo: 'Dueño' });
  const jr = await eq.datos('POST', `equipo/clientes/${n.id}/gente`, { nombre: 'Nico', cargo: 'Redes' }); assert.notEqual(jr.codigo, n.codigo);
  const andres = persona(base), nico = persona(base); await andres.datos('POST', 'entrar/codigo', { codigo: n.codigo }); await nico.datos('POST', 'entrar/codigo', { codigo: jr.codigo });
  const p = await pieza(n), ver = async (q) => { const d = await q.datos('GET', 'cliente/inicio'); return { ...d.piezas.find((x) => x.id === p.id), avisos: d.avisos.map((a) => a.titulo) }; };
  await nico.datos('POST', `cliente/piezas/${p.id}/vista`, {}); assert.equal((await ver(nico)).nueva, false); assert.equal((await ver(andres)).nueva, true, 'lo nuevo es de cada persona');
  assert.equal((await nico.datos('POST', `cliente/piezas/${p.id}/aprobar`, {})).estado, 'pendiente', 'el encargado no cierra la aprobación');
  let v = await ver(andres); assert.deepEqual(v.aprobaron, [jr.id]); assert.ok(v.avisos.includes('Nico aprobó un video')); assert.ok(!(await ver(nico)).avisos.includes('Nico aprobó un video'));
  assert.equal((await andres.datos('POST', `cliente/piezas/${p.id}/aprobar`, {})).estado, 'aprobada'); assert.equal((await ver(nico)).estado, 'aprobada');
  await falla(nico.datos('POST', `cliente/piezas/${p.id}/cambio`, { notas: [{ texto: 'x' }] }), 409);
  assert.equal((await andres.datos('POST', `cliente/piezas/${p.id}/aprobar`, { deshacer: true })).estado, 'pendiente');
  await nico.datos('POST', `cliente/piezas/${p.id}/cambio`, { notas: [{ segundo: 2, texto: 'más luz' }] });
  v = await ver(andres); assert.equal(v.estado, 'cambio'); assert.equal(v.notas[0].persona, jr.id);
  const t = await eq.datos('GET', `equipo/piezas/${p.id}`); assert.equal(t.notas[0].quien, 'Nico'); assert.equal(t.gente.find((g) => g.nombre === 'Nico').pidio, 1);
  const otro = await eq.datos('POST', `equipo/gente/${jr.id}/codigo`, {}), compu = persona(base); await compu.datos('POST', 'entrar/codigo', { codigo: otro.codigo });
  assert.equal((await compu.datos('GET', 'cliente/inicio')).yo.id, jr.id); await nico.datos('GET', 'cliente/inicio');
  await eq.datos('POST', `equipo/gente/${jr.id}/acceso`, { activo: false });
  for (const q of [nico, compu]) await falla(q.datos('GET', 'cliente/inicio'), 401); await andres.datos('GET', 'cliente/inicio');
  await falla(eq.datos('POST', `equipo/gente/${jr.id}/codigo`, {}), 409); await falla(cAna.datos('POST', `equipo/gente/${jr.id}/acceso`, { activo: true }), 403);
});
test('el historial cuenta cada cosa en su mes y solo lo ve el equipo', async () => {
  const c = await eq.datos('POST', 'equipo/clientes', { nombre: 'H', negocio: 'Historial' }), p = await pieza(c), q = await pieza(c), t = Date.now(), dia = 86400000;
  await eq.datos('PATCH', `equipo/piezas/${q.id}`, { flyer: true, nota: 'desc' });
  const v = await eq.datos('POST', `equipo/piezas/${p.id}/version`, {}); await eq.subir(`equipo/piezas/${p.id}/archivo?version=${v.version}&tipo=original`, original, 'b.mp4');
  await eq.datos('POST', `equipo/piezas/${p.id}/publicar`, { version: v.version, cambio: 'otra música' });
  const ver = (d, h) => eq.datos('GET', `equipo/clientes/${c.id}/historial?desde=${d}&hasta=${h}`);
  let h = await ver(t - dia, t + dia);
  assert.deepEqual(h.piezas.map((x) => x.grupo).sort(), ['flyer', 'video'], 'la versión 2 no se cuenta como contenido nuevo'); assert.equal(h.ajustes.length, 1); assert.equal(h.ajustes[0].nota, 'otra música');
  h = await ver(t - 20 * dia, t - 10 * dia); assert.equal(h.piezas.length + h.ajustes.length, 0);
  await eq.datos('POST', `equipo/piezas/${q.id}/papelera`, {}); assert.equal((await ver(t - dia, t + dia)).piezas.length, 1);
  const x = await pieza(c, { conMuestra: true, monto: 5000 }), y = (await ver(t - dia, t + dia)).piezas.find((z) => z.id === x.id);
  assert.equal(y.debe, 5000, 'el informe sabe que debe usar la muestra'); assert.equal(y.hay_mini_muestra, 1); assert.deepEqual(await bytes(await eq.pedir('GET', `archivo/${x.id}/mini?muestra`)), jpgMuestra);
  await falla(ver(0, t), 400); await falla(cAna.datos('GET', `equipo/clientes/${ana.id}/historial?desde=1&hasta=2`), 403);
});
test('la invitación del equipo: cada quien elige su clave y se puede quitar', async () => {
  const { token } = await eq.datos('POST', 'equipo/personas', { nombre: 'Z', correo: 'z@marea.test' }), z = persona(base);
  await falla(z.datos('POST', 'invitacion', { token, clave: 'corta' }), 400);
  await z.datos('POST', 'invitacion', { token, clave: clave + 'z' }); await falla(persona(base).datos('POST', 'invitacion', { token, clave: clave + 'y' }), 401);
  await z.datos('POST', `equipo/clientes/${ana.id}/deuda`, { pieza: null, monto: 1000 });
  await falla(z.datos('POST', 'equipo/personas', { nombre: 'Q', correo: 'q@marea.test' }), 403);
  const yo = (await eq.datos('GET', 'equipo/inicio')).personas.find((u) => u.correo === 'z@marea.test');
  await eq.datos('DELETE', 'equipo/personas/' + yo.id); await falla(z.datos('GET', 'equipo/inicio'), 401);
  await falla(persona(base).datos('POST', 'instalacion', { nombre: 'x', correo: 'x@x.co', clave }), 403);
});
test('adivinar códigos o contraseñas se bloquea', async () => {
  const x = persona(base), n = [], m = [];
  for (let i = 0; i < 12; i++) n.push((await x.pedir('POST', 'entrar/codigo', { codigo: '00000' + (i % 10) })).status);
  assert.equal(n.at(-1), 429);
  for (let i = 0; i < 10; i++) m.push((await x.pedir('POST', 'entrar/equipo', { correo: 'nadie@marea.test', clave: 'equivocada' + i })).status);
  assert.equal(m[0], 401); assert.equal(m.at(-1), 429);
});
