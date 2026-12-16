// Recorre las pantallas con Edge y guarda capturas. Uso: node pruebas/recorrido.mjs <carpeta>
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { persona } from '../scripts/cliente-http.mjs';
const dir = process.argv[2], base = 'http://localhost:' + (process.env.PORT || 8787), acceso = JSON.parse(readFileSync('seed/acceso-de-prueba.json'));
const eq = persona(base); await eq.datos('POST', 'entrar/equipo', acceso);
const ini = await eq.datos('GET', 'equipo/inicio'), busca = (n) => ini.clientes.find((c) => c.nombre.startsWith(n));
const codigo = async (n) => { const c = ini.clientes.find((x) => x.gente.includes(n)), g = (await eq.datos('GET', 'equipo/clientes/' + c.id)).gente.find((x) => x.nombre.startsWith(n)); return (await eq.datos('POST', `equipo/gente/${g.id}/codigo`, {})).codigo; };
const b = await chromium.launch({ channel: 'msedge' });
const celular = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
async function abrir(o) {
  const c = await b.newContext(o), p = await c.newPage();
  p.on('pageerror', (e) => console.log('ERROR', e.message)); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('consola', m.text(), m.location().url));
  return p;
}
const foto = async (p, n) => {
  await p.waitForTimeout(900);
  const mal = await p.evaluate(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth) r.push('se sale a lo ancho ' + document.documentElement.scrollWidth); for (const e of document.querySelectorAll('button,a,input:not(.oculto),select')) { const c = e.getBoundingClientRect(); if (c.width && (c.height < 43.5 || c.width < 43.5)) r.push(`chico ${Math.round(c.width)}x${Math.round(c.height)} ${e.textContent.slice(0, 20)}`); } return r; });
  if (mal.length) console.log(n, mal.join(' | '));
  await p.screenshot({ path: `${dir}/${n}.png`, fullPage: /-larga/.test(n) });
};
const tocar = (p, t) => p.getByRole('button', { name: t }).first().click();
const entrar = async (n) => { const p = await abrir(celular); await p.goto(base); if (n === 'Camila') await foto(p, 'c1-acceso'); await p.getByLabel('Código de 6').fill(await codigo(n)); await tocar(p, 'Entrar'); await p.getByText('¿Te avisamos').waitFor(); if (n === 'Camila') await foto(p, 'c2-avisos'); await tocar(p, 'Ahora no'); return p; };

const c = await entrar('Camila'); await foto(c, 'c3-inicio');
await c.getByText('Capuchino de la casa').click(); await foto(c, 'c4-foto');
const [baja] = await Promise.all([c.waitForEvent('download'), tocar(c, /Descargar foto/)]); console.log('descarga', baja.suggestedFilename()); await foto(c, 'c5-bajada');
await tocar(c, 'Aprobar'); await c.getByText('Aprobado. Ya').waitFor(); await foto(c, 'c6-aprobada');
await c.goto(base + '/#/enviar'); await c.locator('input[type=file]').setInputFiles(['seed/medios/foto-cafe-1.jpg', 'seed/medios/foto-brasa.jpg']); await foto(c, 'c7-enviar'); await tocar(c, 'Enviar 2 archivos'); await c.getByText('Ya los recibimos').waitFor(); await foto(c, 'c8-enviado');
await c.goto(base + '/#/ajustes'); await foto(c, 'c9-ajustes'); await c.goto(base + '/#/prioridad'); await foto(c, 'c10-prioridad');

const j = await entrar('Andrés'); await foto(j, 'd1-inicio');
await j.locator('.destacada').click(); await foto(j, 'd2-video');
console.log('video', await j.evaluate(() => { const v = document.querySelector('video'); return [v.duration, v.videoWidth, v.error?.message]; }));
await tocar(j, /Descargar por/); await foto(j, 'd3-pagar'); await tocar(j, 'Hablar con el equipo'); await j.getByText('Ya le avisamos').waitFor(); await foto(j, 'd4-avisado'); await tocar(j, 'Cerrar');
await j.getByText('Quiero un cambio').click(); await j.locator('video').waitFor(); await j.waitForTimeout(800);
await j.getByLabel('Segundo del video').fill('7'); await j.locator('#cambio').fill('La letra más grande'); await foto(j, 'd5-cambio'); await tocar(j, 'Guardar nota');
await j.getByLabel('Segundo del video').fill('3'); await j.locator('#cambio').fill('Quitar esta parte'); await foto(j, 'd6-cambio'); await tocar(j, 'Enviar al equipo'); await j.getByText('Ya recibimos').waitFor(); await foto(j, 'd7-listo');
await j.goto(base + '/#/ajustes'); await foto(j, 'd8-ajustes');

