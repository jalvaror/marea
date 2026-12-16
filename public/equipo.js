import { html, useState, useEffect, useRef, api, subir, useDatos, useRuta, useAvisos, ir, decir, pesos, soloNumero, peso, minuto, fecha, hora, CLASE, I, Logo, Foto, Mini, Interruptor, Elegir, Hoja, Accion, Visor, Tiempo, permitirAvisos, miniatura, copiar } from './base.js';
import { Historial } from './historial.js';

const ACEPTA = { video: 'video/*,.mov', foto: 'image/*', flyer: 'image/*,application/pdf', documento: '' };
const codigoLindo = (c) => c.slice(0, 3) + ' ' + c.slice(3);
const invitacion = (c, codigo) => `Hola, ${c.nombre.split(' ')[0]}. Aquí vas a ver y descargar todo tu contenido: ${location.origin}\nTu código para entrar es ${codigoLindo(codigo)}. Sirve una sola vez y vence en dos días.`;
const estadoDe = (p) => (p.estado === 'cambio' ? ['Quiere un cambio', ''] : p.estado === 'aprobada' ? ['Aprobado', 'l'] : p.aprobaron ? ['Falta una aprobación', 'l'] : p.descargada ? ['Descargado', 'll'] : p.vista ? ['Visto', 'll'] : ['Sin abrir', 'll']);
const miniDe = (p) => (p.hay_mini ? `/api/archivo/${p.id}/mini?v=${p.version}` : null);

const Monto = ({ v, al }) => html`<label class="campo">Valor en pesos<input type="text" inputmode="numeric" placeholder="$70.000" value=${v ? pesos(v) : ''} onInput=${(e) => { const n = soloNumero(e.target.value); e.target.value = n ? pesos(n) : ''; al(n); }} /></label>`;
const Campo = ({ t, v, al, ...r }) => html`<label class="campo">${t}<input type="text" maxlength="80" value=${v} onInput=${(e) => al(e.target.value)} ...${r} /></label>`;

// ---- Subir contenido nuevo o una versión nueva
function Subir({ cliente, debeTodo, carpeta, pieza, cerrar, listo }) {
  const [clase, elegir] = useState(pieza?.grupo || 'video'), [nombre, nombrar] = useState(pieza?.nombre || ''), [nota, anotar] = useState('');
  const [original, ponerO] = useState(null), [muestra, ponerM] = useState(null), [va, avanzar] = useState(null);
  const [pago, pagar] = useState(true), [valor, valer] = useState(0);
  const yaDebe = pieza ? pieza.debe != null : debeTodo, conMuestra = yaDebe || !pago;
  const borrador = useRef(null);
  async function enviar() {
    if (!original) throw new Error('Elige el archivo original');
    if (!nombre.trim()) throw new Error('Escribe el nombre');
    if (conMuestra && !muestra) throw new Error('Falta la muestra con marca de agua');
    if (!pago && !valor) throw new Error('Escribe cuánto debe pagar');
    const partes = [['original', original, original.name], ...(conMuestra ? [['muestra', muestra, muestra.name]] : [])];
    if (clase !== 'documento') {
      avanzar(0);
      const a = await miniatura(original); if (a) partes.push(['mini', a, 'mini.jpg']);
      const b = conMuestra && (await miniatura(muestra)); if (b) partes.push(['mini_muestra', b, 'mini.jpg']);
    }
    const total = partes.reduce((s, x) => s + x[1].size, 0); let hecho = 0;
    avanzar(0);
    try {
      // Si algo se corta, al reintentar se sigue con el mismo borrador.
      borrador.current ||= pieza ? await api('POST', `equipo/piezas/${pieza.id}/version`, {}) : await api('POST', 'equipo/piezas', { cliente: cliente.id, clase: clase === 'flyer' ? 'foto' : clase, flyer: clase === 'flyer', nombre, nota, carpeta });
      const { id, version } = borrador.current;
      for (const [tipo, f, n] of partes) { await subir(`equipo/piezas/${id}/archivo?version=${version}&tipo=${tipo}`, f, n, (x) => avanzar((hecho + x * f.size) / total)); hecho += f.size; }
      if (!pieza) await api('PATCH', `equipo/piezas/${id}`, { nombre, nota });
      await api('POST', `equipo/piezas/${id}/publicar`, { version, monto: pago ? undefined : valor, cambio: pieza ? nota : undefined });
      decir(`Enviado a ${cliente.nombre}`); listo(id);
    } finally { avanzar(null); }
  }
  const Archivo = ({ t, f, al }) => html`<${Elegir} clase="soltar baja" acepta=${ACEPTA[clase]} al=${al}><${I} d=${f ? 'ok' : 'sube'} />${f ? html`<span>${f.name}<span class="gris chico" style="display:block">${peso(f.size)}. Toca para cambiarlo</span></span>` : t}<//>`;
  return html`<${Hoja} titulo=${pieza ? `Nueva versión de ${pieza.nombre}` : `Subir para ${cliente.nombre}`} cerrar=${() => (va == null ? cerrar() : decir('Espera a que termine de subir'))}>
    ${!pieza && html`<div class="segmento cuatro">${Object.keys(CLASE).map((k) => html`<button aria-pressed=${k === clase ? 'true' : 'false'} disabled=${va != null} onClick=${() => { elegir(k); ponerO(null); ponerM(null); borrador.current = null; }}>${CLASE[k]}</button>`)}</div>
      <${Campo} t="Nombre" v=${nombre} al=${nombrar} placeholder="Reel de lanzamiento" maxlength="120" />`}
    <${Archivo} t="Elegir el original" f=${original} al=${(f) => { ponerO(f); if (!nombre) nombrar(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 120)); }} />
    ${!yaDebe && !pieza && html`<div class="fila entre"><div><strong>Ya pagó</strong><div class="gris chico">Puede descargar el original</div></div><${Interruptor} si=${pago} nombre="Ya pagó" al=${() => pagar(!pago)} /></div>`}
    ${!pago && html`<${Monto} v=${valor} al=${valer} />`}
    ${conMuestra && html`<${Archivo} t="Elegir la muestra con marca de agua" f=${muestra} al=${ponerM} /><p class="gris chico">Hasta que pague, solo verá la muestra.</p>`}
    <label class="campo">${pieza ? '¿Qué cambiaste?' : 'Descripción para el cliente'}<span class="gris chico" style="font-weight:400">Opcional. También sale en el informe.</span><textarea rows="2" maxlength="500" placeholder=${pieza ? 'Música más suave y logo más grande' : 'Video de 30 segundos para la promo'} value=${nota} onInput=${(e) => anotar(e.target.value)}></textarea></label>
    ${va != null && html`<div class="barra" role="progressbar" aria-label="Subiendo" aria-valuenow=${Math.round(va * 100)}><i style=${`width:${va * 100}%`}></i></div>`}
    <${Accion} al=${enviar}>${va != null ? `Subiendo ${Math.round(va * 100)} %` : 'Enviar al cliente'}<//>
    ${va == null && html`<button class="btn s medio" onClick=${cerrar}>Cancelar</button>`}<//>`;
}

