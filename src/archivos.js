import { azar, avisar, marcar, claseDe, falla, json, texto, tipoDe } from './util.js';

// ---- Bodega. En la etapa 2 estas tres funciones pasan a hablar con Google Drive.
const bodega = {
  guardar: (env, llave, datos, tipo) => env.BODEGA.put(llave, datos, { httpMetadata: { contentType: tipo } }),
  leer: (env, llave, opciones) => env.BODEGA.get(llave, opciones),
  mirar: (env, llave) => env.BODEGA.head(llave),
};

const MAXIMO = 5 * 1024 ** 3;

// Guarda lo que llega sin tocar un solo byte.
export async function recibir(env, pedido, prefijo, max = MAXIMO) {
  const peso = Number(pedido.headers.get('content-length'));
  if (!pedido.body || !peso) falla(400, 'El archivo está vacío');
  if (peso > max) falla(413, 'El archivo es demasiado pesado');
  let nombre;
  try { nombre = decodeURIComponent(pedido.headers.get('x-nombre') || ''); } catch { falla(400, 'Nombre no válido'); }
  nombre = texto(nombre, 'el nombre del archivo', 200).replace(/[\\/\u0000-\u001f]/g, '_');
  const tipo = tipoDe(nombre);
  const llave = `${prefijo}/${azar()}`;
  const o = await bodega.guardar(env, llave, pedido.body, tipo);
  return { llave, nombre, tipo, peso: o.size, huella: o.etag };
}

function rango(cabecera, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(cabecera || '');
  if (!m || (!m[1] && !m[2])) return null;
  let desde = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  let hasta = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  return desde > hasta || desde >= total ? false : { desde, hasta };
}