const e = await abrir({ viewport: { width: 1440, height: 900 } }); await e.goto(base + '/#/equipo'); await foto(e, 'e0-entrar');
await e.getByLabel('Correo').fill(acceso.correo); await e.getByLabel('Contraseña').fill(acceso.clave); await tocar(e, 'Entrar'); await foto(e, 'e1-clientes-larga');
await e.getByText('Ver el cambio').click(); await foto(e, 'e2-cambio'); await e.locator('.notita').nth(1).click(); await e.waitForTimeout(500); console.log('salta al segundo', await e.evaluate(() => document.querySelector('video').currentTime));
await e.goto(base + '/#/c/' + busca('La Brasa').id); await foto(e, 'e3-debe-larga');
await e.getByRole('button', { name: 'Ya pagó' }).first().click(); await foto(e, 'e4-confirmar'); await tocar(e, 'Todavía no');
await e.goto(base + '/#/c/' + busca('Flores').id); await e.waitForTimeout(600); await e.getByRole('switch').click(); await e.locator('.hoja').getByRole('button', { name: 'Todo', exact: true }).click(); await e.getByLabel('Valor en pesos').pressSequentially('70000'); await foto(e, 'e5-cobrar'); await tocar(e, 'Cancelar');
await tocar(e, 'Subir contenido'); await e.getByLabel('Nombre', { exact: true }).fill('Promo de diciembre'); await e.getByLabel('Elegir el original').setInputFiles('seed/medios/reel-brasa.mp4'); await e.locator('.hoja').getByRole('switch').click(); await e.getByLabel('Valor en pesos').fill('50000'); await e.getByLabel('Elegir la muestra').setInputFiles('seed/medios/reel-brasa-muestra.mp4'); await foto(e, 'e6-subir'); await tocar(e, 'Enviar al cliente'); await e.locator('.hoja').waitFor({ state: 'detached', timeout: 30000 }); await foto(e, 'e7-subido');
await e.goto(base + '/#/archivos'); await foto(e, 'e8-archivos'); await e.getByText('La Brasa').click(); await e.waitForTimeout(500); await e.getByText('Videos').click(); await foto(e, 'e9-carpeta');
await e.goto(base + '/#/equipo'); await foto(e, 'e10-equipo'); await tocar(e, /Avisos/); await foto(e, 'e11-avisos');

const m = await abrir({ ...celular, storageState: await e.context().storageState() }); await m.goto(base); await foto(m, 'm1-clientes'); await m.locator('.cli').first().click(); await foto(m, 'm2-ficha-larga'); await m.getByText('Reel de lanzamiento').or(m.getByText('Promo de parrilla')).first().click(); await foto(m, 'm3-pieza-larga');
await m.goto(base + '/#/'); await tocar(m, 'Nuevo'); await m.getByLabel('Quién aprueba').fill('Laura Peña'); await m.getByLabel('Negocio').fill('Estudio Luz'); await foto(m, 'm4-nuevo'); await tocar(m, 'Crear y generar'); await m.getByText('Código de Laura').waitFor(); await foto(m, 'm5-codigo');