// ---- Cobro
function Cobrar({ d, cerrar, listo }) {
  const [que, elegir] = useState(''), [id, poner] = useState(''), [valor, valer] = useState(0);
  const opciones = d.piezas.filter((p) => p.clase === que && p.debe == null);
  const sinMuestra = que === 'todo' ? d.piezas.filter((p) => !p.hay_muestra).length : opciones.some((p) => p.id === id && !p.hay_muestra) ? 1 : 0;
  return html`<${Hoja} titulo="¿Qué falta por pagar?" cerrar=${cerrar}>
    <div class="segmento">${[['video', 'Un video'], ['foto', 'Una foto'], ['documento', 'Un doc.'], ['todo', 'Todo']].map(([k, n]) => html`<button aria-pressed=${que === k ? 'true' : 'false'} onClick=${() => { elegir(k); poner(''); }}>${n}</button>`)}</div>
    ${que && que !== 'todo' && (opciones.length ? html`<label class="campo">¿Cuál?<select value=${id} onChange=${(e) => poner(e.target.value)}><option value="">Elige</option>${opciones.map((p) => html`<option value=${p.id}>${p.nombre}</option>`)}</select></label>` : html`<p class="gris">No hay ninguno sin cobrar.</p>`)}
    <${Monto} v=${valor} al=${valer} />
    ${sinMuestra > 0 && html`<p class="nota">${sinMuestra === 1 ? 'Falta subir la muestra' : `Faltan ${sinMuestra} muestras`} con marca de agua. Mientras tanto el cliente no podrá verlo.</p>`}
    <p class="gris chico">El cliente no podrá descargarlo hasta que marques el pago.</p>
    <${Accion} disabled=${!que || !valor || (que !== 'todo' && !id)} al=${async () => { await api('POST', `equipo/clientes/${d.cliente.id}/deuda`, { pieza: que === 'todo' ? null : id, monto: valor }); listo(); }}>Guardar cobro<//>
    <button class="btn s medio" onClick=${cerrar}>Cancelar</button><//>`;
}

function Codigo({ cliente, codigo, cerrar }) {
  return html`<${Hoja} titulo=${`Código de ${cliente.nombre}`} cerrar=${cerrar}><div class="nota centro sora" style="font-size:42px;padding:24px">${codigoLindo(codigo)}</div><p class="gris">Es solo para ${cliente.nombre}, sirve una vez y vence en dos días. Si usa otro celular o computador, genérale otro código.</p>
    <button class="btn" onClick=${() => copiar(invitacion(cliente, codigo))}><${I} d="copia" />Copiar invitación</button><button class="btn s medio" onClick=${cerrar}>Listo</button><//>`;
}

function NuevoCliente({ cerrar, listo }) {
  const [nombre, n] = useState(''), [negocio, g] = useState(''), [cargo, k] = useState(''), [foto, f] = useState(null), [pago, p] = useState(true), [valor, v] = useState(0), [hecho, h] = useState(null);
  if (hecho) return html`<${Codigo} cliente=${{ nombre }} codigo=${hecho.codigo} cerrar=${cerrar} />`;
  return html`<${Hoja} titulo="Nuevo cliente" cerrar=${cerrar}>
    <${Campo} t="Negocio" v=${negocio} al=${g} /><div class="dos"><${Campo} t="Quién aprueba" placeholder="Andrés Gil" v=${nombre} al=${n} /><${Campo} t="Cargo (opcional)" placeholder="Dueño" maxlength="60" v=${cargo} al=${k} /></div>
    <${Elegir} clase="soltar baja" acepta="image/*" al=${f}><${I} d=${foto ? 'ok' : 'persona'} />${foto ? 'Foto elegida' : 'Agregar foto o logo (opcional)'}<//>
    <div class="fila entre"><div><strong>Ya pagó</strong><div class="gris chico">Puede descargar todo</div></div><${Interruptor} si=${pago} nombre="Ya pagó" al=${() => p(!pago)} /></div>
    ${!pago && html`<${Monto} v=${valor} al=${v} />`}
    <${Accion} disabled=${!nombre.trim() || !negocio.trim() || (!pago && !valor)} al=${async () => {
      const r = await api('POST', 'equipo/clientes', { nombre, negocio, cargo, pago, monto: valor });
      if (foto) await subir(`equipo/clientes/${r.id}/foto`, (await miniatura(foto)) || foto, 'foto.jpg').catch((e) => decir(e.message));
      h(r); listo(r.id);
    }}>Crear y generar código<//><button class="btn s medio" onClick=${cerrar}>Cancelar</button><//>`;
}

