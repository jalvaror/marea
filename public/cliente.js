import { html, useState, useEffect, useRef, api, subir, useDatos, useRuta, useAvisos, ir, decir, pesos, peso, minuto, fecha, CLASE, VARIOS, I, Play, Logo, Foto, Mini, Interruptor, Elegir, Hoja, Accion, Hecho, Visor, Tiempo, permitirAvisos, notificar, miniatura } from './base.js';

const ver = (p) => (p.sePuedeVer && p.clase !== 'documento' ? `/api/archivo/${p.id}/ver?v=${p.version}${p.bloqueada ? 'm' : ''}` : null);
const mini = (p) => (p.mini ? `/api/archivo/${p.id}/mini?v=${p.version}${p.bloqueada ? 'm' : ''}` : null);
const una = (n, a, b) => `${n} ${n === 1 ? a : b}`;

const Arriba = ({ a, children }) => html`<header class="arriba"><a class="redondo" href=${'#/' + a} aria-label="Volver"><${I} d="atras" g=${2.6} /></a><span class="crece recorta">${children}</span></header>`;
const Nav = ({ en }) => html`<nav class="nav" aria-label="Principal"><div>${[['', 'Inicio', 'casa'], ['enviar', 'Enviar', 'sube'], ['ajustes', 'Configuración', 'persona']].map(([r, n, d]) => html`<a href=${'#/' + r} aria-current=${en === r ? 'page' : undefined}><i><${I} d=${d} t=${23} /></i>${n}</a>`)}</div></nav>`;

function Inicio({ d }) {
  const [f, filtrar] = useState('');
  const nuevas = d.piezas.filter((p) => p.nueva).length;
  const lista = d.piezas.filter((p) => !f || p.grupo === f), [primera, ...resto] = lista;
  const debe = d.deudas.reduce((s, x) => s + x.monto, 0);
  return html`<div class="movil"><div class="dentro con-nav" style="padding-top:16px">
    <div class="fila"><${Logo} /><span class="sora crece" style="font-size:20px">Marea</span><a href="#/ajustes" aria-label="Configuración"><${Foto} de=${d.yo} t=${46} /></a></div>
    <h1>Hola, ${d.yo.nombre.split(' ')[0]}.<br />${nuevas ? `Tienes ${una(nuevas, 'cosa nueva', 'cosas nuevas')}` : 'Ya viste todo'}</h1>
    ${debe > 0 && html`<a class="btn n medio entre" href=${d.deudas[0].pieza ? '#/ver/' + d.deudas[0].pieza : '#/ajustes'}><${I} d="candado" t=${20} /><span class="crece" style="text-align:left">Pago pendiente</span>${pesos(debe)}</a>`}
    ${d.pedidos.map((p) => html`<a class="nota fila" style="background:var(--l)" href=${'#/enviar/' + p.id}><span class="crece"><span class="chico">Necesitamos de ti</span><strong style="display:block">${p.texto}</strong></span><${I} d="sigue" /></a>`)}
    <div class="chips">${[['', 'Todo'], ...Object.entries(VARIOS)].filter(([k]) => !k || d.piezas.some((p) => p.grupo === k)).map(([k, n]) => html`<button aria-pressed=${f === k ? 'true' : 'false'} onClick=${() => filtrar(k)}>${n}</button>`)}</div>
    ${!primera && html`<div class="hecho"><${Logo} t=${72} /><p class="gris">Aquí aparecerán tus videos y fotos. Te avisamos cuando haya algo.</p></div>`}
    ${primera && html`<a class="destacada" href=${'#/ver/' + primera.id}><div class="tapa">${mini(primera) ? html`<img src=${mini(primera)} alt="" />` : null}${primera.nueva && html`<span class="pill n">Nuevo</span>`}<span class="play">${primera.clase === 'video' ? html`<${Play} />` : html`<${I} d=${primera.clase === 'foto' ? 'ojo' : 'papel'} t=${28} />`}</span></div>
      <div style="padding:12px 18px 14px"><strong style="font-size:19px">${primera.nombre}</strong><div class="gris">${CLASE[primera.grupo]}, ${fecha(primera.fecha)}</div></div></a>`}
    ${resto.map((p) => html`<a class="pieza" href=${'#/ver/' + p.id}><${Mini} src=${mini(p)} clase=${p.clase} /><span class="crece"><strong style="display:block;line-height:1.3">${p.nombre}</strong><span class="gris">${CLASE[p.grupo]}, ${fecha(p.fecha)}</span></span>${p.nueva ? html`<span class="pill">Nuevo</span>` : html`<span class="gris chico">${p.estado === 'aprobada' ? 'Aprobado' : p.estado === 'cambio' ? 'En cambios' : p.aprobaron.length && !p.aprobaron.includes(d.yo.id) && d.yo.decide ? 'Falta que apruebes' : ''}</span>`}</a>`)}
  </div><${Nav} en="" /></div>`;
}

