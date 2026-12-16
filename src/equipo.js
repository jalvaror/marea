import { ahora, anotar, avisarNegocio, azar, cuerpo, DIA, falla, huella, json, monto, pesos, seisCifras, texto, unaPieza } from './util.js';
import { cambiarFoto, DEUDA } from './archivos.js';
import { correoValido } from './sesion.js';
import { APROBADA } from './cliente.js';

const uno = async (env, sql, ...datos) => env.DB.prepare(sql).bind(...datos).first();
const cliente = async (env, id) => (await uno(env, 'SELECT *, negocio AS nombre FROM clientes WHERE id = ?', String(id || ''))) || falla(404, 'No encontramos ese cliente');
const pieza = async (env, id) => (await uno(env, `SELECT p.*, ${DEUDA} AS debe FROM piezas p WHERE p.id = ?`, String(id || ''))) || falla(404, 'No encontramos ese contenido');
const soloAdmin = (yo) => yo.rol === 'admin' || falla(403, 'Solo el administrador puede hacer esto');

const PIEZAS = `SELECT p.id, p.cliente, p.carpeta, p.nombre, p.nota, p.clase, p.flyer, CASE WHEN p.flyer THEN 'flyer' ELSE p.clase END AS grupo, p.version, p.estado, p.papelera, p.creado, ${DEUDA} AS debe,
  (SELECT max(vista) FROM actividad WHERE pieza = p.id AND version = p.version) AS vista, (SELECT max(descargada) FROM actividad WHERE pieza = p.id AND version = p.version) AS descargada,
  (SELECT count(*) FROM actividad WHERE pieza = p.id AND version = p.version AND aprobada IS NOT NULL) AS aprobaron,
  v.publicada, v.tipo, v.peso, v.archivo, v.original IS NOT NULL AS hay_original, v.muestra IS NOT NULL AS hay_muestra, v.mini IS NOT NULL AS hay_mini
  FROM piezas p LEFT JOIN versiones v ON v.pieza = p.id AND v.version = p.version`;

export async function inicio({ env, yo }) {
  const [clientes, avisos, personas, ajustes] = await env.DB.batch([
    env.DB.prepare(`SELECT c.id, c.negocio AS nombre, substr(c.foto,-8) AS foto, c.activo,
      (SELECT group_concat(nombre, ', ') FROM personas WHERE cliente = c.id AND activo = 1) AS gente,
      (SELECT sum(d.monto) FROM deudas d LEFT JOIN piezas p ON p.id = d.pieza WHERE d.cliente = c.id AND d.pagada IS NULL AND p.papelera IS NULL) AS debe,
      (SELECT count(*) FROM piezas WHERE cliente = c.id AND papelera IS NULL AND estado = 'cambio') AS cambios,
      (SELECT titulo FROM avisos WHERE para = 'equipo' AND cliente = c.id ORDER BY id DESC LIMIT 1) AS ultimo,
      (SELECT max(id) FROM avisos WHERE para = 'equipo' AND cliente = c.id) AS orden
      FROM clientes c ORDER BY c.activo DESC, cambios > 0 DESC, orden DESC, c.negocio`),
    env.DB.prepare("SELECT * FROM avisos WHERE para = 'equipo' ORDER BY id DESC LIMIT 40"),
    env.DB.prepare("SELECT id, nombre, correo, rol, clave IS NOT NULL AS listo FROM usuarios ORDER BY rol, creado"),
    env.DB.prepare("SELECT valor FROM ajustes WHERE clave = 'whatsapp'"),
  ]);
  return json({ yo, clientes: clientes.results, avisos: avisos.results, personas: personas.results, whatsapp: ajustes.results[0]?.valor || '' });
}