// ---- Una persona del negocio: dueño, encargado de redes, diseñador...
function Persona({ idCliente, de, cerrar, listo, dar, mostrar }) {
  const [nombre, n] = useState(de.nombre), [cargo, k] = useState(de.cargo), [decide, x] = useState(!!de.decide);
  return html`<${Hoja} titulo=${de.id ? de.nombre : 'Agregar persona'} cerrar=${cerrar}>
    <${Campo} t="Nombre" placeholder="Nico" v=${nombre} al=${n} /><${Campo} t="Cargo (opcional)" placeholder="Maneja las redes" maxlength="60" v=${cargo} al=${k} />
    <div class="fila entre"><div><strong>Su aprobación es la final</strong><div class="gris chico">${decide ? 'Cuando aprueba, el contenido queda aprobado' : 'Puede aprobar, pero falta que apruebe quien decide'}</div></div><${Interruptor} si=${decide} nombre="Su aprobación es la final" al=${() => x(!decide)} /></div>
    <${Accion} disabled=${!nombre.trim()} al=${async () => {
      if (de.id) { await api('PATCH', 'equipo/gente/' + de.id, { nombre, cargo, decide }); return listo(); }
      const r = await api('POST', `equipo/clientes/${idCliente}/gente`, { nombre, cargo, decide }); mostrar({ codigo: r.codigo, para: { nombre } });
    }}>${de.id ? 'Guardar' : 'Crear y generar código'}<//>
    ${de.id && !!de.activo && html`<${Accion} clase="s medio" al=${() => dar(de)}>Código para otro dispositivo<//>`}
    ${de.id && html`<${Accion} clase="rojo medio" al=${async () => { if (de.activo && !confirm(`¿Quitar el acceso a ${de.nombre}? Saldrá de todos sus dispositivos.`)) return; await api('POST', `equipo/gente/${de.id}/acceso`, { activo: !de.activo }); listo(); }}>${de.activo ? 'Quitar acceso' : 'Devolver acceso'}<//>`}<//>`;
}

