import { ahora, avisar, avisarNegocio, azar, cuerpo, falla, json, marcar, pesos, texto, unaPieza } from './util.js';
import { cambiarFoto, DEUDA, recibir } from './archivos.js';

// En todo este archivo: yo.id es la persona y yo.cliente su negocio. El contenido siempre se busca por negocio.
const PIEZAS = `SELECT p.id, p.nombre, p.nota, p.clase, p.flyer, CASE WHEN p.flyer THEN 'flyer' ELSE p.clase END AS grupo, v.nota AS cambio, p.version, p.estado, a.vista, v.publicada, ${DEUDA} AS debe,
  v.tipo, v.peso, v.muestra IS NOT NULL AS hay_muestra, v.mini IS NOT NULL AS hay_mini, v.mini_muestra IS NOT NULL AS hay_mini_muestra
  FROM piezas p JOIN versiones v ON v.pieza = p.id AND v.version = p.version
  LEFT JOIN actividad a ON a.pieza = p.id AND a.version = p.version AND a.persona = ?
  WHERE p.cliente = ? AND p.papelera IS NULL AND v.publicada IS NOT NULL`;

const paraCliente = (p) => {
  const bloqueada = p.debe != null;
  return {
    id: p.id, nombre: p.nombre, nota: p.nota, cambio: p.cambio, clase: p.clase, grupo: p.grupo, version: p.version, estado: p.estado, nueva: !p.vista, fecha: p.publicada,
    peso: bloqueada ? null : p.peso, bloqueada, debe: p.debe, sePuedeVer: !bloqueada || !!p.hay_muestra, mini: !!(bloqueada ? p.hay_mini_muestra : p.hay_mini),
  };
};

async function pieza(env, yo, id) {
  const p = await env.DB.prepare(PIEZAS + ' AND p.id = ?').bind(yo.id, yo.cliente, id).first();
  return p || falla(404, 'No encontramos ese contenido');
}
const deQuien = (yo) => `${yo.nombre} de ${yo.negocio}`;

export async function inicio({ env, yo }) {
  const [piezas, deudas, pedidos, avisos, ajustes, gente, aprobaron, notas] = await env.DB.batch([
    env.DB.prepare(PIEZAS + ' ORDER BY a.vista IS NOT NULL, v.publicada DESC').bind(yo.id, yo.cliente),
    env.DB.prepare('SELECT d.id, d.monto, d.pieza, p.nombre FROM deudas d LEFT JOIN piezas p ON p.id = d.pieza WHERE d.cliente = ? AND d.pagada IS NULL AND p.papelera IS NULL ORDER BY d.creado').bind(yo.cliente),
    env.DB.prepare('SELECT id, texto FROM pedidos WHERE cliente = ? AND hecho IS NULL ORDER BY creado DESC').bind(yo.cliente),
    env.DB.prepare('SELECT id, tipo, titulo, texto, pieza, creado FROM avisos WHERE para = ? ORDER BY id DESC LIMIT 30').bind(yo.id),
    env.DB.prepare("SELECT valor FROM ajustes WHERE clave = 'whatsapp'"),
    env.DB.prepare('SELECT id, nombre, cargo, decide, activo FROM personas WHERE cliente = ? ORDER BY decide DESC, creado').bind(yo.cliente),
    env.DB.prepare('SELECT a.pieza, a.persona FROM actividad a JOIN piezas p ON p.id = a.pieza AND p.version = a.version WHERE p.cliente = ? AND p.papelera IS NULL AND a.aprobada IS NOT NULL').bind(yo.cliente),
    env.DB.prepare('SELECT n.id, n.pieza, n.segundo, n.texto, n.persona FROM notas n JOIN piezas p ON p.id = n.pieza AND p.version = n.version WHERE p.cliente = ? AND p.papelera IS NULL ORDER BY n.segundo IS NULL, n.segundo, n.id').bind(yo.cliente),
  ]);
  return json({
    yo: { id: yo.id, nombre: yo.nombre, cargo: yo.cargo, negocio: yo.negocio, decide: !!yo.decide, foto: yo.foto ? yo.foto.slice(-8) : null, avisosNuevo: !!yo.av_nuevo, avisosPedido: !!yo.av_pedido, visto: yo.visto },
    piezas: piezas.results.map((p) => ({ ...paraCliente(p), aprobaron: aprobaron.results.filter((a) => a.pieza === p.id).map((a) => a.persona), notas: notas.results.filter((n) => n.pieza === p.id) })),
    gente: gente.results, deudas: deudas.results, pedidos: pedidos.results, avisos: avisos.results, whatsapp: ajustes.results[0]?.valor || '',
  });
}