// iPhone: el menú de compartir permite guardar en Fotos. En los demás, descarga directa.
const esIphone = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function Descargar({ p }) {
  const [listo, poner] = useState(null), [bien, marcar] = useState(false);
  const ruta = `/api/archivo/${p.id}/descargar`;
  const directo = () => { const a = document.createElement('a'); a.href = ruta; a.download = ''; a.click(); marcar(true); };
  async function preparar() {
    if (!esIphone || p.clase === 'documento' || p.peso > 400e6) return directo();
    const r = await fetch(ruta);
    if (!r.ok) throw new Error((await r.json()).error);
    const b = await r.blob(), n = decodeURIComponent((r.headers.get('content-disposition') || '').split("UTF-8''")[1] || p.nombre);
    const f = new File([b], n, { type: b.type });
    if (navigator.canShare?.({ files: [f] })) poner(f); else directo();
  }
  return html`<div class="col final" style="gap:10px">
    ${listo ? html`<${Accion} al=${async () => { try { await navigator.share({ files: [listo] }); marcar(true); } catch (e) { if (e.name !== 'AbortError') directo(); } }}><${I} d="baja" />Guardar en el celular<//>` : html`<${Accion} al=${preparar}><${I} d="baja" />Descargar ${CLASE[p.grupo].toLowerCase()}<//>`}
    <p class="gris centro" role="status" style="font-size:16px">${bien ? 'Listo. Es el original, en máxima calidad.' : listo ? 'Ya está listo. Toca para guardarlo.' : `Calidad original, ${peso(p.peso)} sin comprimir`}</p></div>`;
}

function Pagar({ d, deuda, pieza, cerrar }) {
  const [bien, marcar] = useState(false);
  return html`<${Hoja} titulo=${bien ? 'Ya le avisamos al equipo' : 'Tu contenido ya está listo'} cerrar=${cerrar}>
    <p class="gris" style="font-size:18px">${bien ? 'Te escribirán para cuadrar el pago. Apenas lo confirmen, la descarga se activa sola.' : 'Para descargarlo sin marca de agua, comunícate con el equipo de Marea y paga la edición.'}</p>
    <div class="nota fila entre"><span>${deuda.nombre || 'Todo el contenido'}</span><strong class="sora" style="font-size:24px">${pesos(deuda.monto)}</strong></div>
    ${!bien && html`<${Accion} al=${async () => {
      // La ventana se abre antes de esperar, porque el celular bloquea las que llegan tarde.
      if (d.whatsapp) window.open(`https://wa.me/${d.whatsapp}?text=${encodeURIComponent(`Hola, soy ${d.yo.nombre}. Quiero pagar ${deuda.nombre || 'mi contenido'} (${pesos(deuda.monto)}).`)}`, '_blank', 'noopener');
      await api('POST', 'cliente/pagar', { pieza }); marcar(true);
    }}><${I} d="chat" />Hablar con el equipo<//>`}
    <button class="btn s medio" onClick=${cerrar}>${bien ? 'Cerrar' : 'Ahora no'}</button><//>`;
}
const deudaDe = (d, p) => d.deudas.find((x) => x.pieza === p.id) || d.deudas.find((x) => !x.pieza);