export async function verCliente({ env, partes }) {
  const c = await cliente(env, partes[3]);
  const [piezas, deudas, recibidos, pedidos, gente] = await env.DB.batch([
    env.DB.prepare(PIEZAS + ' WHERE p.cliente = ? AND p.papelera IS NULL AND p.version > 0 ORDER BY p.actualizado DESC').bind(c.id),
    env.DB.prepare('SELECT d.id, d.monto, d.pieza, p.nombre FROM deudas d LEFT JOIN piezas p ON p.id = d.pieza WHERE d.cliente = ? AND d.pagada IS NULL AND p.papelera IS NULL ORDER BY d.creado').bind(c.id),
    env.DB.prepare('SELECT r.id, r.nombre, r.tipo, r.peso, r.mensaje, r.creado, q.nombre AS quien FROM recibidos r LEFT JOIN personas q ON q.id = r.persona WHERE r.cliente = ? AND r.papelera IS NULL ORDER BY r.creado DESC LIMIT 100').bind(c.id),
    env.DB.prepare('SELECT id, texto, creado FROM pedidos WHERE cliente = ? AND hecho IS NULL ORDER BY creado DESC').bind(c.id),
    env.DB.prepare('SELECT p.id, p.nombre, p.cargo, p.decide, p.activo, p.entro, substr(p.foto,-8) AS foto, k.codigo, (SELECT count(*) FROM sesiones WHERE dueno = p.id AND vence > ?1) AS dispositivos FROM personas p LEFT JOIN codigos k ON k.persona = p.id AND k.vence > ?1 WHERE p.cliente = ?2 ORDER BY p.activo DESC, p.decide DESC, p.creado').bind(ahora(), c.id),
  ]);
  return json({
    cliente: { id: c.id, nombre: c.negocio, foto: c.foto ? c.foto.slice(-8) : null, activo: !!c.activo },
    piezas: piezas.results, deudas: deudas.results, gente: gente.results, recibidos: recibidos.results, pedidos: pedidos.results,
  });
}

async function codigoNuevo(env, idPersona) {
  await env.DB.prepare('DELETE FROM codigos WHERE persona = ? OR vence < ?').bind(idPersona, ahora()).run();
  for (let i = 0; i < 5; i++) {
    const c = seisCifras(), vence = ahora() + 2 * DIA;
    const r = await env.DB.prepare('INSERT INTO codigos VALUES (?,?,?) ON CONFLICT DO NOTHING').bind(c, idPersona, vence).run();
    if (r.meta.changes) return { codigo: c, vence };
  }
  return falla(503, 'No pudimos crear el código. Intenta otra vez.');
}

export async function crearCliente({ env, pedido, yo }) {
  const d = await cuerpo(pedido);
  const nombre = texto(d.nombre, 'el nombre', 80), negocio = texto(d.negocio, 'el negocio', 80);
  const debe = d.pago === false ? monto(d.monto) : null;
  const id = azar(), raiz = azar(), dueno = azar(), t = ahora();
  const orden = [
    env.DB.prepare('INSERT INTO clientes (id,negocio,creado) VALUES (?,?,?)').bind(id, negocio, t),
    env.DB.prepare('INSERT INTO personas (id,cliente,nombre,cargo,decide,creado) VALUES (?,?,?,?,1,?)').bind(dueno, id, nombre, texto(d.cargo, 'el cargo', 60, false), t),
    env.DB.prepare('INSERT INTO carpetas VALUES (?,?,NULL,?,?,?)').bind(raiz, id, negocio, 'raiz', t),
    ...['Videos', 'Fotos', 'Documentos', 'Recibidos del cliente'].map((n, i) =>
      env.DB.prepare('INSERT INTO carpetas VALUES (?,?,?,?,?,?)').bind(azar(), id, raiz, n, ['video', 'foto', 'documento', 'recibidos'][i], t)),
    anotar(env, yo.id, 'creó cliente', negocio),
  ];
  if (debe) orden.push(env.DB.prepare('INSERT INTO deudas (id,cliente,pieza,monto,creado,por) VALUES (?,?,NULL,?,?,?)').bind(azar(), id, debe, t, yo.id));
  await env.DB.batch(orden);
  return json({ id, persona: dueno, ...(await codigoNuevo(env, dueno)) }, 201);
}