export async function vista({ env, yo, partes }) {
  const p = await pieza(env, yo, partes[3]);
  if (!p.vista) await marcar(env, 'vista', p.id, p.version, yo.id).run();
  return json({ bien: true });
}

// Queda aprobada cuando aprueba alguien que decide. Si en el negocio nadie decide, vale cualquiera.
export const APROBADA = `EXISTS (SELECT 1 FROM actividad a JOIN personas q ON q.id = a.persona WHERE a.pieza = piezas.id AND a.version = piezas.version AND a.aprobada IS NOT NULL
  AND (q.decide = 1 OR NOT EXISTS (SELECT 1 FROM personas x WHERE x.cliente = piezas.cliente AND x.activo = 1 AND x.decide = 1)))`;

export async function aprobar({ env, pedido, yo, partes }) {
  const p = await pieza(env, yo, partes[3]);
  const { deshacer } = await cuerpo(pedido);
  if (p.estado === 'cambio') falla(409, 'Ya se pidió un cambio. Te avisamos cuando esté la nueva versión.');
  const [hecho, , r] = await env.DB.batch([
    deshacer ? env.DB.prepare('UPDATE actividad SET aprobada = NULL WHERE pieza = ? AND version = ? AND persona = ? AND aprobada IS NOT NULL').bind(p.id, p.version, yo.id) : marcar(env, 'aprobada', p.id, p.version, yo.id),
    env.DB.prepare(`UPDATE piezas SET estado = CASE WHEN ${APROBADA} THEN 'aprobada' ELSE 'pendiente' END, actualizado = ? WHERE id = ? AND version = ? AND estado != 'cambio'`).bind(ahora(), p.id, p.version),
    env.DB.prepare('SELECT estado FROM piezas WHERE id = ?').bind(p.id),
  ]);
  const { estado } = r.results[0];
  if (hecho.meta.changes) {
    const que = unaPieza(p), falta = !deshacer && estado === 'pendiente';
    const accion = deshacer ? 'retiró su aprobación' : `aprobó ${que}`;
    await env.DB.batch([
      avisar(env, 'equipo', 'aprobo', `${deQuien(yo)} ${accion}`, p.nombre + (falta ? '. Falta la aprobación final' : ''), yo.cliente, p.id),
      avisarNegocio(env, yo.cliente, 'companero', `${yo.nombre} ${accion}`, p.nombre, p.id, { salvo: yo.id }),
    ]);
  }
  return json({ estado });
}

export async function cambio({ env, pedido, yo, partes }) {
  const p = await pieza(env, yo, partes[3]);
  const { notas } = await cuerpo(pedido);
  if (p.estado === 'aprobada') falla(409, 'Ya está aprobado. Para pedir un cambio, primero se deshace la aprobación.');
  if (!Array.isArray(notas) || !notas.length || notas.length > 50) falla(400, 'Escribe lo que necesitas');
  const limpias = notas.map((n) => {
    const s = n?.segundo;
    const segundo = p.clase === 'video' && Number.isFinite(s) && s >= 0 && s < 86400 ? Math.floor(s) : null;
    return { segundo, texto: texto(n?.texto, 'lo que necesitas', 1000) };
  });
  const en = (s) => (s == null ? '' : `En ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}: `);
  const resumen = `${p.nombre}. ${en(limpias[0].segundo)}«${limpias[0].texto.slice(0, 140)}»`;
  await env.DB.batch([
    ...limpias.map((n) => env.DB.prepare('INSERT INTO notas (pieza,version,segundo,texto,persona,creado) VALUES (?,?,?,?,?,?)').bind(p.id, p.version, n.segundo, n.texto, yo.id, ahora())),
    env.DB.prepare("UPDATE piezas SET estado = 'cambio', actualizado = ? WHERE id = ? AND version = ?").bind(ahora(), p.id, p.version),
    avisar(env, 'equipo', 'cambio', `${deQuien(yo)} quiere un cambio`, resumen, yo.cliente, p.id),
    avisarNegocio(env, yo.cliente, 'companero', `${yo.nombre} pidió un cambio`, resumen, p.id, { salvo: yo.id }),
  ]);
  return json({ estado: 'cambio' }, 201);
}

