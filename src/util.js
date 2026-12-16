export class Falla extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
export const falla = (estado, mensaje) => { throw new Falla(estado, mensaje); };

export const json = (datos, estado = 200, cabeceras = {}) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...cabeceras } });

export const ahora = () => Date.now();
export const DIA = 86400000;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const azar = (bytes = 16) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const huella = async (texto) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));

// Código de 6 cifras sin sesgo.
export function seisCifras() {
  const b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= 4294000000);
  return String(b[0] % 1000000).padStart(6, '0');
}

// 100.000 es el máximo de iteraciones que permite Cloudflare Workers.
const VUELTAS = 100000;
async function derivar(clave, sal, vueltas) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: vueltas }, base, 256));
}
export async function guardarClave(clave) {
  const sal = azar();
  return `${VUELTAS}:${sal}:${await derivar(clave, sal, VUELTAS)}`;
}
export async function revisarClave(clave, guardada) {
  // Si el correo no existe se hace el mismo trabajo, para no revelar qué correos hay.
  const [v, sal, esperada] = (guardada || `${VUELTAS}:relleno:${'0'.repeat(64)}`).split(':');
  const real = await derivar(clave, sal, Number(v));
  let distinto = real.length ^ esperada.length;
  for (let i = 0; i < real.length; i++) distinto |= real.charCodeAt(i) ^ esperada.charCodeAt(i);
  return distinto === 0 && !!guardada;
}

export function texto(valor, campo, max = 120, obligatorio = true) {
  const t = typeof valor === 'string' ? valor.trim() : '';
  if (!t && obligatorio) falla(400, `Falta ${campo}`);
  if (t.length > max) falla(400, `${campo} es demasiado largo`);
  return t;
}
export function monto(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0 || n > 1e9) falla(400, 'Escribe un valor en pesos mayor que cero');
  return n;
}
export const pesos = (n) => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');

// Solo se confía en tipos conocidos; lo demás se trata como documento para descargar.
const TIPOS = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif',
  pdf: 'application/pdf',
};
export const tipoDe = (nombre) => TIPOS[nombre.split('.').pop().toLowerCase()] || 'application/octet-stream';
export const claseDe = (tipo) => (tipo.startsWith('video/') ? 'video' : tipo.startsWith('image/') ? 'foto' : 'documento');

// "una foto nueva", "un flyer"... según cómo se cuenta la pieza.
export const unaPieza = (p, nuevo = false) => (!p.flyer && p.clase === 'foto' ? 'una foto' + (nuevo ? ' nueva' : '') : `un ${p.flyer ? 'flyer' : p.clase}` + (nuevo ? ' nuevo' : ''));

export async function cuerpo(pedido) {
  if (Number(pedido.headers.get('content-length') || 0) > 100000) falla(413, 'Demasiados datos');
  try {
    const d = await pedido.json();
    if (d && typeof d === 'object' && !Array.isArray(d)) return d;
  } catch {}
  return falla(400, 'Datos no válidos');
}

export const avisar = (env, para, tipo, titulo, textoAviso = '', cliente = null, pieza = null) =>
  env.DB.prepare('INSERT INTO avisos (para,tipo,titulo,texto,cliente,pieza,creado) VALUES (?,?,?,?,?,?,?)').bind(para, tipo, titulo, textoAviso, cliente, pieza, ahora());
// Un aviso por cada persona del negocio. `pref` respeta lo que cada una eligió; `salvo` omite a quien hizo la acción.
export const avisarNegocio = (env, cliente, tipo, titulo, textoAviso = '', pieza = null, { pref = '1', salvo = '' } = {}) =>
  env.DB.prepare(`INSERT INTO avisos (para,tipo,titulo,texto,cliente,pieza,creado) SELECT id,?,?,?,cliente,?,? FROM personas WHERE cliente = ? AND activo = 1 AND id != ? AND ${pref}`)
    .bind(tipo, titulo, textoAviso, pieza, ahora(), cliente, salvo);
export const marcar = (env, campo, pieza, version, persona) =>
  env.DB.prepare(`INSERT INTO actividad (pieza,version,persona,${campo}) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET ${campo} = excluded.${campo} WHERE ${campo} IS NULL`).bind(pieza, version, persona, ahora());
export const anotar = (env, quien, accion, detalle = '') =>
  env.DB.prepare('INSERT INTO registro (quien,accion,detalle,creado) VALUES (?,?,?,?)').bind(quien, accion, detalle, ahora());