export async function editarCliente({ env, pedido, partes }) {
  const c = await cliente(env, partes[3]), d = await cuerpo(pedido);
  await env.DB.prepare('UPDATE clientes SET negocio = ? WHERE id = ?').bind(texto(d.negocio ?? c.negocio, 'el negocio', 80), c.id).run();
  return json({ bien: true });
}
export const fotoCliente = async ({ env, pedido, partes }) => cambiarFoto(env, pedido, (await cliente(env, partes[3])).id);

const persona = async (env, id) => (await uno(env, 'SELECT p.*, c.negocio, c.activo AS abierto FROM personas p JOIN clientes c ON c.id = p.cliente WHERE p.id = ?', String(id || ''))) || falla(404, 'No encontramos a esa persona');
// Si cambia quién decide, lo que esa persona ya había aprobado pasa a contar. Nunca se quita una aprobación.
const ponerAlDia = (env, idCliente) => env.DB.prepare(`UPDATE piezas SET estado = 'aprobada' WHERE cliente = ? AND estado = 'pendiente' AND ${APROBADA}`).bind(idCliente);

export async function crearPersona({ env, pedido, yo, partes }) {
  const c = await cliente(env, partes[3]), d = await cuerpo(pedido), nombre = texto(d.nombre, 'el nombre', 80), id = azar();
  if (!c.activo) falla(409, 'Primero devuélvele el acceso al negocio');
  if ((await uno(env, 'SELECT count(*) n FROM personas WHERE cliente = ? AND activo = 1', c.id)).n >= 10) falla(409, 'Un negocio puede tener hasta 10 personas');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO personas (id,cliente,nombre,cargo,decide,creado) VALUES (?,?,?,?,?,?)').bind(id, c.id, nombre, texto(d.cargo, 'el cargo', 60, false), d.decide ? 1 : 0, ahora()),
    anotar(env, yo.id, 'agregó persona', `${nombre}, ${c.negocio}`),
  ]);
  return json({ id, ...(await codigoNuevo(env, id)) }, 201);
}
export async function editarPersona({ env, pedido, partes }) {
  const p = await persona(env, partes[3]), d = await cuerpo(pedido);
  await env.DB.batch([
    env.DB.prepare('UPDATE personas SET nombre = ?, cargo = ?, decide = ? WHERE id = ?').bind(texto(d.nombre ?? p.nombre, 'el nombre', 80), texto(d.cargo ?? p.cargo, 'el cargo', 60, false), (d.decide ?? p.decide) ? 1 : 0, p.id),
    ponerAlDia(env, p.cliente),
  ]);
  return json({ bien: true });
}
export async function nuevoCodigo({ env, yo, partes }) {
  const p = await persona(env, partes[3]);
  if (!p.activo || !p.abierto) falla(409, 'Primero devuélvele el acceso');
  await anotar(env, yo.id, 'generó código', `${p.nombre}, ${p.negocio}`).run();
  return json(await codigoNuevo(env, p.id));
}
export async function accesoPersona({ env, pedido, yo, partes }) {
  const p = await persona(env, partes[3]), { activo } = await cuerpo(pedido);
  await env.DB.batch([
    env.DB.prepare('UPDATE personas SET activo = ? WHERE id = ?').bind(activo ? 1 : 0, p.id),
    env.DB.prepare('DELETE FROM sesiones WHERE dueno = ?').bind(p.id),
    env.DB.prepare('DELETE FROM codigos WHERE persona = ?').bind(p.id),
    ponerAlDia(env, p.cliente),
    anotar(env, yo.id, activo ? 'devolvió acceso' : 'quitó acceso', `${p.nombre}, ${p.negocio}`),
  ]);
  return json({ bien: true });
}
export async function acceso({ env, pedido, yo, partes }) {
  const c = await cliente(env, partes[3]), { activo } = await cuerpo(pedido);
  await env.DB.batch([
    env.DB.prepare('UPDATE clientes SET activo = ? WHERE id = ?').bind(activo ? 1 : 0, c.id),
    env.DB.prepare('DELETE FROM sesiones WHERE dueno IN (SELECT id FROM personas WHERE cliente = ?)').bind(c.id),
    env.DB.prepare('DELETE FROM codigos WHERE persona IN (SELECT id FROM personas WHERE cliente = ?)').bind(c.id),
    anotar(env, yo.id, activo ? 'devolvió acceso' : 'quitó acceso', c.negocio),
  ]);
  return json({ bien: true });
}