export async function quierePagar({ env, pedido, yo }) {
  const { pieza: id } = await cuerpo(pedido);
  const d = await env.DB.prepare('SELECT d.monto, p.nombre FROM deudas d LEFT JOIN piezas p ON p.id = d.pieza WHERE d.cliente = ?1 AND d.pagada IS NULL AND (d.pieza = ?2 OR d.pieza IS NULL OR ?2 IS NULL) ORDER BY d.pieza IS NULL LIMIT 1').bind(yo.cliente, typeof id === 'string' ? id : null).first();
  if (!d) falla(409, 'No tienes pagos pendientes');
  const hace = await env.DB.prepare("SELECT 1 FROM avisos WHERE para = 'equipo' AND tipo = 'pagar' AND cliente = ? AND creado > ?").bind(yo.cliente, ahora() - 600000).first();
  if (!hace) await avisar(env, 'equipo', 'pagar', `${deQuien(yo)} quiere pagar`, `${d.nombre || 'Todo el contenido'}, ${pesos(d.monto)}`, yo.cliente, typeof id === 'string' ? (await pieza(env, yo, id)).id : null).run();
  return json({ bien: true });
}

export async function enviar({ env, pedido, yo, url }) {
  const idPedido = url.searchParams.get('pedido');
  const ped = idPedido ? await env.DB.prepare('SELECT id, texto FROM pedidos WHERE id = ? AND cliente = ?').bind(idPedido, yo.cliente).first() : null;
  if (idPedido && !ped) falla(404, 'No encontramos ese pedido');
  const usado = await env.DB.prepare('SELECT count(*) n FROM recibidos WHERE cliente = ? AND creado > ?').bind(yo.cliente, ahora() - 86400000).first();
  if (usado.n >= 200) falla(429, 'Ya enviaste muchos archivos hoy. Sigue mañana.');
  const a = await recibir(env, pedido, `clientes/${yo.cliente}/recibidos`, 2 * 1024 ** 3);
  let mensaje = '';
  try { mensaje = decodeURIComponent(pedido.headers.get('x-mensaje') || '').slice(0, 1000); } catch {}
  await env.DB.prepare('INSERT INTO recibidos (id,cliente,pedido,nombre,tipo,peso,llave,mensaje,persona,creado) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(azar(), yo.cliente, ped?.id || null, a.nombre, a.tipo, a.peso, a.llave, mensaje, yo.id, ahora()).run();
  return json({ bien: true, huella: a.huella }, 201);
}

// Se llama una vez al terminar: un solo aviso por envío, no uno por foto.
export async function envioListo({ env, pedido, yo }) {
  const { cuantos, pedido: idPedido } = await cuerpo(pedido);
  const n = Math.max(1, Math.min(200, Number(cuantos) || 1));
  const que = `envió ${n} ${n === 1 ? 'archivo' : 'archivos'}`;
  const orden = [avisar(env, 'equipo', 'envio', `${deQuien(yo)} ${que}`, 'En Recibidos del cliente', yo.cliente), avisarNegocio(env, yo.cliente, 'companero', `${yo.nombre} ${que}`, 'El equipo ya los tiene', null, { salvo: yo.id })];
  if (typeof idPedido === 'string') orden.push(env.DB.prepare('UPDATE pedidos SET hecho = ? WHERE id = ? AND cliente = ?').bind(ahora(), idPedido, yo.cliente));
  await env.DB.batch(orden);
  return json({ bien: true });
}

export async function preferencias({ env, pedido, yo }) {
  const d = await cuerpo(pedido);
  await env.DB.prepare('UPDATE personas SET av_nuevo = ?, av_pedido = ? WHERE id = ?').bind(d.avisosNuevo ? 1 : 0, d.avisosPedido ? 1 : 0, yo.id).run();
  return json({ bien: true });
}
export const foto = ({ env, pedido, yo }) => cambiarFoto(env, pedido, yo.cliente, yo.id);
