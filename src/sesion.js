import { ahora, azar, cuerpo, DIA, falla, guardarClave, huella, json, revisarClave, texto, avisar, anotar } from './util.js';

const GALLETA = 'marea_sesion';
const DURA = { cliente: 365 * DIA, equipo: 30 * DIA };

const galleta = (url, valor, segundos) =>
  `${GALLETA}=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${url.protocol === 'https:' ? '; Secure' : ''}`;

function leerToken(pedido) {
  const m = (pedido.headers.get('cookie') || '').match(new RegExp(`(?:^|; )${GALLETA}=([a-f0-9]{64})(?:;|$)`));
  return m && m[1];
}

async function abrir(env, url, tipo, dueno) {
  const token = azar(32);
  await env.DB.prepare('INSERT INTO sesiones VALUES (?,?,?,?,?)').bind(await huella(token), tipo, dueno, ahora() + DURA[tipo], ahora()).run();
  return galleta(url, token, DURA[tipo] / 1000);
}

export async function quienEs(env, pedido) {
  const token = leerToken(pedido);
  if (!token) return null;
  const s = await env.DB.prepare('SELECT tipo, dueno FROM sesiones WHERE token = ? AND vence > ?').bind(await huella(token), ahora()).first();
  if (!s) return null;
  if (s.tipo === 'cliente') {
    const c = await env.DB.prepare('SELECT p.*, coalesce(p.foto, c.foto) AS foto, c.negocio FROM personas p JOIN clientes c ON c.id = p.cliente WHERE p.id = ? AND p.activo = 1 AND c.activo = 1').bind(s.dueno).first();
    return c && { ...c, tipo: 'cliente' }; // id = la persona, cliente = su negocio
  }
  const u = await env.DB.prepare('SELECT id, nombre, correo, rol, visto FROM usuarios WHERE id = ?').bind(s.dueno).first();
  return u && { tipo: 'equipo', ...u };
}

// Se cuenta el intento ANTES de revisar: así no sirve mandar muchos a la vez.
async function contar(env, llave, max, minutos) {
  const t = ahora();
  const r = await env.DB.prepare(
    `INSERT INTO intentos VALUES (?1, 1, ?2) ON CONFLICT(llave) DO UPDATE SET
     n = CASE WHEN hasta < ?3 THEN 1 ELSE n + 1 END, hasta = CASE WHEN hasta < ?3 THEN ?2 ELSE hasta END RETURNING n`
  ).bind(llave, t + minutos * 60000, t).first();
  if (r.n > max) falla(429, `Demasiados intentos. Espera ${minutos} minutos.`);
}
const perdonar = (env, llave) => env.DB.prepare('DELETE FROM intentos WHERE llave = ?').bind(llave).run();
const ipDe = (pedido) => pedido.headers.get('cf-connecting-ip') || 'local';

export async function entrarConCodigo({ env, pedido, url }) {
  const { codigo } = await cuerpo(pedido);
  const limpio = String(codigo || '').replace(/\D/g, '');
  const llave = 'codigo:' + ipDe(pedido);
  await contar(env, llave, 8, 15);
  await contar(env, 'codigo:todos', 300, 60);
  if (limpio.length !== 6) falla(400, 'El código tiene 6 números');
  // Borrar y leer en un solo paso: el código sirve una única vez.
  const c = await env.DB.prepare(
    'DELETE FROM codigos WHERE codigo = ? AND vence > ? AND persona IN (SELECT p.id FROM personas p JOIN clientes c ON c.id = p.cliente WHERE p.activo = 1 AND c.activo = 1) RETURNING persona'
  ).bind(limpio, ahora()).first();
  if (!c) falla(401, 'Ese código no sirve o ya venció. Pídele uno nuevo al equipo.');
  await perdonar(env, llave);
  const cli = await env.DB.prepare('SELECT p.nombre, p.entro, p.cliente, c.negocio FROM personas p JOIN clientes c ON c.id = p.cliente WHERE p.id = ?').bind(c.persona).first();
  await env.DB.batch([
    env.DB.prepare('UPDATE personas SET entro = ? WHERE id = ?').bind(ahora(), c.persona),
    avisar(env, 'equipo', 'entro', `${cli.nombre} de ${cli.negocio} entró a Marea`, cli.entro ? 'Conectó otro dispositivo' : 'Ya puede ver su contenido', cli.cliente),
  ]);
  return json({ bien: true }, 200, { 'set-cookie': await abrir(env, url, 'cliente', c.persona) });
}