export async function cobrar({ env, pedido, yo, partes }) {
  const c = await cliente(env, partes[3]), d = await cuerpo(pedido), valor = monto(d.monto);
  let p = null;
  if (d.pieza) { p = await pieza(env, d.pieza); if (p.cliente !== c.id) falla(404, 'Ese contenido es de otro cliente'); }
  await env.DB.batch([
    env.DB.prepare("INSERT INTO deudas (id,cliente,pieza,monto,creado,por) VALUES (?,?,?,?,?,?) ON CONFLICT (cliente, ifnull(pieza,'')) WHERE pagada IS NULL DO UPDATE SET monto = excluded.monto, por = excluded.por").bind(azar(), c.id, p?.id || null, valor, ahora(), yo.id),
    avisarNegocio(env, c.id, 'pago', 'Tienes un pago pendiente', `${p?.nombre || 'Todo tu contenido'}, ${pesos(valor)}`, p?.id || null),
    anotar(env, yo.id, 'marcó deuda', `${c.nombre}, ${pesos(valor)}`),
  ]);
  return json({ bien: true }, 201);
}
export async function pagada({ env, yo, partes }) {
  const d = await uno(env, 'UPDATE deudas SET pagada = ?, pagada_por = ? WHERE id = ? AND pagada IS NULL RETURNING cliente, pieza, monto', ahora(), yo.id, partes[3]);
  if (!d) falla(404, 'Ese pago ya estaba marcado');
  await env.DB.batch([
    avisarNegocio(env, d.cliente, 'pagado', 'Recibimos tu pago', 'Ya puedes descargar en calidad original', d.pieza),
    anotar(env, yo.id, 'marcó pagado', `${(await cliente(env, d.cliente)).nombre}, ${pesos(d.monto)}`),
  ]);
  return json({ bien: true });
}

export async function pedir({ env, pedido, partes }) {
  const c = await cliente(env, partes[3]), t = texto((await cuerpo(pedido)).texto, 'lo que necesitas', 300);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO pedidos (id,cliente,texto,creado) VALUES (?,?,?,?)').bind(azar(), c.id, t, ahora()),
    avisarNegocio(env, c.id, 'pedido', 'Necesitamos algo de ti', t, null, { pref: 'av_pedido = 1' }),
  ]);
  return json({ bien: true }, 201);
}
export async function cerrarPedido({ env, partes }) {
  await env.DB.prepare('UPDATE pedidos SET hecho = ? WHERE id = ?').bind(ahora(), partes[3]).run();
  return json({ bien: true });
}