// Dueño y encargado a la vez
const jr = await entrar('Nico'); await jr.goto(base + '/#/'); await jr.getByText('Plato del día').click(); await tocar(jr, 'Aprobar'); await jr.getByText('Ya aprobaste. Falta Andrés Gil.').waitFor(); await foto(jr, 'g1-junior');
await j.goto(base + '/#/'); await j.getByText('Nico aprobó una foto').waitFor({ timeout: 20000 }); await foto(j, 'g2-aviso'); await j.getByText('Plato del día').last().click(); await j.getByText('Falta su aprobación').waitFor(); await foto(j, 'g3-jose');
await tocar(j, 'Aprobar'); await jr.getByText('Aprobado por Andrés Gil.').or(jr.getByText('Aprobado. Ya le')).first().waitFor({ timeout: 20000 }); await foto(jr, 'g4-aprobado'); await jr.goto(base + '/#/'); await jr.getByText('Promo de parrilla').first().click(); await foto(jr, 'g5-cambio-larga');
await e.goto(base + '/#/c/' + busca('La Brasa').id); await e.keyboard.press('Escape'); await e.waitForTimeout(8000); await foto(e, 'g6-personas'); await e.getByRole('link', { name: /Plato del día/ }).click(); await foto(e, 'g7-quien'); await e.goto(base + '/#/c/' + busca('La Brasa').id); await tocar(e, 'Agregar persona'); await e.locator('.hoja').getByLabel('Nombre').fill('Sara'); await foto(e, 'g8-agregar'); await tocar(e, 'Crear y generar'); await e.getByText('Código de Sara').waitFor(); await foto(e, 'g9-codigo'); await tocar(e, 'Listo'); console.log('dueño y encargado bien');
// Versión nueva, papelera, carpetas e invitación
await e.goto(base + '/#/c/' + busca('La Brasa').id); await e.getByText('Promo de parrilla').last().click(); await tocar(e, 'Subir nueva versión');
await e.getByLabel('Elegir el original').setInputFiles('seed/medios/reel-cafe.mp4'); await tocar(e, 'Enviar al cliente'); await e.getByText('Falta la muestra').waitFor(); await foto(e, 'f1-falta');
await e.getByLabel('Elegir la muestra').setInputFiles('seed/medios/reel-brasa-muestra.mp4'); await tocar(e, 'Enviar al cliente'); await e.getByText('versión 2').waitFor({ timeout: 30000 }); await foto(e, 'f2-version');
await j.goto(base + '/#/'); await j.getByText('Ya está la nueva versión').waitFor({ timeout: 20000 }); await foto(j, 'f3-llega'); console.log('llegó la versión nueva al cliente');
await e.goto(base + '/#/c/' + busca('La Brasa').id); await e.getByRole('button', { name: 'Ya pagó' }).first().click(); await tocar(e, 'Sí, ya pagó'); await e.getByText('Está al día').waitFor();
await j.locator('.destacada').click(); await j.getByRole('button', { name: /Descargar video/ }).waitFor({ timeout: 20000 }); await foto(j, 'f4-liberado'); const [d2] = await Promise.all([j.waitForEvent('download'), tocar(j, /Descargar video/)]); console.log('al pagar se libera', d2.suggestedFilename(), readFileSync(await d2.path()).equals(readFileSync('seed/medios/reel-cafe.mp4')));
await e.goto(base + '/#/archivos'); await e.getByText('La Brasa').click(); await tocar(e, 'Nueva carpeta'); await e.locator('.hoja').getByLabel('Nombre').fill('Campaña enero'); await e.getByRole('button', { name: 'Crear', exact: true }).click(); await e.getByText('Campaña enero').waitFor();
await e.getByText('Fotos').click(); await tocar(e, 'Mover Plato'); await e.getByLabel('¿A qué carpeta?').selectOption({ label: 'Campaña enero' }); await e.getByRole('button', { name: 'Mover', exact: true }).click(); await e.getByText('Esta carpeta está vacía').waitFor();
await e.getByRole('link', { name: 'La Brasa' }).click(); await e.getByText('Campaña enero').click(); await e.getByText('Plato del día').click(); await e.getByText('no ha pedido cambios').waitFor(); await tocar(e, 'Borrar'); await tocar(e, 'Enviar a la papelera'); await e.getByText('Pedirle algo').waitFor();
await e.goto(base + '/#/archivos'); await e.getByText('La Brasa').click(); await tocar(e, /Papelera/); await foto(e, 'f5-papelera'); await tocar(e, 'Restaurar'); await e.getByText('Restaurar').waitFor({ state: 'detached' }); console.log('papelera bien');
await e.goto(base + '/#/equipo'); await tocar(e, 'Invitar a alguien'); await e.locator('.hoja').getByLabel('Nombre').fill('Persona de prueba'); await e.locator('.hoja').getByLabel('Correo').fill('persona@marea.test'); await tocar(e, 'Crear enlace'); const enlace = await e.locator('.hoja .nota').textContent(); await foto(e, 'f6-enlace');
const z = await abrir(celular); await z.goto(enlace); await z.getByLabel('Contraseña').fill('otra-' + acceso.clave); await foto(z, 'f7-clave'); await tocar(z, 'Guardar y entrar'); await z.getByRole('heading', { name: 'Clientes' }).waitFor(); console.log('invitación bien');
await e.goto(base + '/#/'); await tocar(e, /Avisos/); await foto(e, 'f8-avisos');
await b.close();
