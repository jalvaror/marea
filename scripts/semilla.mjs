// npm run semilla: llena Marea con clientes de prueba. Solo funciona con la base vacía y en este computador.
import { readdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright-core';
import { crearMedios } from './medios.mjs';
import { persona } from './cliente-http.mjs';
const base = `http://localhost:${process.env.PORT || 8787}`, eq = persona(base);
if (!(await eq.datos('GET', 'instalacion')).libre) { console.log('Marea ya tiene datos. No se cambió nada.'); process.exit(0); }
await crearMedios();
const medio = (n) => 'seed/medios/' + readdirSync('seed/medios').find((x) => x.startsWith(n + '.'));
const b = await chromium.launch({ channel: 'msedge' }), pag = await b.newPage();
await pag.goto(base);
async function mini(ruta) {
  await pag.setContent('<input type=file>'); await pag.setInputFiles('input', ruta);
  const d = await pag.evaluate(async () => { const { miniatura } = await import('/base.js'); const m = await miniatura(document.querySelector('input').files[0]); const u = new Uint8Array(await m.arrayBuffer()); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); });
  return Buffer.from(d, 'base64');
}
const acceso = { aviso: 'Usuario inventado, solo para pruebas en este computador.', correo: 'prueba@marea.test', clave: randomBytes(9).toString('base64url') };
await eq.datos('POST', 'instalacion', { nombre: 'Álvaro', correo: acceso.correo, clave: acceso.clave });
const nuevo = async (nombre, negocio, cargo) => ({ nombre, ...(await eq.datos('POST', 'equipo/clientes', { nombre, negocio, cargo, pago: true })) });
async function pieza(c, clase, nombre, n, { muestra, monto, nota = '' } = {}) {
  const { id, version } = await eq.datos('POST', 'equipo/piezas', { cliente: c.id, clase, nombre, nota });
  const poner = (tipo, f, como) => eq.subir(`equipo/piezas/${id}/archivo?version=${version}&tipo=${tipo}`, f, como);
  await poner('original', medio(n)); if (clase !== 'documento') await poner('mini', await mini(medio(n)), 'mini.jpg');
  if (muestra) { await poner('muestra', medio(n + '-muestra')); await poner('mini_muestra', await mini(medio(n + '-muestra')), 'mini.jpg'); }
  await eq.datos('POST', `equipo/piezas/${id}/publicar`, { version, monto });
  return id;
}
const camila = await nuevo('Camila Torres', 'Café Montaña', 'Dueña'), andres = await nuevo('Andrés Gil', 'La Brasa', 'Dueño'); await nuevo('Valentina Ruiz', 'Flores Nativa');
await pieza(camila, 'foto', 'Terraza en la tarde', 'foto-cafe-2');
await pieza(camila, 'foto', 'Capuchino de la casa', 'foto-cafe-1');
const reel = await pieza(camila, 'video', 'Reel de lanzamiento', 'reel-cafe', { nota: 'Revisa la música y cuéntanos.' });
await eq.datos('POST', `equipo/clientes/${andres.id}/gente`, { nombre: 'Nico', cargo: 'Maneja las redes' });
await pieza(andres, 'documento', 'Menú nuevo', 'menu'); await pieza(andres, 'foto', 'Plato del día', 'foto-brasa');
await pieza(andres, 'video', 'Promo de parrilla', 'reel-brasa', { muestra: true, monto: 70000 });
await eq.datos('POST', `equipo/clientes/${camila.id}/pedido`, { texto: 'Las fotos del local' });
const cam = persona(base); await cam.datos('POST', 'entrar/codigo', { codigo: camila.codigo });
await cam.datos('POST', `cliente/piezas/${reel}/vista`, {});
await cam.datos('POST', `cliente/piezas/${reel}/cambio`, { notas: [{ segundo: 4, texto: 'La música más suave' }, { segundo: 9, texto: 'El logo un poco más grande' }] });
await b.close();
writeFileSync('seed/acceso-de-prueba.json', JSON.stringify(acceso, null, 2));
console.log('Listo. El usuario de prueba quedó en seed/acceso-de-prueba.json');
