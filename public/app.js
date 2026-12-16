import { html, render, useState, useEffect, api, useRuta, ir, Logo, Olas, Globo, Hecho } from './base.js';
import { Cliente } from './cliente.js';
import { Equipo } from './equipo.js';

// Formulario con un solo envío a la vez y el error a la vista.
function Formulario({ enviar, boton, children }) {
  const [va, poner] = useState(false), [mal, fallar] = useState('');
  return html`<form class="col" onSubmit=${async (e) => { e.preventDefault(); if (va) return; poner(true); fallar(''); try { await enviar(Object.fromEntries(new FormData(e.target))); } catch (x) { fallar(x.message); } poner(false); }}>${children}${mal && html`<p class="error" role="alert">${mal}</p>`}<button class="btn" disabled=${va}>${va ? 'Un momento' : boton}</button></form>`;
}
const Marco = ({ titulo, texto, children }) => html`<div class="movil" style="overflow:hidden"><${Olas} /><div class="dentro sobre" style="padding-top:56px;gap:22px"><${Logo} t=${76} /><div><h1 style="font-size:32px">${titulo}</h1>${texto && html`<p class="gris" style="font-size:18px;margin-top:8px">${texto}</p>`}</div>${children}</div></div>`;
const Clave = ({ t = 'Contraseña', nueva }) => html`<label class="campo">${t}<input type="password" name="clave" required minlength=${nueva ? 10 : undefined} maxlength="200" autocomplete=${nueva ? 'new-password' : 'current-password'} /></label>`;

function EntrarCliente({ listo }) {
  return html`<${Marco} titulo="Hola, bienvenido a Marea" texto="Escribe el código que te enviamos. Solo se hace una vez.">
    <${Formulario} boton="Entrar" enviar=${async (d) => { await api('POST', 'entrar/codigo', d); await listo(); }}>
      <input class="codigo" type="text" name="codigo" aria-label="Código de 6 números" inputmode="numeric" autocomplete="one-time-code" placeholder="000 000" required onInput=${(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 6); e.target.value = n.length > 3 ? n.slice(0, 3) + ' ' + n.slice(3) : n; }} /><//>
    <a class="centro" style="min-height:44px;line-height:44px;text-decoration:underline;text-underline-offset:3px" href="#/equipo">Soy del equipo</a><//>`;
}
function EntrarEquipo({ listo }) {
  const [libre, poner] = useState(null);
  useEffect(() => { api('GET', 'instalacion').then((r) => poner(r.libre), () => poner(false)); }, []);
  if (libre === null) return null;
  return html`<${Marco} titulo=${libre ? 'Crea tu usuario' : 'Entrar al equipo'} texto=${libre ? 'Serás quien administra Marea.' : ''}>
    <${Formulario} key=${libre} boton=${libre ? 'Crear y entrar' : 'Entrar'} enviar=${async (d) => { await api('POST', libre ? 'instalacion' : 'entrar/equipo', d); await listo(); }}>
      ${libre && html`<label class="campo">Nombre<input type="text" name="nombre" required maxlength="80" autocomplete="name" /></label>`}
      <label class="campo">Correo<input type="email" name="correo" required maxlength="120" autocomplete="username" /></label>
      <${Clave} t=${libre ? 'Contraseña, mínimo 10 letras o números' : 'Contraseña'} nueva=${libre} />
      ${libre && !['localhost', '127.0.0.1'].includes(location.hostname) && html`<label class="campo">Llave de instalación<input type="password" name="llave" required autocomplete="off" /></label>`}<//>
    ${!libre && html`<a class="centro" style="min-height:44px;line-height:44px;text-decoration:underline;text-underline-offset:3px" href="#/">Tengo un código de cliente</a>`}<//>`;
}
const Invitacion = ({ token, listo }) => html`<${Marco} titulo="Elige tu contraseña" texto="Solo tú la vas a conocer. Mínimo 10 letras o números."><${Formulario} boton="Guardar y entrar" enviar=${async (d) => { await api('POST', 'invitacion', { token, clave: d.clave }); await listo(); }}><${Clave} nueva=${true} /><//><//>`;

function App() {
  const [yo, poner] = useState(undefined), [que, id] = useRuta();
  const mirar = () => api('GET', 'yo').then(poner, () => poner({ error: true }));
  const listo = async () => { ir(''); await mirar(); };
  useEffect(() => { mirar(); const f = () => poner({ tipo: null }); addEventListener('marea-salir', f); return () => removeEventListener('marea-salir', f); }, []);
  const salir = async () => { await api('POST', 'salir', {}).catch(() => {}); localStorage.removeItem('marea-hola'); ir(''); poner({ tipo: null }); };
  let pagina = null;
  if (yo?.error) pagina = html`<div class="movil"><${Hecho} titulo="Sin conexión" texto="Revisa tu internet e intenta otra vez."><button class="btn s medio" onClick=${mirar}>Intentar otra vez</button><//></div>`;
  else if (yo && que === 'invitacion') pagina = html`<${Invitacion} token=${id} listo=${listo} />`;
  else if (yo?.tipo === 'cliente') pagina = html`<${Cliente} key=${yo.id} salir=${salir} />`;
  else if (yo?.tipo === 'equipo') pagina = html`<${Equipo} key=${yo.id} salir=${salir} />`;
  else if (yo) pagina = que === 'equipo' ? html`<${EntrarEquipo} listo=${listo} />` : html`<${EntrarCliente} listo=${listo} />`;
  return html`${pagina}<${Globo} />`;
}
render(html`<${App} />`, document.getElementById('app'));
navigator.serviceWorker?.register('/sw.js').catch(() => {});