export async function entrarEquipo({ env, pedido, url }) {
  const d = await cuerpo(pedido);
  const correo = texto(d.correo, 'el correo').toLowerCase();
  const clave = texto(d.clave, 'la contraseña', 200);
  const porCorreo = 'clave:' + correo;
  await contar(env, 'clave-ip:' + ipDe(pedido), 30, 15);
  await contar(env, porCorreo, 8, 15);
  const u = await env.DB.prepare('SELECT id, clave FROM usuarios WHERE correo = ?').bind(correo).first();
  if (!(await revisarClave(clave, u?.clave))) falla(401, 'Correo o contraseña incorrectos');
  await perdonar(env, porCorreo);
  return json({ bien: true }, 200, { 'set-cookie': await abrir(env, url, 'equipo', u.id) });
}

function claveNueva(valor) {
  const clave = typeof valor === 'string' ? valor : '';
  if (clave.length < 10) falla(400, 'La contraseña debe tener al menos 10 letras o números');
  if (clave.length > 200) falla(400, 'La contraseña es demasiado larga');
  return clave;
}
export function correoValido(valor) {
  const correo = texto(valor, 'el correo').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) falla(400, 'Ese correo no parece válido');
  return correo;
}

// Primera vez: crea al administrador. Fuera de este computador exige la llave secreta.
export async function instalacion({ env, pedido, url }) {
  const hay = await env.DB.prepare('SELECT 1 FROM usuarios LIMIT 1').first();
  if (pedido.method === 'GET') return json({ libre: !hay });
  if (hay) falla(403, 'Marea ya tiene administrador');
  const d = await cuerpo(pedido);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!local && (!env.LLAVE_INSTALACION || d.llave !== env.LLAVE_INSTALACION)) falla(403, 'Falta la llave de instalación');
  const id = azar();
  const datos = [id, texto(d.nombre, 'el nombre'), correoValido(d.correo), await guardarClave(claveNueva(d.clave)), ahora()];
  const r = await env.DB.prepare("INSERT INTO usuarios (id,nombre,correo,rol,clave,creado) SELECT ?,?,?,'admin',?,? WHERE NOT EXISTS (SELECT 1 FROM usuarios)").bind(...datos).run();
  if (!r.meta.changes) falla(403, 'Marea ya tiene administrador');
  return json({ bien: true }, 201, { 'set-cookie': await abrir(env, url, 'equipo', id) });
}

export async function aceptarInvitacion({ env, pedido, url }) {
  const d = await cuerpo(pedido);
  await contar(env, 'invitacion:' + ipDe(pedido), 20, 15);
  const clave = await guardarClave(claveNueva(d.clave));
  const u = await env.DB.prepare('UPDATE usuarios SET clave = ?, invitacion = NULL WHERE invitacion = ? AND invitacion_vence > ? RETURNING id, nombre')
    .bind(clave, await huella(String(d.token || '')), ahora()).first();
  if (!u) falla(401, 'Esta invitación ya se usó o venció');
  await env.DB.batch([env.DB.prepare('DELETE FROM sesiones WHERE dueno = ?').bind(u.id), anotar(env, u.id, 'eligió contraseña')]);
  return json({ bien: true }, 200, { 'set-cookie': await abrir(env, url, 'equipo', u.id) });
}

export async function salir({ env, pedido, url }) {
  const token = leerToken(pedido);
  if (token) await env.DB.prepare('DELETE FROM sesiones WHERE token = ?').bind(await huella(token)).run();
  return json({ bien: true }, 200, { 'set-cookie': galleta(url, '', 0) });
}