export async function entregar(env, pedido, llave, { tipo, nombre, descargar = false }) {
  const info = llave && (await bodega.mirar(env, llave));
  if (!info) falla(404, 'No encontramos ese archivo');
  const ver = !descargar && /^(video|image)\//.test(tipo);
  const seguro = nombre.replace(/["\\\r\n]/g, '_');
  const c = new Headers({
    'content-type': ver ? tipo : descargar ? tipo : 'application/octet-stream',
    'content-disposition': `${ver ? 'inline' : 'attachment'}; filename="${seguro.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(seguro).replace(/['()*]/g, (x) => '%' + x.charCodeAt(0).toString(16))}`,
    'accept-ranges': 'bytes', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin',
  });
  const r = rango(pedido.headers.get('range'), info.size);
  if (r === false) { c.set('content-range', `bytes */${info.size}`); return new Response(null, { status: 416, headers: c }); }
  const largo = r ? r.hasta - r.desde + 1 : info.size;
  c.set('content-length', String(largo));
  if (r) c.set('content-range', `bytes ${r.desde}-${r.hasta}/${info.size}`);
  if (pedido.method === 'HEAD') return new Response(null, { status: r ? 206 : 200, headers: c });
  const o = await bodega.leer(env, llave, r ? { range: { offset: r.desde, length: largo } } : undefined);
  return new Response(o.body, { status: r ? 206 : 200, headers: c });
}

// ---- La regla central: si hay deuda abierta por la pieza o por todo, está bloqueada.
export const DEUDA = `(SELECT d.monto FROM deudas d WHERE d.cliente = p.cliente AND d.pagada IS NULL AND (d.pieza = p.id OR d.pieza IS NULL) ORDER BY d.pieza IS NULL LIMIT 1)`;

export async function archivoDePieza({ env, pedido, yo, partes }) {
  const [, , id, modo] = partes;
  const p = await env.DB.prepare(
    `SELECT p.id, p.cliente, p.nombre, p.papelera, ${DEUDA} AS debe, v.* FROM piezas p JOIN versiones v ON v.pieza = p.id AND v.version = p.version WHERE p.id = ?`
  ).bind(id).first();
  const esCliente = yo.tipo === 'cliente';
  // Mismo mensaje si no existe o si es de otro cliente.
  if (!p || (esCliente && (p.cliente !== yo.cliente || p.papelera || !p.publicada))) falla(404, 'No encontramos ese archivo');
  const bloqueada = esCliente ? p.debe != null : new URL(pedido.url).searchParams.has('muestra');
  if (modo === 'mini') return entregar(env, pedido, bloqueada ? p.mini_muestra : p.mini, { tipo: 'image/jpeg', nombre: 'miniatura.jpg' });
  if (modo === 'ver') return entregar(env, pedido, bloqueada ? p.muestra : p.original, { tipo: bloqueada ? p.muestra_tipo || '' : p.tipo, nombre: bloqueada ? 'muestra' : p.archivo });
  if (modo !== 'descargar') falla(404, 'No existe');
  if (bloqueada) falla(402, 'Para descargarlo falta el pago. Comunícate con el equipo de Marea.');
  if (esCliente && pedido.method === 'GET' && !pedido.headers.get('range')) {
    const r = await marcar(env, 'descargada', p.id, p.version, yo.id).run();
    if (r.meta.changes) await avisar(env, 'equipo', 'descargo', `${yo.nombre} de ${yo.negocio} descargó un archivo`, p.nombre, yo.cliente, p.id).run();
  }
  return entregar(env, pedido, p.original, { tipo: p.tipo, nombre: p.archivo, descargar: true });
}

const CAMPOS = { original: 'original', muestra: 'muestra', mini: 'mini', mini_muestra: 'mini_muestra' };
export async function subirAPieza({ env, pedido, url, partes }) {
  const id = partes[3], que = CAMPOS[url.searchParams.get('tipo')];
  if (!que) falla(400, 'Tipo de archivo no válido');
  const v = await env.DB.prepare('SELECT v.*, p.cliente FROM versiones v JOIN piezas p ON p.id = v.pieza WHERE v.pieza = ? AND v.version = ?').bind(id, Number(url.searchParams.get('version'))).first();
  if (!v) falla(404, 'No encontramos esa versión');
  if (v.publicada && (que === 'original' || que === 'mini')) falla(409, 'Esta versión ya se envió. Sube una nueva.');
  const a = await recibir(env, pedido, `clientes/${v.cliente}/${id}`, que.startsWith('mini') ? 2e6 : undefined);
  if (que.startsWith('mini') && a.tipo !== 'image/jpeg') falla(400, 'La miniatura debe ser JPG');
  const otra = que === 'original' ? v.muestra_huella : que === 'muestra' ? v.original_huella : null;
  if (otra && otra === a.huella) falla(409, 'La muestra es el mismo archivo que el original. Elige la que tiene marca de agua.');
  if (que === 'muestra' && v.tipo && claseDe(v.tipo) !== claseDe(a.tipo)) falla(409, 'La muestra debe ser del mismo tipo que el original');
  if (que === 'original') {
    await env.DB.batch([
      env.DB.prepare('UPDATE versiones SET original = ?, original_huella = ?, archivo = ?, tipo = ?, peso = ? WHERE pieza = ? AND version = ?').bind(a.llave, a.huella, a.nombre, a.tipo, a.peso, id, v.version),
      env.DB.prepare('UPDATE piezas SET clase = ? WHERE id = ?').bind(claseDe(a.tipo), id),
    ]);
  } else if (que === 'muestra') {
    await env.DB.prepare('UPDATE versiones SET muestra = ?, muestra_huella = ?, muestra_tipo = ? WHERE pieza = ? AND version = ?').bind(a.llave, a.huella, a.tipo, id, v.version).run();
  } else {
    await env.DB.prepare(`UPDATE versiones SET ${que} = ? WHERE pieza = ? AND version = ?`).bind(a.llave, id, v.version).run();
  }
  return json({ bien: true, huella: a.huella, peso: a.peso }, 201);
}

export async function fotoDeCliente({ env, pedido, yo, partes }) {
  const id = partes[2];
  const c = await env.DB.prepare('SELECT c.id, coalesce(p.foto, c.foto) AS foto FROM clientes c LEFT JOIN personas p ON p.cliente = c.id AND p.id = ?1 WHERE c.id = ?1 OR p.id = ?1').bind(id).first();
  if (!c || (yo.tipo === 'cliente' && yo.cliente !== c.id)) falla(404, 'No encontramos esa foto');
  const tipo = c?.foto && (await bodega.mirar(env, c.foto))?.httpMetadata?.contentType;
  return entregar(env, pedido, c?.foto, { tipo: tipo || '', nombre: 'foto' });
}
export async function cambiarFoto(env, pedido, cliente, persona) {
  const a = await recibir(env, pedido, `clientes/${cliente}/foto`, 1e7);
  if (!a.tipo.startsWith('image/')) falla(400, 'Elige una foto');
  await env.DB.prepare(`UPDATE ${persona ? 'personas' : 'clientes'} SET foto = ? WHERE id = ?`).bind(a.llave, persona || cliente).run();
  return json({ bien: true });
}

export async function archivoRecibido({ env, pedido, yo, partes }) {
  const r = await env.DB.prepare('SELECT * FROM recibidos WHERE id = ?').bind(partes[2]).first();
  if (!r || (yo.tipo === 'cliente' && r.cliente !== yo.cliente)) falla(404, 'No encontramos ese archivo');
  return entregar(env, pedido, r.llave, { tipo: r.tipo, nombre: r.nombre, descargar: partes[3] === 'descargar' });
}