// ---- Un cliente
function Ficha({ id, refrescar }) {
  const [d, traer, error] = useDatos('equipo/clientes/' + id), [hoja, abrir] = useState(null), [pide, pedir] = useState('');
  if (!d) return html`<p class="gris" role="status">${error || 'Abriendo'}</p>`;
  const c = d.cliente, debe = d.deudas.reduce((s, x) => s + x.monto, 0), listo = () => { abrir(null); traer(); refrescar(); };
  const dar = async (g) => { const r = await api('POST', `equipo/gente/${g.id}/codigo`, {}); abrir({ codigo: r.codigo, para: g }); traer(); };
  return html`<div class="col" style="gap:22px">
    <div class="fila envuelve"><a class="redondo solo-movil" href="#/" aria-label="Volver a clientes"><${I} d="atras" /></a>
      <span style="position:relative"><${Foto} de=${c} t=${64} /><span style="position:absolute;right:-14px;bottom:-12px"><${Elegir} clase="redondo" acepta="image/*" al=${async (f) => { try { await subir(`equipo/clientes/${id}/foto`, (await miniatura(f)) || f, 'foto.jpg'); listo(); } catch (e) { decir(e.message); } }}><span class="oculto">Cambiar foto</span><${I} d="lapiz" t=${18} /><//></span></span>
      <div class="crece" style="padding-left:10px"><h1 style="font-size:25px">${c.nombre}</h1><span class="gris">${d.gente.filter((g) => g.activo).map((g) => g.nombre).join(', ')}</span></div>
      <button class="redondo" aria-label="Editar nombre" onClick=${() => abrir({ editar: true, negocio: c.nombre })}><${I} d="lapiz" /></button>
      <div class="acciones"><a class="btn s medio" href=${'#/historial/' + id}><${I} d="calendario" />Historial</a>${c.activo && html`<button class="btn medio" onClick=${() => abrir('subir')}><${I} d="sube" />Subir contenido</button>`}</div></div>
    <div class="tarjetas">
      <section class="caja"><div class="fila entre"><div><h2>Ya pagó</h2><span class="gris chico">${debe ? `Debe ${pesos(debe)}` : 'Está al día y puede descargar'}</span></div>
          <${Interruptor} si=${!debe} nombre="Ya pagó" al=${() => (debe ? abrir('pagos') : abrir('cobrar'))} /></div>
        ${d.deudas.map((x) => html`<div class="fila"><span class="crece">${x.nombre || 'Todo el contenido'}<strong style="display:block">${pesos(x.monto)}</strong></span><button class="btn chico n" onClick=${() => abrir({ pagada: x })}>Ya pagó</button></div>`)}
        ${debe > 0 && html`<button class="btn chico s" onClick=${() => abrir('cobrar')}>Agregar otro cobro</button>`}</section>
      <section class="caja"><div><h2>Personas</h2><span class="gris chico">${c.activo ? 'Cada una entra con su propio código y todas ven lo mismo' : 'El negocio no puede entrar'}</span></div>
        ${d.gente.map((g) => html`<div class="fila" key=${g.id}><${Foto} de=${g} t=${46} /><span class="crece"><strong style="display:block">${g.nombre}</strong><span class="gris chico">${[g.cargo, !g.activo ? 'sin acceso' : g.codigo ? 'código ' + codigoLindo(g.codigo) : g.dispositivos ? `${g.dispositivos} ${g.dispositivos === 1 ? 'dispositivo' : 'dispositivos'}` : g.entro ? 'sin dispositivo' : 'no ha entrado', g.activo && g.decide && 'aprueba'].filter(Boolean).join(' · ')}</span></span>
          ${c.activo && !!g.activo && (g.codigo ? html`<button class="redondo" aria-label=${'Copiar invitación de ' + g.nombre} onClick=${() => copiar(invitacion(g, g.codigo))}><${I} d="copia" t=${18} /></button>` : html`<${Accion} clase="chico s" aria-label=${'Código para ' + g.nombre} al=${() => dar(g)}>Código<//>`)}
          <button class="redondo" aria-label=${'Opciones de ' + g.nombre} onClick=${() => abrir({ persona: { ...g } })}><${I} d="menu" g=${3.5} /></button></div>`)}
        <div class="fila envuelve">${c.activo && html`<button class="btn chico s" onClick=${() => abrir({ persona: { nombre: '', cargo: '', decide: 0, activo: 1 } })}><${I} d="mas" t=${18} />Agregar persona</button>`}<button class="btn chico rojo" onClick=${() => abrir('acceso')}>${c.activo ? 'Quitar acceso a todos' : 'Devolver acceso'}</button></div></section>
    </div>
    <section class="col"><h2>Contenido</h2>${!d.piezas.length && html`<p class="gris">Todavía no has subido nada.</p>`}
      ${d.piezas.map((p) => { const [t, k] = estadoDe(p); return html`<a class="pieza" key=${p.id} href=${'#/pieza/' + p.id}><${Mini} src=${miniDe(p)} clase=${p.clase} /><span class="crece"><strong style="display:block">${p.nombre}</strong><span class="gris chico">${CLASE[p.grupo]}, ${fecha(p.publicada)}${p.debe != null ? `, debe ${pesos(p.debe)}` : ''}</span>${p.debe != null && !p.hay_muestra && html`<strong class="chico" style="display:block">Falta la muestra</strong>`}</span><span class=${'pill ' + k}>${t}</span></a>`; })}</section>
    <section class="col"><h2>Pedirle algo</h2>${d.pedidos.map((p) => html`<div class="fila nota"><span class="crece">${p.texto}<span class="gris chico" style="display:block">Esperando, ${fecha(p.creado)}</span></span><${Accion} clase="chico w" al=${async () => { await api('POST', `equipo/pedidos/${p.id}/hecho`, {}); traer(); }}>Ya está<//></div>`)}
      <div class="fila envuelve"><input class="crece" style="flex-basis:220px" type="text" maxlength="300" aria-label="Qué necesitas del cliente" placeholder="Las fotos del local" value=${pide} onInput=${(e) => pedir(e.target.value)} /><${Accion} clase="s medio" disabled=${!pide.trim()} al=${async () => { await api('POST', `equipo/clientes/${id}/pedido`, { texto: pide }); pedir(''); traer(); }}>Pedir<//></div></section>
    <section class="col"><h2>Lo que te envió</h2>${!d.recibidos.length && html`<p class="gris">Nada por ahora.</p>`}${d.recibidos.map((r) => html`<${Recibido} key=${r.id} r=${r} listo=${traer} />`)}</section>
    ${hoja === 'subir' && html`<${Subir} cliente=${c} debeTodo=${d.deudas.some((x) => !x.pieza)} cerrar=${() => abrir(null)} listo=${listo} />`}
    ${hoja === 'cobrar' && html`<${Cobrar} d=${d} cerrar=${() => abrir(null)} listo=${listo} />`}
    ${(hoja === 'pagos' || hoja?.pagada) && html`<${Hoja} titulo="¿Confirmas el pago?" cerrar=${() => abrir(null)}><p>${c.nombre} podrá descargar el original${hoja.pagada ? ` de ${hoja.pagada.nombre || 'todo el contenido'}` : ' de todo lo que debía'}.</p><div class="nota fila entre"><span>Recibido</span><strong class="sora" style="font-size:24px">${pesos(hoja.pagada ? hoja.pagada.monto : debe)}</strong></div>
      <${Accion} al=${async () => { for (const x of hoja.pagada ? [hoja.pagada] : d.deudas) await api('POST', `equipo/deudas/${x.id}/pagada`, {}); listo(); }}>Sí, ya pagó<//><button class="btn s medio" onClick=${() => abrir(null)}>Todavía no</button><//>`}
    ${hoja === 'acceso' && html`<${Hoja} titulo=${c.activo ? '¿Quitar el acceso?' : '¿Devolver el acceso?'} cerrar=${() => abrir(null)}><p>${c.activo ? `Todas las personas de ${c.nombre} saldrán de Marea. Los archivos no se borran.` : 'Después genera un código para cada persona.'}</p><${Accion} clase=${c.activo ? 'n' : ''} al=${async () => { await api('POST', `equipo/clientes/${id}/acceso`, { activo: !c.activo }); listo(); }}>${c.activo ? 'Quitar acceso' : 'Devolver acceso'}<//><button class="btn s medio" onClick=${() => abrir(null)}>Cancelar</button><//>`}
    ${hoja?.codigo && html`<${Codigo} cliente=${hoja.para} codigo=${hoja.codigo} cerrar=${() => abrir(null)} />`}
    ${hoja?.editar && html`<${Hoja} titulo="Editar negocio" cerrar=${() => abrir(null)}><${Campo} t="Negocio" v=${hoja.negocio} al=${(x) => abrir({ ...hoja, negocio: x })} /><${Accion} al=${async () => { await api('PATCH', 'equipo/clientes/' + id, { negocio: hoja.negocio }); listo(); }}>Guardar<//><//>`}
    ${hoja?.persona && html`<${Persona} idCliente=${id} de=${hoja.persona} cerrar=${() => abrir(null)} listo=${listo} dar=${dar} mostrar=${(r) => { abrir(r); traer(); refrescar(); }} />`}
  </div>`;
}

function Recibido({ r, listo }) {
  return html`<div class="pieza"><${Mini} src=${/^image\//.test(r.tipo) ? `/api/recibido/${r.id}/ver` : null} clase=${r.tipo.startsWith('video') ? 'video' : 'documento'} /><span class="crece"><strong class="recorta">${r.nombre}</strong><span class="gris chico">${r.quien ? r.quien + ', ' : ''}${peso(r.peso)}, ${fecha(r.creado)}</span>${r.mensaje && html`<span class="chico" style="display:block">«${r.mensaje}»</span>`}</span>
    <a class="redondo" href=${`/api/recibido/${r.id}/descargar`} download aria-label=${'Descargar ' + r.nombre}><${I} d="baja" /></a><button class="redondo" aria-label=${'Enviar a la papelera ' + r.nombre} onClick=${async () => { if (!confirm(`¿Enviar ${r.nombre} a la papelera?`)) return; try { await api('POST', `equipo/recibidos/${r.id}/papelera`, {}); listo(); } catch (e) { decir(e.message); } }}><${I} d="basura" /></button></div>`;
}

// ---- Una pieza con las notas del cliente
function Pieza({ id }) {
  const [d, traer, error] = useDatos('equipo/piezas/' + id), [hoja, abrir] = useState(null), [como, mirar] = useState('original'), [sube, avanzar] = useState(false);
  const video = useRef(), [t, tiempo] = useState(0), [dura, durar] = useState(0);
  if (!d) return html`<p class="gris" role="status">${error || 'Abriendo'}</p>`;
  const { pieza: p, notas, cliente: c } = d, actuales = notas.filter((n) => n.version === p.version), viejas = notas.filter((n) => n.version !== p.version), [est, k] = estadoDe(p);
  const ponerMuestra = async (f) => {
    avanzar(true);
    try {
      await subir(`equipo/piezas/${id}/archivo?version=${p.version}&tipo=muestra`, f, f.name);
      const m = p.clase !== 'documento' && (await miniatura(f)); if (m) await subir(`equipo/piezas/${id}/archivo?version=${p.version}&tipo=mini_muestra`, m, 'mini.jpg');
      decir('Muestra guardada'); traer();
    } catch (e) { decir(e.message); } finally { avanzar(false); }
  };
  const Nota = ({ n }) => html`<button class="notita" disabled=${n.segundo == null || n.version !== p.version} style="opacity:1" onClick=${() => { if (video.current) { video.current.pause(); video.current.currentTime = n.segundo; } }}>${n.segundo != null && html`<span class="segundo" style="line-height:44px">${minuto(n.segundo)}</span>`}<span class="crece">${n.texto}${n.quien && html`<span class="gris chico" style="display:block">${n.quien}</span>`}</span></button>`;
  return html`<div class="col" style="gap:22px"><div class="fila envuelve"><a class="redondo" href=${'#/c/' + c.id} aria-label=${'Volver a ' + c.nombre}><${I} d="atras" /></a><div class="crece"><h1 style="font-size:25px">${p.nombre}</h1><span class="gris">${c.nombre}, versión ${p.version}</span></div><span class=${'pill ' + k}>${est}</span></div>
    <div class="detalle"><div class="col">
      ${!!p.hay_muestra && html`<div class="segmento"><button aria-pressed=${como === 'original' ? 'true' : 'false'} onClick=${() => mirar('original')}>Original</button><button aria-pressed=${como === 'muestra' ? 'true' : 'false'} onClick=${() => mirar('muestra')}>Muestra</button></div>`}
      <div style="border-radius:20px;overflow:hidden"><${Visor} src=${p.clase === 'documento' ? null : `/api/archivo/${id}/ver?v=${p.version}${como === 'muestra' ? '&muestra' : ''}`} clase=${p.clase} nombre=${p.archivo} control=${video} alTiempo=${(v) => { tiempo(v.currentTime); durar(Number.isFinite(v.duration) ? v.duration : 0); }} />
      ${p.clase === 'video' && html`<${Tiempo} video=${video} t=${t} dura=${dura} puntos=${actuales.filter((n) => n.segundo != null).map((n) => n.segundo)} />`}</div>
      <div class="fila envuelve"><a class="btn s medio" href=${`/api/archivo/${id}/descargar`} download><${I} d="baja" />Descargar original, ${peso(p.peso)}</a><button class="btn s medio" onClick=${() => abrir({ nombre: p.nombre, nota: p.nota, flyer: !!p.flyer })}><${I} d="lapiz" />Editar</button>
        <button class="btn s medio" onClick=${() => abrir('basura')}><${I} d="basura" />Borrar</button></div></div>
    <div class="col">${p.debe != null && html`<div class="nota col" style="gap:10px"><span><strong>Debe ${pesos(p.debe)}.</strong> ${p.hay_muestra ? 'El cliente solo ve la muestra.' : 'Falta la muestra, por eso el cliente no puede verlo.'}</span><${Elegir} clase="btn w medio" acepta=${ACEPTA[p.clase]} al=${ponerMuestra}>${sube ? 'Subiendo' : p.hay_muestra ? 'Cambiar la muestra' : 'Subir la muestra'}<//></div>`}
      <section class="caja" style="padding:14px 16px;gap:12px">${d.gente.map((g) => html`<div class="fila" key=${g.id}><${Foto} de=${g} t=${40} /><span class="crece"><strong style="display:block">${g.nombre}</strong><span class="gris chico">${[g.cargo, g.decide ? 'decide' : '', g.descargada ? 'descargó' : ''].filter(Boolean).join(' · ')}</span></span><span class=${'pill ' + (g.pidio ? '' : g.aprobada ? 'l' : 'll')}>${g.pidio ? 'Pidió un cambio' : g.aprobada ? 'Aprobó' : g.vista ? 'Ya lo vio' : 'Sin abrir'}</span></div>`)}</section>
      <h2>${actuales.length ? 'Lo que pide el cliente' : 'El cliente no ha pedido cambios'}</h2>${actuales.map((n) => html`<${Nota} key=${n.id} n=${n} />`)}
      <button class=${'btn' + (p.estado === 'cambio' ? '' : ' s')} onClick=${() => abrir('version')}><${I} d="sube" />Subir nueva versión</button>
      ${viejas.length > 0 && html`<h2>Versiones anteriores</h2>${viejas.map((n) => html`<${Nota} key=${n.id} n=${n} />`)}`}</div></div>
    ${hoja === 'version' && html`<${Subir} cliente=${c} pieza=${p} cerrar=${() => abrir(null)} listo=${() => { abrir(null); traer(); }} />`}
    ${hoja === 'basura' && html`<${Hoja} titulo="¿Enviar a la papelera?" cerrar=${() => abrir(null)}><p>${c.nombre} dejará de verlo. Lo puedes restaurar desde Archivos.</p><${Accion} clase="n" al=${async () => { await api('POST', `equipo/piezas/${id}/papelera`, {}); ir('c/' + c.id); }}>Enviar a la papelera<//><button class="btn s medio" onClick=${() => abrir(null)}>Cancelar</button><//>`}
    ${hoja?.nombre !== undefined && html`<${Hoja} titulo="Editar" cerrar=${() => abrir(null)}><${Campo} t="Nombre" v=${hoja.nombre} maxlength="120" al=${(x) => abrir({ ...hoja, nombre: x })} />${p.clase !== 'video' && html`<div class="fila entre"><div><strong>Es un flyer</strong><div class="gris chico">Se cuenta como flyer en el historial</div></div><${Interruptor} si=${hoja.flyer} nombre="Es un flyer" al=${() => abrir({ ...hoja, flyer: !hoja.flyer })} /></div>`}<label class="campo">Descripción para el cliente<textarea rows="3" maxlength="500" value=${hoja.nota} onInput=${(e) => abrir({ ...hoja, nota: e.target.value })}></textarea></label><${Accion} al=${async () => { await api('PATCH', 'equipo/piezas/' + id, { nombre: hoja.nombre, nota: hoja.nota, flyer: hoja.flyer }); abrir(null); traer(); }}>Guardar<//><//>`}
  </div>`;
}

// ---- Archivos
function Raices() {
  const [d, , error] = useDatos('equipo/carpetas');
  return html`<h1>Archivos</h1>${!d ? html`<p class="gris" role="status">${error || 'Abriendo'}</p>` : html`<div class="rejilla">${d.carpetas.map((k) => html`<a class="carpeta" href=${'#/archivos/' + k.id}><${I} d="carpeta" /><span class="crece"><span class="recorta">${k.nombre}</span><span class="gris chico recorta" style="font-weight:400">${k.cuantos} ${k.cuantos === 1 ? 'archivo' : 'archivos'}</span></span></a>`)}</div>${!d.carpetas.length && html`<p class="gris">Cada cliente que crees tendrá su carpeta aquí.</p>`}`}`;
}
function Carpeta({ id }) {
  const [d, traer, error] = useDatos('equipo/carpetas/' + id), [hoja, abrir] = useState(null), [basura, verBasura] = useState(false);
  if (!d) return html`<p class="gris" role="status">${error || 'Abriendo'}</p>`;
  const k = d.carpeta, porId = Object.fromEntries(d.todas.map((x) => [x.id, x])), ruta = [];
  for (let x = porId[k.id]; x; x = porId[x.madre]) ruta.unshift(x);
  const hijas = d.todas.filter((x) => x.madre === k.id), fija = k.especial === 'recibidos', listo = () => { abrir(null); traer(); };
  const restaurar = async (tabla, x) => { await api('POST', `equipo/${tabla}/${x.id}/papelera`, { restaurar: true }); traer(); };
  const nBasura = d.papelera.length + d.papeleraRecibidos.length;
  return html`<nav class="ruta" aria-label="Ubicación"><a href="#/archivos">Archivos</a>${ruta.map((x, i) => html`<span>/</span>${i === ruta.length - 1 ? html`<span>${x.nombre}</span>` : html`<a href=${'#/archivos/' + x.id}>${x.nombre}</a>`}`)}</nav>
    <div class="fila envuelve"><h1 class="crece">${k.nombre}</h1>${!fija && html`<button class="btn s chico" onClick=${() => abrir({ crear: '' })}><${I} d="mas" />Nueva carpeta</button><button class="btn s chico" onClick=${() => abrir({ renombrar: k.nombre })}><${I} d="lapiz" />Cambiar nombre</button>${!k.especial && html`<button class="btn s chico" onClick=${() => abrir({ borrar: true })}><${I} d="basura" />Borrar</button>`}`}</div>
    ${hijas.length > 0 && html`<div class="rejilla">${hijas.map((x) => html`<a class="carpeta" href=${'#/archivos/' + x.id}><${I} d="carpeta" /><span class="recorta">${x.nombre}</span></a>`)}</div>`}
    ${d.piezas.length > 0 && html`<div class="rejilla">${d.piezas.map((p) => html`<div class="archivo" key=${p.id}><a href=${'#/pieza/' + p.id}><${Mini} className="tapa" src=${miniDe(p)} clase=${p.clase} /></a><div><a class="crece" href=${'#/pieza/' + p.id}><strong class="recorta">${p.nombre}</strong><span class="gris chico">${peso(p.peso)}</span></a><button class="redondo claro" aria-label=${'Mover ' + p.nombre} onClick=${() => abrir({ mover: p, a: k.id })}><${I} d="carpeta" t=${20} /></button></div></div>`)}</div>`}
    ${d.recibidos.map((r) => html`<${Recibido} key=${r.id} r=${r} listo=${traer} />`)}
    ${!hijas.length && !d.piezas.length && !d.recibidos.length && html`<p class="gris">Esta carpeta está vacía.</p>`}
    ${nBasura > 0 && html`<section class="col"><button class="btn s chico" style="align-self:flex-start" aria-expanded=${basura ? 'true' : 'false'} onClick=${() => verBasura(!basura)}><${I} d="basura" />Papelera (${nBasura})</button>${basura && [...d.papelera.map((x) => ['piezas', x]), ...d.papeleraRecibidos.map((x) => ['recibidos', x])].map(([tabla, x]) => html`<div class="linea" key=${x.id}><span class="crece">${x.nombre}</span><${Accion} clase="s chico" al=${() => restaurar(tabla, x)}>Restaurar<//></div>`)}</section>`}
    ${hoja?.crear !== undefined && html`<${Hoja} titulo="Nueva carpeta" cerrar=${() => abrir(null)}><${Campo} t="Nombre" v=${hoja.crear} al=${(x) => abrir({ crear: x })} /><${Accion} disabled=${!hoja.crear.trim()} al=${async () => { await api('POST', 'equipo/carpetas', { madre: k.id, nombre: hoja.crear }); listo(); }}>Crear<//><//>`}
    ${hoja?.renombrar !== undefined && html`<${Hoja} titulo="Cambiar nombre" cerrar=${() => abrir(null)}><${Campo} t="Nombre" v=${hoja.renombrar} al=${(x) => abrir({ renombrar: x })} /><${Accion} disabled=${!hoja.renombrar.trim()} al=${async () => { await api('PATCH', 'equipo/carpetas/' + k.id, { nombre: hoja.renombrar }); listo(); }}>Guardar<//><//>`}
    ${hoja?.borrar && html`<${Hoja} titulo="¿Borrar esta carpeta?" cerrar=${() => abrir(null)}><p>Solo se puede borrar si está vacía.</p><${Accion} clase="n" al=${async () => { await api('PATCH', 'equipo/carpetas/' + k.id, { borrar: true }); ir('archivos/' + k.madre); }}>Borrar carpeta<//><//>`}
    ${hoja?.mover && html`<${Hoja} titulo=${`Mover ${hoja.mover.nombre}`} cerrar=${() => abrir(null)}><label class="campo">¿A qué carpeta?<select value=${hoja.a} onChange=${(e) => abrir({ ...hoja, a: e.target.value })}>${d.todas.filter((x) => x.especial !== 'recibidos').map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select></label><${Accion} al=${async () => { await api('PATCH', 'equipo/piezas/' + hoja.mover.id, { carpeta: hoja.a }); listo(); }}>Mover<//><//>`}`;
}

// ---- Personas y ajustes
function Personas({ d, traer, salir }) {
  const [hoja, abrir] = useState(null), [tel, poner] = useState(d.whatsapp), admin = d.yo.rol === 'admin';
  const permiso = 'Notification' in self && Notification.permission === 'granted';
  return html`<h1>Equipo</h1><div class="tarjetas"><section class="caja"><h2>Personas</h2>${d.personas.map((u) => html`<div class="fila"><${Foto} de=${u} t=${46} /><span class="crece"><strong style="display:block">${u.nombre}</strong><span class="gris chico">${u.rol === 'admin' ? 'Administra el equipo' : u.listo ? 'Clientes, archivos y pagos' : 'Todavía no ha entrado'}</span></span>${admin && u.rol !== 'admin' && html`<button class="redondo" aria-label=${'Opciones de ' + u.nombre} onClick=${() => abrir({ persona: u })}><${I} d="menu" g=${3.5} /></button>`}</div>`)}
      ${admin && html`<button class="btn s medio" onClick=${() => abrir({ nombre: '', correo: '' })}><${I} d="mas" />Invitar a alguien</button>`}</section>
    <section class="caja"><h2>WhatsApp para pagos</h2><p class="gris chico">Aquí llega el cliente cuando toca Hablar con el equipo.</p><input type="tel" aria-label="Número de WhatsApp" placeholder="57 300 000 0000" value=${tel} disabled=${!admin} onInput=${(e) => poner(e.target.value)} />${admin && html`<${Accion} clase="s medio" al=${async () => { await api('POST', 'equipo/ajustes', { whatsapp: tel }); decir('Guardado'); traer(); }}>Guardar<//>`}
      ${!permiso && html`<${Accion} clase="s medio" al=${async () => { await permitirAvisos(); decir('Avisos activados'); traer(); }}><${I} d="campana" />Activar avisos aquí<//>`}<button class="btn rojo medio" onClick=${salir}>Cerrar sesión</button></section></div>
    ${hoja?.nombre !== undefined && !hoja.enlace && html`<${Hoja} titulo="Invitar al equipo" cerrar=${() => abrir(null)}><${Campo} t="Nombre" v=${hoja.nombre} al=${(x) => abrir({ ...hoja, nombre: x })} /><${Campo} t="Correo" type="email" maxlength="120" v=${hoja.correo} al=${(x) => abrir({ ...hoja, correo: x })} /><p class="gris chico">Con el enlace, cada persona elige su propia contraseña.</p><${Accion} al=${async () => { const r = await api('POST', 'equipo/personas', hoja); abrir({ nombre: hoja.nombre, enlace: `${location.origin}/#/invitacion/${r.token}` }); traer(); }}>Crear enlace<//><//>`}
    ${hoja?.enlace && html`<${Hoja} titulo=${`Enlace para ${hoja.nombre}`} cerrar=${() => abrir(null)}><p class="nota" style="word-break:break-all">${hoja.enlace}</p><p class="gris">Sirve una sola vez y vence en dos días. Envíaselo solo a esa persona.</p><button class="btn" onClick=${() => copiar(hoja.enlace)}><${I} d="copia" />Copiar enlace</button><//>`}
    ${hoja?.persona && html`<${Hoja} titulo=${hoja.persona.nombre} cerrar=${() => abrir(null)}><${Accion} clase="s medio" al=${async () => { const r = await api('POST', 'equipo/personas', { nombre: hoja.persona.nombre, correo: hoja.persona.correo }); abrir({ nombre: hoja.persona.nombre, enlace: `${location.origin}/#/invitacion/${r.token}` }); }}>Enlace para elegir otra contraseña<//><${Accion} clase="n medio" al=${async () => { if (!confirm(`¿Quitar a ${hoja.persona.nombre} del equipo? Dejará de entrar de inmediato.`)) return; await api('DELETE', 'equipo/personas/' + hoja.persona.id); abrir(null); traer(); }}>Quitar del equipo<//><//>`}`;
}

function Avisos({ d, cerrar }) {
  return html`<${Hoja} titulo="Avisos" cerrar=${cerrar}>${!d.avisos.length && html`<p class="gris">Nada por ahora.</p>`}${d.avisos.map((a) => html`<button class="notita" key=${a.id} onClick=${() => { cerrar(); ir(a.pieza ? 'pieza/' + a.pieza : a.cliente ? 'c/' + a.cliente : ''); }}><span class="crece"><strong style="display:block">${a.titulo}</strong><span class="chico">${a.texto}</span><span class="gris chico" style="display:block">${fecha(a.creado)}, ${hora(a.creado)}</span></span><${I} d="sigue" /></button>`)}<button class="btn s medio" onClick=${cerrar}>Cerrar</button><//>`;
}

function Clientes({ d, id, traer }) {
  const [nuevo, abrir] = useState(false), [busca, buscar] = useState('');
  const limpio = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lista = d.clientes.filter((c) => limpio(c.nombre + ' ' + c.gente).includes(limpio(busca)));
  const ancho = matchMedia('(min-width:901px)').matches, ver = id || (ancho && d.clientes[0]?.id);
  const cambio = d.avisos.find((a) => a.tipo === 'cambio' && a.id > d.yo.visto);
  return html`${cambio && !id && html`<div class="franja"><${I} d="chat" t=${28} /><span class="crece" style="flex-basis:220px"><strong style="display:block">${cambio.titulo}</strong>${cambio.texto}</span><a class="btn n chico" href=${'#/pieza/' + cambio.pieza}>Ver el cambio</a></div>`}
    <div class=${'partes' + (id ? ' abierto' : '')}><div class="lista col"><div class="fila entre"><h1>Clientes</h1><button class="btn chico" onClick=${() => abrir(true)}><${I} d="mas" />Nuevo</button></div>
      ${d.clientes.length > 6 && html`<input type="text" aria-label="Buscar cliente" placeholder="Buscar" value=${busca} onInput=${(e) => buscar(e.target.value)} />`}
      ${!d.clientes.length && html`<p class="gris">Crea tu primer cliente para empezar.</p>`}
      <div>${lista.map((c) => html`<a class="cli" key=${c.id} href=${'#/c/' + c.id} aria-current=${ver === c.id ? 'true' : undefined}><${Foto} de=${c} /><span class="crece"><strong>${c.nombre}</strong><span class="gris chico recorta">${!c.activo ? 'Sin acceso' : c.cambios ? 'Quiere un cambio' : c.debe ? 'Debe ' + pesos(c.debe) : c.gente}</span></span>${c.cambios > 0 && html`<span class="pill">${c.cambios}</span>`}</a>`)}</div></div>
      ${ver ? html`<${Ficha} key=${ver} id=${ver} refrescar=${traer} />` : html`<div></div>`}</div>
    ${nuevo && html`<${NuevoCliente} cerrar=${() => abrir(false)} listo=${(x) => { traer(); ir('c/' + x); }} />`}`;
}

export function Equipo({ salir }) {
  const [d, traer, error] = useDatos('equipo/inicio'), [que, id] = useRuta(), [avisos, abrir] = useState(false);
  const globo = useAvisos(d, (a) => ir(a.pieza ? 'pieza/' + a.pieza : a.cliente ? 'c/' + a.cliente : ''));
  if (!d) return html`<div class="movil"><div class="hecho"><${Logo} t=${72} /><p class="gris" role="status">${error || 'Abriendo'}</p>${error && html`<button class="btn s medio" onClick=${traer}>Intentar otra vez</button>`}</div></div>`;
  const nuevos = d.avisos.filter((a) => a.id > d.yo.visto).length;
  const cerrarAvisos = () => { abrir(false); if (nuevos) api('POST', 'avisos/vistos', { hasta: d.avisos[0].id }).then(traer, () => {}); };
  const en = que === 'archivos' ? 'archivos' : que === 'equipo' ? 'equipo' : '';
  return html`${globo}<header class="panel-arriba"><a class="fila marca" href="#/"><${Logo} /><span class="sora" style="font-size:20px">Marea</span></a><nav aria-label="Principal">${[['', 'Clientes'], ['archivos', 'Archivos'], ['equipo', 'Equipo']].map(([r, n]) => html`<a href=${'#/' + r} aria-current=${en === r ? 'page' : undefined}>${n}</a>`)}</nav>
    <button class="redondo cuenta" aria-label=${nuevos ? `Avisos, ${nuevos} sin leer` : 'Avisos'} onClick=${() => abrir(true)}><${I} d="campana" />${nuevos > 0 && html`<b>${nuevos}</b>`}</button><a href="#/equipo" aria-label=${d.yo.nombre}><${Foto} de=${d.yo} t=${44} /></a></header>
    <main class="panel">${que === 'pieza' && id ? html`<${Pieza} key=${id} id=${id} />` : que === 'historial' && id ? html`<${Historial} key=${id} id=${id} />` : que === 'archivos' ? (id ? html`<${Carpeta} key=${id} id=${id} />` : html`<${Raices} />`) : que === 'equipo' ? html`<${Personas} d=${d} traer=${traer} salir=${salir} />` : html`<${Clientes} d=${d} id=${que === 'c' ? id : ''} traer=${traer} />`}</main>
    ${avisos && html`<${Avisos} d=${d} cerrar=${cerrarAvisos} />`}`;
}