// ---- Contenido: primero un borrador, luego los archivos, al final se envía.
export async function crearPieza({ env, pedido }) {
  const d = await cuerpo(pedido), c = await cliente(env, d.cliente);
  const clase = ['video', 'foto', 'documento'].includes(d.clase) ? d.clase : 'documento';
  const carpeta = d.carpeta
    ? await uno(env, "SELECT id FROM carpetas WHERE id = ? AND cliente = ? AND ifnull(especial,'') != 'recibidos'", String(d.carpeta), c.id)
    : await uno(env, 'SELECT id FROM carpetas WHERE cliente = ? ORDER BY especial = ? DESC, especial = ? DESC LIMIT 1', c.id, clase, 'raiz');
  if (!carpeta) falla(404, 'No encontramos esa carpeta');
  const id = azar(), t = ahora();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO piezas (id,cliente,carpeta,nombre,nota,clase,flyer,creado,actualizado) VALUES (?,?,?,?,?,?,?,?,?)').bind(id, c.id, carpeta.id, texto(d.nombre, 'el nombre', 120), texto(d.nota, 'la nota', 500, false), clase, d.flyer ? 1 : 0, t, t),
    env.DB.prepare('INSERT INTO versiones (pieza,version) VALUES (?,1)').bind(id),
  ]);
  return json({ id, version: 1 }, 201);
}
export async function nuevaVersion({ env, partes }) {
  const p = await pieza(env, partes[3]);
  const v = await uno(env, 'SELECT version, publicada FROM versiones WHERE pieza = ? ORDER BY version DESC LIMIT 1', p.id);
  if (!v.publicada) return json({ id: p.id, version: v.version });
  await env.DB.prepare('INSERT INTO versiones (pieza,version) VALUES (?,?)').bind(p.id, v.version + 1).run();
  return json({ id: p.id, version: v.version + 1 }, 201);
}
export async function publicar({ env, pedido, yo, partes }) {
  const p = await pieza(env, partes[3]), { version, monto: cobro, cambio } = await cuerpo(pedido);
  const valor = cobro === undefined || p.debe != null ? null : monto(cobro);
  const v = await uno(env, 'SELECT * FROM versiones WHERE pieza = ? AND version = ?', p.id, Number(version));
  if (!v || v.publicada || v.version !== p.version + 1) falla(409, 'Esta versión no se puede enviar');
  if (!v.original) falla(409, 'Falta el archivo original');
  if ((p.debe != null || valor) && !v.muestra) falla(409, 'Este cliente debe. Falta la muestra con marca de agua.');
  const c = await cliente(env, p.cliente), t = ahora();
  const orden = [
    env.DB.prepare('UPDATE versiones SET publicada = ?, nota = ? WHERE pieza = ? AND version = ?').bind(t, v.version > 1 ? texto(cambio, 'lo que cambió', 500, false) : '', p.id, v.version),
    env.DB.prepare("UPDATE piezas SET version = ?, estado = 'pendiente', actualizado = ? WHERE id = ?").bind(v.version, t, p.id),
  ];
  if (valor) orden.push(
    env.DB.prepare('INSERT INTO deudas (id,cliente,pieza,monto,creado,por) VALUES (?,?,?,?,?,?)').bind(azar(), c.id, p.id, valor, t, yo.id),
    anotar(env, yo.id, 'marcó deuda', `${c.nombre}, ${pesos(valor)}`)
  );
  orden.push(avisarNegocio(env, c.id, 'nuevo', v.version > 1 ? 'Ya está la nueva versión' : `Tienes ${unaPieza(p, true)}`, p.nombre, p.id, { pref: 'av_nuevo = 1' }));
  await env.DB.batch(orden);
  return json({ bien: true });
}
export async function verPieza({ env, partes }) {
  const p = await uno(env, PIEZAS + ' WHERE p.id = ?', partes[3]);
  if (!p) falla(404, 'No encontramos ese contenido');
  const notas = await env.DB.prepare('SELECT n.id, n.version, n.segundo, n.texto, n.creado, q.nombre AS quien FROM notas n LEFT JOIN personas q ON q.id = n.persona WHERE n.pieza = ? ORDER BY n.version DESC, n.segundo IS NULL, n.segundo, n.id').bind(p.id).all();
  const gente = await env.DB.prepare('SELECT q.id, q.nombre, q.cargo, q.decide, substr(q.foto,-8) AS foto, a.vista, a.descargada, a.aprobada, EXISTS (SELECT 1 FROM notas WHERE pieza = ?1 AND version = ?2 AND persona = q.id) AS pidio FROM personas q LEFT JOIN actividad a ON a.persona = q.id AND a.pieza = ?1 AND a.version = ?2 WHERE q.cliente = ?3 AND (q.activo = 1 OR a.persona IS NOT NULL) ORDER BY q.decide DESC, q.creado').bind(p.id, p.version, p.cliente).all();
  const c = await cliente(env, p.cliente);
  return json({ pieza: p, notas: notas.results, gente: gente.results, cliente: { id: c.id, nombre: c.nombre, foto: c.foto ? c.foto.slice(-8) : null } });
}
export async function editarPieza({ env, pedido, partes }) {
  const p = await pieza(env, partes[3]), d = await cuerpo(pedido);
  const carpeta = d.carpeta ?? p.carpeta;
  if (!(await uno(env, "SELECT 1 FROM carpetas WHERE id = ? AND cliente = ? AND ifnull(especial,'') != 'recibidos'", String(carpeta), p.cliente))) falla(404, 'No encontramos esa carpeta');
  const nota = texto(d.nota ?? p.nota, 'la nota', 500, false);
  const orden = [env.DB.prepare('UPDATE piezas SET nombre = ?, nota = ?, carpeta = ?, flyer = ? WHERE id = ?').bind(texto(d.nombre ?? p.nombre, 'el nombre', 120), nota, carpeta, (d.flyer ?? p.flyer) ? 1 : 0, p.id)];
  if (d.nota !== undefined && nota && nota !== p.nota && p.version) orden.push(avisarNegocio(env, p.cliente, 'nota', 'El equipo te dejó una nota', nota.slice(0, 160), p.id));
  await env.DB.batch(orden);
  return json({ bien: true });
}
// ---- Historial de un periodo. Lo entregado cuenta en el mes de su primera versión; las siguientes son ajustes.
export async function historial({ env, url, partes }) {
  const c = await cliente(env, partes[3]), desde = Number(url.searchParams.get('desde')), hasta = Number(url.searchParams.get('hasta'));
  if (!Number.isSafeInteger(desde) || !Number.isSafeInteger(hasta) || hasta <= desde || hasta - desde > 40 * DIA) falla(400, 'Elige un mes o una semana');
  const rango = [c.id, desde, hasta];
  const [piezas, cambios, notas, aprobaciones, recibidos] = await env.DB.batch([
    env.DB.prepare(`SELECT p.id, p.nombre, p.nota, p.clase, CASE WHEN p.flyer THEN 'flyer' ELSE p.clase END AS grupo, p.estado, p.version, v1.publicada AS entregada, ${DEUDA} AS debe, v.mini IS NOT NULL AS hay_mini, v.mini_muestra IS NOT NULL AS hay_mini_muestra
      FROM piezas p JOIN versiones v1 ON v1.pieza = p.id AND v1.version = 1 JOIN versiones v ON v.pieza = p.id AND v.version = p.version
      WHERE p.cliente = ? AND p.papelera IS NULL AND v1.publicada >= ? AND v1.publicada < ? ORDER BY v1.publicada`).bind(...rango),
    env.DB.prepare(`SELECT p.id, p.nombre, CASE WHEN p.flyer THEN 'flyer' ELSE p.clase END AS grupo, v.version, v.nota, v.publicada FROM versiones v JOIN piezas p ON p.id = v.pieza
      WHERE p.cliente = ? AND p.papelera IS NULL AND v.version > 1 AND v.publicada >= ? AND v.publicada < ? ORDER BY v.publicada`).bind(...rango),
    env.DB.prepare(`SELECT n.pieza, p.nombre, n.version, n.segundo, n.texto, n.creado, q.nombre AS quien FROM notas n JOIN piezas p ON p.id = n.pieza LEFT JOIN personas q ON q.id = n.persona
      WHERE p.cliente = ?1 AND p.papelera IS NULL AND ((n.creado >= ?2 AND n.creado < ?3) OR EXISTS (SELECT 1 FROM versiones v WHERE v.pieza = n.pieza AND v.version = n.version + 1 AND v.publicada >= ?2 AND v.publicada < ?3))
      ORDER BY n.creado, n.segundo`).bind(...rango),
    env.DB.prepare(`SELECT a.pieza, p.nombre, a.version, a.version = p.version AS vigente, a.aprobada, q.nombre AS quien FROM actividad a JOIN piezas p ON p.id = a.pieza JOIN personas q ON q.id = a.persona
      WHERE p.cliente = ?1 AND p.papelera IS NULL AND a.aprobada IS NOT NULL AND ((a.aprobada >= ?2 AND a.aprobada < ?3) OR a.version = p.version) ORDER BY a.aprobada`).bind(...rango),
    env.DB.prepare('SELECT r.nombre, r.creado, q.nombre AS quien FROM recibidos r LEFT JOIN personas q ON q.id = r.persona WHERE r.cliente = ? AND r.papelera IS NULL AND r.creado >= ? AND r.creado < ? ORDER BY r.creado').bind(...rango),
  ]);
  return json({ cliente: { id: c.id, nombre: c.negocio }, piezas: piezas.results, ajustes: cambios.results, notas: notas.results, aprobaciones: aprobaciones.results, recibidos: recibidos.results });
}
export async function papelera({ env, pedido, yo, partes }) {
  const tabla = partes[2] === 'recibidos' ? 'recibidos' : 'piezas', { restaurar } = await cuerpo(pedido);
  const r = await uno(env, `UPDATE ${tabla} SET papelera = ? WHERE id = ? RETURNING nombre`, restaurar ? null : ahora(), partes[3]);
  if (!r) falla(404, 'No encontramos ese archivo');
  await anotar(env, yo.id, restaurar ? 'restauró' : 'envió a la papelera', r.nombre).run();
  return json({ bien: true });
}

