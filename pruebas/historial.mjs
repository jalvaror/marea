// Llena un mes de trabajo inventado, recorre el historial y descarga los informes.
// Uso: PORT=8797 MAREA_DATOS=<carpeta aparte> node pruebas/historial.mjs <carpeta de salida>
import { chromium } from 'playwright-core';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { persona } from '../scripts/cliente-http.mjs';
import { WRANGLER } from '../scripts/datos.mjs';
const dir = process.argv[2], base = 'http://localhost:' + process.env.PORT, acceso = JSON.parse(readFileSync('seed/acceso-de-prueba.json'));
if (!process.env.MAREA_DATOS) throw new Error('Usa una carpeta de datos aparte: esta prueba cambia fechas');
const eq = persona(base); await eq.datos('POST', 'entrar/equipo', acceso);
const medio = (n) => 'seed/medios/' + readdirSync('seed/medios').find((x) => x.startsWith(n + '.'));
const jpg = readFileSync(medio('foto-brasa')), b = await chromium.launch({ channel: 'msedge' });

const c = await eq.datos('POST', 'equipo/clientes', { nombre: 'Andrés Gil', cargo: 'Dueño', negocio: 'Bar El Faro' });
const n = await eq.datos('POST', `equipo/clientes/${c.id}/gente`, { nombre: 'Nico', cargo: 'Maneja las redes' });
const andres = persona(base), nico = persona(base);
await andres.datos('POST', 'entrar/codigo', { codigo: c.codigo }); await nico.datos('POST', 'entrar/codigo', { codigo: n.codigo });
const sql = [], mes = new Date(); mes.setHours(15, 0, 0, 0);
const dia = (d) => +new Date(mes.getFullYear(), mes.getMonth(), d, 15);
async function subir(id, version, f, extra = {}) {
  await eq.subir(`equipo/piezas/${id}/archivo?version=${version}&tipo=original`, medio(f));
  await eq.subir(`equipo/piezas/${id}/archivo?version=${version}&tipo=mini`, jpg, 'mini.jpg');
  await eq.datos('POST', `equipo/piezas/${id}/publicar`, { version, ...extra });
}
async function pieza(clase, nombre, nota, d, aprueba) {
  const { id } = await eq.datos('POST', 'equipo/piezas', { cliente: c.id, clase: clase === 'flyer' ? 'foto' : clase, flyer: clase === 'flyer', nombre, nota });
  await subir(id, 1, clase === 'video' ? 'reel-brasa' : 'foto-brasa');
  sql.push(`UPDATE versiones SET publicada=${dia(d)} WHERE pieza='${id}' AND version=1`);
  if (aprueba) { await andres.datos('POST', `cliente/piezas/${id}/aprobar`, {}); sql.push(`UPDATE actividad SET aprobada=${dia(d) + 7e6} WHERE pieza='${id}'`); }
  return id;
}
const hoy = new Date().getDate(), d = (x) => Math.max(1, Math.min(hoy, x));
await pieza('flyer', 'Viernes de salsa', 'Flyer para historias y grupos de WhatsApp. Anuncia la orquesta, la hora y la promo de entrada antes de las 9.', d(2), true);
await pieza('flyer', 'Cumpleaños en El Faro 🎉', 'Invita a reservar mesa para cumpleaños.', d(4), true);
await pieza('flyer', 'Promo 2x1', '', d(9), false);
const reel = await pieza('video', 'Resumen del sábado', 'Video vertical de 40 segundos con lo mejor de la noche. Termina con el llamado a reservar.', d(4), false);
await pieza('video', 'Así se hace el coctel de la casa', 'Receta corta contada por el bartender, pensada para Reels y TikTok.', d(10), true);
await pieza('foto', 'Carta de cocteles', 'Doce fotos de producto con fondo oscuro. '.repeat(9), d(11), true);
const mala = await pieza('foto', 'Se borra', '', d(11), false); await eq.datos('POST', `equipo/piezas/${mala}/papelera`, {});
await nico.datos('POST', `cliente/piezas/${reel}/cambio`, { notas: [{ segundo: 12, texto: 'Cambiar la canción' }, { segundo: 31, texto: 'El logo más grande' }] });
sql.push(`UPDATE notas SET creado=${dia(d(5))} WHERE pieza='${reel}'`);
await eq.datos('POST', `equipo/piezas/${reel}/version`, {}); await subir(reel, 2, 'reel-brasa', { cambio: 'Nueva canción desde el inicio y logo un 30 % más grande en el cierre.' });
sql.push(`UPDATE versiones SET publicada=${dia(d(7))} WHERE pieza='${reel}' AND version=2`);
await nico.datos('POST', `cliente/piezas/${reel}/aprobar`, {}); await andres.datos('POST', `cliente/piezas/${reel}/aprobar`, {});
const r = spawnSync(process.execPath, [WRANGLER, 'd1', 'execute', 'marea', '--local', '--persist-to', process.env.MAREA_DATOS, '--command', sql.join(';')], { encoding: 'utf8' });
if (r.status) throw new Error(r.stderr || r.stdout);

async function abrir(o) {
  const x = await b.newContext({ acceptDownloads: true, ...o }), p = await x.newPage();
  p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('consola', m.text(), m.location().url));
  await p.goto(base + '/#/equipo'); await p.getByLabel('Correo').fill(acceso.correo); await p.getByLabel('Contraseña').fill(acceso.clave); await p.getByRole('button', { name: 'Entrar' }).click(); await p.getByRole('heading', { name: 'Clientes' }).waitFor();
  await p.goto(base + '/#/c/' + c.id); return p;
}
const foto = async (p, nombre) => { await p.waitForTimeout(900); const ancho = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (ancho > 0) console.log(nombre, 'se sale', ancho); await p.screenshot({ path: `${dir}/${nombre}.png`, fullPage: true }); };
const bajar = async (p, boton, nombre) => { const [x] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: boton }).click()]); console.log('descargó:', x.suggestedFilename()); await x.saveAs(`${dir}/${nombre}.pdf`); };
const p = await abrir({ viewport: { width: 1440, height: 900 } });
await p.getByRole('link', { name: 'Historial' }).click(); await p.getByText('Lo que pasó').waitFor(); await foto(p, 'h1-mes');
const numeros = await p.locator('.cuentas').innerText(); console.log(numeros.replace(/\s+/g, ' '));
await bajar(p, 'Informe del mes', 'mes');
await p.locator('.cuentas button').nth(2).click(); await foto(p, 'h2-flyers'); await p.locator('.cuentas button').nth(2).click();
await p.locator('.dia:not(:disabled)').first().click(); await foto(p, 'h3-dia');
await p.getByRole('button', { name: 'Semana', exact: true }).click(); await p.getByRole('button', { name: 'Anterior' }).click(); await p.getByText('Lo que pasó').waitFor(); await foto(p, 'h4-semana'); await bajar(p, 'Informe de la semana', 'semana');
await p.getByRole('button', { name: 'Mes', exact: true }).click(); await p.getByRole('button', { name: 'Anterior' }).click(); await p.getByText('Sin movimientos').waitFor(); await foto(p, 'h5-vacio');
const m = await abrir({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await foto(m, 'h6-ficha'); await m.getByRole('link', { name: 'Historial' }).click(); await m.getByText('Lo que pasó').waitFor(); await foto(m, 'h7-movil');
await m.goto(base + '/#/c/' + c.id); await m.getByRole('button', { name: 'Subir contenido' }).click(); await m.getByRole('button', { name: 'Flyer' }).click(); await foto(m, 'h8-subir');
await b.close();
