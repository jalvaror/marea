import { html, useState, useDatos, CLASE, VARIOS, I, Mini, Accion, minuto, hora, decir } from './base.js';

export const lista = (x) => (x.length < 2 ? x.join('') : x.slice(0, -1).join(', ') + ' y ' + x.at(-1));
const dia0 = (t) => new Date(t).setHours(0, 0, 0, 0);
const largo = (t) => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });

export function periodo(modo, ancla) {
  const a = new Date(ancla), y = a.getFullYear(), m = a.getMonth();
  if (modo === 'mes') return { desde: +new Date(y, m, 1), hasta: +new Date(y, m + 1, 1), nombre: new Date(y, m, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }) };
  const lunes = a.getDate() - ((a.getDay() + 6) % 7), desde = new Date(y, m, lunes), fin = new Date(y, m, lunes + 6);
  const ini = desde.getMonth() === fin.getMonth() ? desde.getDate() : largo(desde);
  return { desde: +desde, hasta: +new Date(y, m, lunes + 7), nombre: `${ini} al ${largo(fin)} de ${fin.getFullYear()}` };
}
// "5 flyers y 6 videos"
export const contar = (piezas) => lista(Object.keys(CLASE).map((k) => [k, piezas.filter((p) => p.grupo === k).length]).filter(([, n]) => n).map(([k, n]) => `${n} ${(n === 1 ? CLASE : VARIOS)[k].toLowerCase()}`));
export function estado(p, aprobaciones) {
  const a = aprobaciones.filter((x) => x.pieza === p.id && x.vigente);
  if (p.estado === 'aprobada') return { corto: 'Aprobado', texto: `Aprobado por ${lista(a.map((x) => x.quien))}`, fecha: a.at(-1)?.aprobada };
  return p.estado === 'cambio' ? { corto: 'En cambios', texto: 'Con cambios en proceso' } : { corto: 'Por aprobar', texto: 'Pendiente de aprobación' };
}

function sucesos(d, r) {
  const en = (t) => t >= r.desde && t < r.hasta, s = [], pedidos = new Map(), envios = new Map();
  const juntar = (m, k, x) => (m.has(k) ? m.get(k).push(x) : m.set(k, [x]));
  for (const p of d.piezas) s.push({ t: p.entregada, pieza: p.id, que: `Entregaste ${p.nombre}`, mas: CLASE[p.grupo] });
  for (const a of d.ajustes) s.push({ t: a.publicada, pieza: a.id, que: `Subiste la versión ${a.version} de ${a.nombre}`, mas: a.nota });
  for (const a of d.aprobaciones) if (en(a.aprobada)) s.push({ t: a.aprobada, pieza: a.pieza, que: `${a.quien} aprobó ${a.nombre}`, mas: a.version > 1 ? `Versión ${a.version}` : '' });
  // Las notas que se mandaron juntas, y los archivos de un mismo día, cuentan como un solo suceso.
  for (const n of d.notas) if (en(n.creado)) juntar(pedidos, [n.pieza, n.version, n.quien, Math.round(n.creado / 5000)].join(), n);
  for (const l of pedidos.values()) s.push({ t: l[0].creado, pieza: l[0].pieza, que: `${l[0].quien || 'El cliente'} pidió un cambio en ${l[0].nombre}`, mas: l.map((x) => (x.segundo == null ? '' : minuto(x.segundo) + ' ') + x.texto).join(' · ') });
  for (const x of d.recibidos) juntar(envios, dia0(x.creado) + (x.quien || ''), x);
  for (const l of envios.values()) s.push({ t: l.at(-1).creado, que: `${l[0].quien || 'El cliente'} te envió ${l.length} ${l.length === 1 ? 'archivo' : 'archivos'}`, mas: '' });
  return s.sort((a, b) => b.t - a.t);
}