// ---- Carpetas
export async function carpetas({ env }) {
  const r = await env.DB.prepare("SELECT k.id, k.nombre, k.cliente, (SELECT group_concat(nombre, ', ') FROM personas WHERE cliente = c.id AND activo = 1) AS gente, (SELECT count(*) FROM piezas WHERE cliente = k.cliente AND papelera IS NULL AND version > 0) AS cuantos FROM carpetas k JOIN clientes c ON c.id = k.cliente WHERE k.especial = 'raiz' ORDER BY k.nombre").all();
  return json({ carpetas: r.results });
}
export async function carpeta({ env, partes }) {
  const k = await uno(env, 'SELECT * FROM carpetas WHERE id = ?', partes[3]);
  if (!k) falla(404, 'No encontramos esa carpeta');
  const [todas, piezas, recibidos, basura, basuraR] = await env.DB.batch([
    env.DB.prepare('SELECT id, madre, nombre, especial FROM carpetas WHERE cliente = ? ORDER BY creado, nombre').bind(k.cliente),
    env.DB.prepare(PIEZAS + ' WHERE p.carpeta = ? AND p.papelera IS NULL AND p.version > 0 ORDER BY p.actualizado DESC').bind(k.id),
    env.DB.prepare('SELECT id, nombre, tipo, peso, mensaje, creado FROM recibidos WHERE cliente = ? AND papelera IS NULL AND ? ORDER BY creado DESC').bind(k.cliente, k.especial === 'recibidos' ? 1 : 0),
    env.DB.prepare(PIEZAS + ' WHERE p.cliente = ? AND p.papelera IS NOT NULL ORDER BY p.papelera DESC').bind(k.cliente),
    env.DB.prepare('SELECT id, nombre, tipo, peso FROM recibidos WHERE cliente = ? AND papelera IS NOT NULL ORDER BY papelera DESC').bind(k.cliente),
  ]);
  return json({ carpeta: k, todas: todas.results, piezas: piezas.results, recibidos: recibidos.results, papelera: basura.results, papeleraRecibidos: basuraR.results });
}
export async function crearCarpeta({ env, pedido }) {
  const d = await cuerpo(pedido), m = await uno(env, 'SELECT id, cliente, especial FROM carpetas WHERE id = ?', String(d.madre || ''));
  if (!m || m.especial === 'recibidos') falla(404, 'Aquí no se puede crear una carpeta');
  const id = azar();
  await env.DB.prepare('INSERT INTO carpetas VALUES (?,?,?,?,NULL,?)').bind(id, m.cliente, m.id, texto(d.nombre, 'el nombre', 80), ahora()).run();
  return json({ id }, 201);
}
export async function editarCarpeta({ env, pedido, partes }) {
  const k = await uno(env, 'SELECT * FROM carpetas WHERE id = ?', partes[3]), d = await cuerpo(pedido);
  if (!k || k.especial === 'recibidos') falla(409, 'Esta carpeta no se puede cambiar');
  if (!d.borrar) { await env.DB.prepare('UPDATE carpetas SET nombre = ? WHERE id = ?').bind(texto(d.nombre, 'el nombre', 80), k.id).run(); return json({ bien: true }); }
  if (k.especial) falla(409, 'Esta carpeta la usa Marea y no se puede borrar');
  if (await uno(env, 'SELECT 1 FROM piezas WHERE carpeta = ?1 UNION SELECT 1 FROM carpetas WHERE madre = ?1', k.id)) falla(409, 'Primero mueve lo que hay adentro, incluso lo de la papelera');
  await env.DB.prepare('DELETE FROM carpetas WHERE id = ?').bind(k.id).run();
  return json({ bien: true });
}