// Todos los del negocio ven lo mismo: quién aprobó, quién falta y qué cambio pidió cada uno.
const nombres = (l) => l.map((x) => x.nombre).join(' y ');
function Equipo({ d, p }) {
  const pidio = (g) => p.notas.some((n) => n.persona === g.id), ok = (g) => p.aprobaron.includes(g.id);
  const lista = d.gente.filter((g) => g.activo || ok(g) || pidio(g));
  if (lista.length < 2) return null;
  return html`<section class="caja" style="padding:14px 16px;gap:12px"><h2 style="font-size:17px">Aprobaciones</h2>${lista.map((g) => html`<div class="fila" key=${g.id}><span class="crece"><strong>${g.id === d.yo.id ? 'Tú' : g.nombre}</strong>${g.cargo && html`<span class="gris chico" style="display:block">${g.cargo}</span>`}</span><span class=${'pill ' + (pidio(g) ? '' : ok(g) ? 'l' : 'll')}>${pidio(g) ? 'Pidió un cambio' : ok(g) ? 'Aprobó' : g.decide ? 'Falta su aprobación' : 'Sin responder'}</span></div>`)}</section>`;
}

function Pieza({ d, p, traer }) {
  const yaAprobe = p.aprobaron.includes(d.yo.id), faltan = d.gente.filter((g) => g.activo && g.decide && !p.aprobaron.includes(g.id)), otros = d.gente.filter((g) => p.aprobaron.includes(g.id) && g.id !== d.yo.id);
  const de = (n) => (n.persona === d.yo.id ? 'Tú' : d.gente.find((g) => g.id === n.persona)?.nombre || 'Tu equipo');
  const [pagar, abrir] = useState(false);
  useEffect(() => { if (p.nueva) api('POST', `cliente/piezas/${p.id}/vista`, {}).catch(() => {}); }, [p.id, p.version]);
  const aprobar = async (deshacer) => { await api('POST', `cliente/piezas/${p.id}/aprobar`, { deshacer }); await traer(); };
  return html`<div class="movil"><${Arriba} a="">Inicio<//>
    <${Visor} src=${ver(p)} clase=${p.clase} nombre=${p.nombre}>${!p.sePuedeVer ? 'Estamos preparando la muestra para que puedas verla.' : p.clase === 'documento' ? (p.bloqueada ? 'Podrás abrirlo cuando se confirme el pago.' : 'Descárgalo para abrirlo.') : null}<//>
    <div class="dentro" style="padding-top:20px"><div><h1 style="font-size:26px">${p.nombre}</h1><p class="gris">${CLASE[p.grupo]}${p.version > 1 ? `, versión ${p.version}` : ''}, subido ${fecha(p.fecha)}</p></div>
    ${p.nota && html`<div class="nota"><strong>Nota del equipo:</strong> ${p.nota}</div>`}
    ${p.cambio && html`<div class="nota"><strong>Qué cambió:</strong> ${p.cambio}</div>`}
    ${p.estado === 'pendiente' && yaAprobe && html`<div class="fila"><strong class="crece">Ya aprobaste.${faltan.length ? ` Falta ${nombres(faltan)}.` : ''}</strong><${Accion} clase="s chico" al=${() => aprobar(true)}>Deshacer<//></div>`}
    ${p.estado === 'pendiente' && !yaAprobe && html`<div class="dos"><${Accion} clase="n medio" al=${() => aprobar(false)}><${I} d="ok" />Aprobar<//><a class="btn s medio" href=${'#/cambio/' + p.id}>Quiero un cambio</a></div>`}
    ${p.estado === 'aprobada' && html`<div class="fila"><strong class="crece">${yaAprobe ? 'Aprobado. Ya le avisamos al equipo.' : `Aprobado por ${nombres(otros)}.`}</strong>${yaAprobe && html`<${Accion} clase="s chico" al=${() => aprobar(true)}>Deshacer<//>`}</div>`}
    ${p.estado === 'cambio' && html`<div class="nota fila"><${I} d="ok" /><span class="crece">El equipo está haciendo el cambio. Te avisamos cuando esté la nueva versión.</span><a class="btn w chico" href=${'#/cambio/' + p.id}>Agregar</a></div>
      ${p.notas.map((n) => html`<div class="notita" key=${n.id}>${n.segundo != null && html`<span class="segundo" style="line-height:44px">${minuto(n.segundo)}</span>`}<span class="crece">${n.texto}<span class="gris chico" style="display:block">${de(n)}</span></span></div>`)}`}
    <${Equipo} d=${d} p=${p} />
    ${p.bloqueada ? html`<div class="col final" style="gap:10px"><button class="btn" onClick=${() => abrir(true)}><${I} d="candado" />Descargar por ${pesos(p.debe)}</button><p class="gris centro" style="font-size:16px">Estás viendo una muestra</p></div>` : html`<${Descargar} key=${p.id + p.version} p=${p} />`}
    </div>${pagar && html`<${Pagar} d=${d} deuda=${deudaDe(d, p)} pieza=${p.id} cerrar=${() => abrir(false)} />`}</div>`;
}

function Cambio({ p, traer }) {
  const guardado = 'marea-cambio-' + p.id + '-' + p.version;
  const inicial = () => { try { return JSON.parse(localStorage.getItem(guardado)) || {}; } catch { return {}; } };
  const video = useRef(), esVideo = p.clase === 'video' && p.sePuedeVer;
  const [t, tiempo] = useState(0), [dura, durar] = useState(0), [txt, escribir] = useState(() => inicial().txt || ''), [notas, poner] = useState(() => inicial().notas || []), [bien, marcar] = useState(false);
  useEffect(() => { try { bien || (!txt && !notas.length) ? localStorage.removeItem(guardado) : localStorage.setItem(guardado, JSON.stringify({ txt, notas })); } catch {} }, [txt, notas, bien]);
  const conNueva = () => (txt.trim() ? [...notas, { segundo: esVideo ? Math.floor(t) : null, texto: txt.trim() }].sort((a, b) => (a.segundo ?? 0) - (b.segundo ?? 0)) : notas);
  if (bien) return html`<div class="movil"><${Hecho} titulo="Ya recibimos tu cambio" texto="Te avisamos cuando la nueva versión esté lista."><a class="btn s medio" href="#/">Volver al inicio</a><//></div>`;
  return html`<div class="movil"><${Arriba} a=${'ver/' + p.id}>${p.nombre}<//>
    <${Visor} bajo=${true} src=${ver(p)} clase=${p.clase} nombre=${p.nombre} control=${video} alTiempo=${(v) => { tiempo(v.currentTime); durar(Number.isFinite(v.duration) ? v.duration : 0); }} />
    ${esVideo && html`<${Tiempo} video=${video} t=${t} dura=${dura} puntos=${notas.map((n) => n.segundo)} />`}
    <div class="dentro" style="padding-top:16px;gap:12px"><h1 style="font-size:25px">Quiero un cambio</h1>
      <label for="cambio" class="fila entre"><strong>Escribe lo que necesitas</strong>${esVideo && html`<span class="pill" style="background:var(--cl);font-size:15px">en ${minuto(t)}</span>`}</label>
      <textarea id="cambio" rows="3" maxlength="1000" placeholder=${esVideo ? 'Detén el video en el segundo que quieras y escribe. Ejemplo: la música más suave' : 'Ejemplo: el logo más grande'} value=${txt} onFocus=${() => video.current?.pause()} onInput=${(e) => escribir(e.target.value)}></textarea>
      <button class="btn s medio" disabled=${!txt.trim()} onClick=${() => { poner(conNueva()); escribir(''); }}><${I} d="mas" />${esVideo ? 'Guardar nota en este segundo' : 'Agregar otra nota'}</button>
      ${notas.map((n, i) => html`<div class="fila" key=${i}>${n.segundo != null && html`<button class="segundo" onClick=${() => { if (video.current) { video.current.pause(); video.current.currentTime = n.segundo; } }}>${minuto(n.segundo)}</button>`}<span class="crece">${n.texto}</span><button class="redondo claro" aria-label="Borrar nota" onClick=${() => poner(notas.filter((_, j) => j !== i))}><${I} d="equis" t=${20} /></button></div>`)}
      <div class="final col"><${Accion} disabled=${!txt.trim() && !notas.length} al=${async () => { await api('POST', `cliente/piezas/${p.id}/cambio`, { notas: conNueva() }); marcar(true); traer(); }}>Enviar al equipo<//></div>
    </div></div>`;
}

function Enviar({ d, pedido, traer }) {
  const p = d.pedidos.find((x) => x.id === pedido) || (pedido ? null : d.pedidos[0]);
  const [elegidas, poner] = useState([]), [msg, escribir] = useState(''), [va, avanzar] = useState(null), [bien, marcar] = useState(false);
  async function agregar(fs) {
    const nuevas = fs.slice(0, 50).map((f) => ({ f, id: Math.random(), url: f.type.startsWith('image/') ? URL.createObjectURL(f) : null }));
    poner((x) => [...x, ...nuevas]);
  }
  async function enviar() {
    let quedan = [...elegidas], hechas = 0; const total = quedan.length;
    try {
      for (const e of elegidas) {
        await subir('cliente/envio' + (p ? '?pedido=' + p.id : ''), e.f, e.f.name, (x) => avanzar((hechas + x) / total), msg);
        hechas++; quedan = quedan.filter((x) => x !== e); poner(quedan); if (e.url) URL.revokeObjectURL(e.url);
      }
      marcar(true);
    } finally {
      avanzar(null);
      if (hechas) { await api('POST', 'cliente/envio', { cuantos: hechas, pedido: quedan.length ? undefined : p?.id }).catch(() => {}); traer(); }
    }
  }
  if (bien) return html`<div class="movil"><${Hecho} titulo="Ya los recibimos" texto="Gracias. El equipo ya tiene tus archivos."><button class="btn s medio" onClick=${() => { marcar(false); escribir(''); ir('enviar'); }}>Enviar algo más</button><//><div style="height:100px"></div><${Nav} en="enviar" /></div>`;
  return html`<div class="movil"><div class="dentro con-nav" style="padding-top:24px"><h1 style="font-size:28px">Enviar al equipo</h1>
    ${p && html`<div class="nota" style="background:var(--l)"><span>Necesitamos de ti</span><strong style="display:block;font-size:20px;line-height:1.3">${p.texto}</strong></div>`}
    ${va == null && html`<${Elegir} varios=${true} al=${agregar}><${I} d="marco" t=${44} g=${1.8} />Elegir fotos o videos<//>`}
    ${elegidas.length > 0 && html`<div><strong>${una(elegidas.length, 'archivo elegido', 'archivos elegidos')}</strong><div class="elegidas" style="margin-top:10px">${elegidas.map((e) => html`<div key=${e.id}>${e.url ? html`<img src=${e.url} alt=${e.f.name} />` : html`<span style="padding:8px">${e.f.name.slice(0, 40)}</span>`}${va == null && html`<button aria-label=${'Quitar ' + e.f.name} onClick=${() => poner(elegidas.filter((x) => x !== e))}><span><${I} d="equis" t=${16} /></span></button>`}</div>`)}</div></div>
      <label class="campo">Mensaje (opcional)<textarea rows="2" maxlength="1000" placeholder="Escribe un mensaje" value=${msg} onInput=${(e) => escribir(e.target.value)}></textarea></label>
      ${va != null && html`<div class="barra" role="progressbar" aria-label="Subiendo" aria-valuenow=${Math.round(va * 100)}><i style=${`width:${va * 100}%`}></i></div><p class="centro gris" role="status">Subiendo, no cierres la app</p>`}
      <${Accion} clase="final" al=${enviar}>Enviar ${una(elegidas.length, 'archivo', 'archivos')}<//>`}
  </div><${Nav} en="enviar" /></div>`;
}

function Ajustes({ d, traer, salir }) {
  const [pagar, abrir] = useState(null);
  const permiso = 'Notification' in self && Notification.permission === 'granted';
  const [on, encender] = useState(permiso && localStorage.getItem('marea-avisos') !== 'no');
  const cambiar = async (k) => { await api('POST', 'cliente/preferencias', { avisosNuevo: d.yo.avisosNuevo, avisosPedido: d.yo.avisosPedido, [k]: !d.yo[k] }).catch((e) => decir(e.message)); traer(); };
  const Linea = ({ t, s, si, al }) => html`<div class="linea"><div class="crece"><strong>${t}</strong><div class="gris chico">${s}</div></div><${Interruptor} si=${si} nombre=${t} al=${al} /></div>`;
  const foto = async (f) => { try { await subir('cliente/foto', (await miniatura(f)) || f, 'foto.jpg'); traer(); } catch (e) { decir(e.message); } };
  return html`<div class="movil"><div class="dentro con-nav" style="padding-top:24px;gap:20px"><h1 style="font-size:28px">Configuración</h1>
    <div class="fila" style="gap:20px"><span style="position:relative"><${Foto} de=${d.yo} t=${92} /><span style="position:absolute;right:-10px;bottom:-8px"><${Elegir} clase="redondo" acepta="image/*" al=${foto}><span class="oculto">Cambiar foto</span><${I} d="lapiz" t=${20} /><//></span></span><div><div class="sora" style="font-size:23px">${d.yo.nombre}</div><div class="gris">${d.yo.cargo ? d.yo.cargo + ', ' : ''}${d.yo.negocio}</div></div></div>
    ${!d.deudas.length ? html`<div class="fila" style="padding:20px 18px;border-radius:20px;background:var(--l)"><span class="redondo" style="background:#fff;width:48px;height:48px"><${I} d="ok" t=${28} g=${3} /></span><div><strong style="font-size:20px">Estás al día</strong><div>Puedes descargar todo tu contenido</div></div></div>`
      : html`<div class="col" style="padding:18px;border-radius:20px;background:var(--n);color:#fff;gap:12px"><div class="fila"><${I} d="candado" t=${28} /><strong style="font-size:20px">${d.deudas.length > 1 ? 'Tienes pagos pendientes' : 'Tienes un pago pendiente'}</strong></div>${d.deudas.map((x) => html`<div class="fila entre"><span>${x.nombre || 'Todo el contenido'}</span><strong class="sora" style="font-size:24px">${pesos(x.monto)}</strong></div>`)}<button class="btn medio" onClick=${() => abrir(d.deudas[0])}><${I} d="chat" />Hablar con el equipo</button></div>`}
    ${d.gente.filter((g) => g.activo).length > 1 && html`<div><h2>También entran por ${d.yo.negocio}</h2>${d.gente.filter((g) => g.activo && g.id !== d.yo.id).map((g) => html`<div class="linea" key=${g.id}><strong class="crece">${g.nombre}</strong><span class="gris chico">${g.cargo}</span></div>`)}</div>`}
    <div><h2>Notificaciones</h2><${Linea} t="Recibir avisos" s="Para este celular" si=${on} al=${async () => { if (on) { localStorage.setItem('marea-avisos', 'no'); encender(false); } else try { await permitirAvisos(); localStorage.setItem('marea-avisos', 'si'); encender(true); } catch (e) { decir(e.message); } }} />
      ${on && html`<${Linea} t="Videos y fotos nuevos" s="Cuando subamos algo para ti" si=${d.yo.avisosNuevo} al=${() => cambiar('avisosNuevo')} /><${Linea} t="Pedidos del equipo" s="Cuando necesitemos algo" si=${d.yo.avisosPedido} al=${() => cambiar('avisosPedido')} />`}
      <a class="linea" href="#/prioridad"><strong class="crece">Que salgan de primeras</strong><${I} d="sigue" /></a><button class="linea" style="width:100%" onClick=${() => confirm('Para volver a entrar necesitarás un código nuevo. ¿Salir?') && salir()}><strong class="crece">Salir de Marea en este celular</strong></button></div>
  </div><${Nav} en="ajustes" />${pagar && html`<${Pagar} d=${d} deuda=${pagar} pieza=${pagar.pieza || undefined} cerrar=${() => abrir(null)} />`}</div>`;
}

const PASOS = {
  iPhone: [html`<span>Abre <b>Ajustes</b> y entra a <b>Notificaciones</b></span>`, html`<span>Busca <b>Marea</b> y permite los avisos</span>`, html`<span>Activa la pantalla bloqueada, los <b>banners</b> y los sonidos</span>`, html`<span>En el estilo del banner, elige <b>Persistente</b></span>`],
  Android: [html`<span>Deja presionado un aviso de <b>Marea</b></span>`, html`<span>Elige que <b>suene</b>, no en silencio</span>`, html`<span>Entra a sus ajustes y permite que aparezca <b>en pantalla</b></span>`, html`<span>Permite verlo en la <b>pantalla bloqueada</b></span>`],
};
function Prioridad() {
  const [k, poner] = useState(esIphone ? 'iPhone' : 'Android');
  return html`<div class="movil"><${Arriba} a="ajustes">Configuración<//><div class="dentro" style="gap:20px"><h1>Que los avisos salgan de primeras</h1><p class="gris">Se configura una sola vez en tu celular.</p>
    <div class="segmento">${Object.keys(PASOS).map((n) => html`<button aria-pressed=${k === n ? 'true' : 'false'} onClick=${() => poner(n)}>${n}</button>`)}</div>
    <ol class="pasos">${PASOS[k].map((x, i) => html`<li><b>${i + 1}</b>${x}</li>`)}</ol><p class="gris">Los nombres pueden cambiar un poco según tu celular.</p>
    <${Accion} clase="final" al=${async () => { await permitirAvisos(); decir((await notificar('Así se ven tus avisos', 'Todo quedó bien')) ? 'Aviso enviado. Mira tu pantalla.' : 'Todavía no se pudo enviar. Abre Marea otra vez.'); }}>Enviarme un aviso de prueba<//></div></div>`;
}

function Bienvenida({ seguir }) {
  return html`<div class="movil"><div class="dentro" style="padding-top:56px;gap:22px"><div style="border-radius:26px;background:var(--l);padding:48px 16px"><div class="fila" style="align-items:flex-start;padding:14px;border-radius:20px;background:#fff"><${Logo} t=${44} /><div><div class="gris" style="font-size:14px">Marea</div><strong>Tienes un video nuevo</strong><div>Toca para verlo</div></div></div></div>
    <h1 style="font-size:30px">¿Te avisamos cuando haya algo nuevo?</h1><p class="gris" style="font-size:18px">Te llega un aviso al celular cuando subamos un video, una foto o un documento. Lo cambias cuando quieras en Configuración.</p>
    <div class="col final"><${Accion} al=${async () => { try { await permitirAvisos(); localStorage.setItem('marea-avisos', 'si'); } catch (e) { decir(e.message); } seguir(); }}>Activar avisos<//><button class="btn s medio" onClick=${seguir}>Ahora no</button></div></div></div>`;
}

export function Cliente({ salir }) {
  const [d, traer, error] = useDatos('cliente/inicio'), [que, id] = useRuta();
  const [saludo, saludar] = useState(() => !localStorage.getItem('marea-hola'));
  const aviso = useAvisos(d, (a) => ir(a.tipo === 'pedido' ? 'enviar' : a.pieza ? 'ver/' + a.pieza : ''));
  useEffect(() => { if (!que) traer(); }, [que]);
  if (!d) return html`<div class="movil"><div class="hecho"><${Logo} t=${72} /><p class="gris" role="status">${error || 'Abriendo'}</p>${error && html`<button class="btn s medio" onClick=${traer}>Intentar otra vez</button>`}</div></div>`;
  if (saludo) return html`<${Bienvenida} seguir=${() => { localStorage.setItem('marea-hola', '1'); saludar(false); }} />`;
  const p = d.piezas.find((x) => x.id === id);
  let pagina;
  if (que === 'ver' && p) pagina = html`<${Pieza} key=${id} d=${d} p=${p} traer=${traer} />`;
  else if (que === 'cambio' && p) pagina = html`<${Cambio} key=${id + p.version} p=${p} traer=${traer} />`;
  else if (que === 'enviar') pagina = html`<${Enviar} d=${d} pedido=${id} traer=${traer} />`;
  else if (que === 'ajustes') pagina = html`<${Ajustes} d=${d} traer=${traer} salir=${salir} />`;
  else if (que === 'prioridad') pagina = html`<${Prioridad} />`;
  else pagina = html`<${Inicio} d=${d} />`;
  return html`${aviso}${pagina}`;
}