export function Historial({ id }) {
  const [modo, poner] = useState('mes'), [ancla, mover] = useState(() => dia0(Date.now())), [f, filtrar] = useState(''), [dia, elegir] = useState(null), [listo, guardar] = useState(null);
  const r = periodo(modo, ancla), [d, , error] = useDatos(`equipo/clientes/${id}/historial?desde=${r.desde}&hasta=${r.hasta}`);
  const limpiar = () => { elegir(null); guardar(null); };
  const pasar = (n) => { const a = new Date(ancla); mover(modo === 'mes' ? +new Date(a.getFullYear(), a.getMonth() + n, 1) : +new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7 * n)); limpiar(); };
  const dias = [], hoy = dia0(Date.now());
  for (let x = new Date(r.desde); +x < r.hasta; x.setDate(x.getDate() + 1)) dias.push(+x);
  const huecos = (new Date(r.desde).getDay() + 6) % 7;
  const vale = (p, t) => (!f || p.grupo === f) && (dia == null || dia0(t) === dia);
  const piezas = d?.piezas.filter((p) => vale(p, p.entregada)) || [], ajustes = d?.ajustes.filter((a) => vale(a, a.publicada)) || [];
  const grupo = d && new Map([...d.piezas, ...d.ajustes].map((p) => [p.id, p.grupo]));
  const eventos = d ? sucesos(d, r).filter((s) => (dia == null || dia0(s.t) === dia) && (!f || grupo.get(s.pieza) === f)) : [];

  async function informe() {
    const { crearInforme } = await import('./informe.js');
    const { bytes, nombre } = await crearInforme(d, r, modo), archivo = new File([bytes], nombre, { type: 'application/pdf' });
    // En el celular se guarda o se manda por WhatsApp con el menú de compartir, que pide un segundo toque.
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [archivo] })) return guardar(archivo);
    const url = URL.createObjectURL(archivo), a = document.createElement('a');
    a.href = url; a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); decir('Informe descargado');
  }
  const compartir = () => navigator.share({ files: [listo] }).catch((e) => { if (e.name !== 'AbortError') throw new Error('No se pudo compartir. Intenta otra vez.'); });

  return html`<div class="fila envuelve"><a class="redondo" href=${'#/c/' + id} aria-label="Volver al negocio"><${I} d="atras" /></a><div class="crece"><h1 style="font-size:25px">Historial</h1><span class="gris">${d?.cliente.nombre || ''}</span></div>
      <div class="acciones">${listo ? html`<${Accion} key="b" clase="medio" al=${compartir}><${I} d="sube" />Guardar o enviar<//>` : html`<${Accion} key="a" clase="medio" disabled=${!d || !(d.piezas.length + d.ajustes.length)} al=${informe}><${I} d="baja" />Informe ${modo === 'mes' ? 'del mes' : 'de la semana'}<//>`}</div></div>
    <div class="fila envuelve entre"><div class="segmento" style="width:220px">${[['mes', 'Mes'], ['semana', 'Semana']].map(([k, n]) => html`<button aria-pressed=${modo === k ? 'true' : 'false'} onClick=${() => { poner(k); limpiar(); }}>${n}</button>`)}</div>
      <div class="fila" style="gap:6px"><button class="redondo" aria-label="Anterior" onClick=${() => pasar(-1)}><${I} d="atras" /></button><strong class="centro" style="min-width:170px" aria-live="polite">${r.nombre}</strong><button class="redondo" aria-label="Siguiente" disabled=${r.hasta > Date.now()} onClick=${() => pasar(1)}><${I} d="sigue" /></button></div></div>
    ${!d ? html`<p class="gris" role="status">${error || 'Abriendo'}</p>` : html`
    <div class="cuentas">${Object.keys(VARIOS).map((k) => { const n = d.piezas.filter((p) => p.grupo === k).length; return html`<button aria-pressed=${f === k ? 'true' : 'false'} onClick=${() => filtrar(f === k ? '' : k)}><b>${n}</b>${(n === 1 ? CLASE : VARIOS)[k]}</button>`; })}</div>
    <div class="meses">${['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map((x) => html`<span>${x}</span>`)}${Array.from({ length: huecos }, () => html`<div></div>`)}
      ${dias.map((t) => {
        const e = d.piezas.filter((p) => dia0(p.entregada) === t && (!f || p.grupo === f)), a = d.ajustes.filter((p) => dia0(p.publicada) === t && (!f || p.grupo === f));
        const todo = [...e.map((p) => [p.nombre, '']), ...a.map((p) => [p.nombre, 'l'])];
        return html`<button key=${t} class=${'dia' + (t === hoy ? ' hoy' : '')} disabled=${!todo.length} aria-pressed=${dia === t ? 'true' : 'false'} aria-label=${`${largo(t)}: ${e.length} entregados, ${a.length} versiones nuevas`} onClick=${() => elegir(dia === t ? null : t)}><strong>${new Date(t).getDate()}</strong>${todo.slice(0, todo.length > 3 ? 2 : 3).map(([n, k]) => html`<i class=${k}>${n}</i>`)}${todo.length > 3 && html`<span>+${todo.length - 2}</span>`}</button>`;
      })}</div>
    <div class="fila envuelve chico gris" style="gap:18px"><span class="fila" style="gap:8px"><span style="width:14px;height:14px;border-radius:5px;background:var(--c)"></span>Entregado</span><span class="fila" style="gap:8px"><span style="width:14px;height:14px;border-radius:5px;background:var(--l)"></span>Versión nueva</span>${dia != null && html`<button class="btn s chico" style="color:var(--n)" onClick=${() => elegir(null)}>Quitar filtro del ${largo(dia)}</button>`}</div>
    <div class="tarjetas"><section class="col"><h2>Entregado (${piezas.length})</h2>${!piezas.length && html`<p class="gris">Nada entregado aquí.</p>`}
      ${piezas.map((p) => html`<a class="pieza" key=${p.id} href=${'#/pieza/' + p.id}><${Mini} src=${p.hay_mini ? `/api/archivo/${p.id}/mini?v=${p.version}` : null} clase=${p.clase} /><span class="crece"><strong style="display:block">${p.nombre}</strong><span class="gris chico">${CLASE[p.grupo]}, ${largo(p.entregada)}</span>${p.nota && html`<span class="chico" style="display:block">${p.nota}</span>`}</span><span class=${'pill ' + (p.estado === 'cambio' ? '' : p.estado === 'aprobada' ? 'l' : 'll')}>${estado(p, d.aprobaciones).corto}</span></a>`)}
      ${ajustes.length > 0 && html`<h2>Versiones nuevas (${ajustes.length})</h2>${ajustes.map((a) => html`<a class="notita" key=${a.id + a.version} href=${'#/pieza/' + a.id}><span class="crece"><strong style="display:block">${a.nombre}, versión ${a.version}</strong><span class="chico">${a.nota || 'Sin descripción'}</span></span><span class="gris chico">${largo(a.publicada)}</span></a>`)}`}</section>
      <section><h2>Lo que pasó</h2>${!eventos.length && html`<p class="gris">Sin movimientos.</p>`}${eventos.map((s) => html`<div class="suceso"><time>${new Date(s.t).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}<br />${hora(s.t)}</time><span class="crece"><strong>${s.que}</strong>${s.mas && html`<span class="gris chico" style="display:block">${s.mas}</span>`}</span></div>`)}</section></div>`}`;
}