// ---- Equipo
async function enlace(env, id) {
  const token = azar(24);
  await env.DB.prepare('UPDATE usuarios SET invitacion = ?, invitacion_vence = ? WHERE id = ?').bind(await huella(token), ahora() + 2 * DIA, id).run();
  return token;
}
export async function invitar({ env, pedido, yo }) {
  soloAdmin(yo);
  const d = await cuerpo(pedido), correo = correoValido(d.correo), nombre = texto(d.nombre, 'el nombre', 80);
  const ya = await uno(env, 'SELECT id, rol FROM usuarios WHERE correo = ?', correo);
  if (ya?.rol === 'admin') falla(409, 'Ese correo ya es del administrador');
  const id = ya?.id || azar();
  if (!ya) await env.DB.prepare("INSERT INTO usuarios (id,nombre,correo,rol,creado) VALUES (?,?,?,'equipo',?)").bind(id, nombre, correo, ahora()).run();
  await anotar(env, yo.id, 'invitó', nombre).run();
  return json({ token: await enlace(env, id) }, 201);
}
export async function quitarPersona({ env, yo, partes }) {
  soloAdmin(yo);
  const u = await uno(env, "DELETE FROM usuarios WHERE id = ? AND rol != 'admin' RETURNING nombre", partes[3]);
  if (!u) falla(404, 'No se puede quitar a esta persona');
  await env.DB.batch([env.DB.prepare('DELETE FROM sesiones WHERE dueno = ?').bind(partes[3]), anotar(env, yo.id, 'quitó del equipo', u.nombre)]);
  return json({ bien: true });
}
export async function ajustes({ env, pedido, yo }) {
  soloAdmin(yo);
  const n = String((await cuerpo(pedido)).whatsapp || '').replace(/\D/g, '');
  if (n && (n.length < 10 || n.length > 15)) falla(400, 'Escribe el número completo, con el 57 adelante');
  await env.DB.prepare("INSERT INTO ajustes VALUES ('whatsapp', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").bind(n).run();
  return json({ bien: true });
}
export async function avisosVistos({ env, pedido, yo }) {
  const n = Number((await cuerpo(pedido)).hasta) || 0;
  await env.DB.prepare(`UPDATE ${yo.tipo === 'cliente' ? 'personas' : 'usuarios'} SET visto = max(visto, ?) WHERE id = ?`).bind(n, yo.id).run();
  return json({ bien: true });
}
