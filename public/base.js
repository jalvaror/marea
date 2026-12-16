import { html, render, useState, useEffect, useRef, useCallback } from './vendor/preact-htm.js';
export { html, render, useState, useEffect, useRef, useCallback };

// ---- Servidor
export async function api(metodo, ruta, datos) {
  let r;
  try {
    r = await fetch('/api/' + ruta, { method: metodo, headers: datos ? { 'content-type': 'application/json' } : {}, body: datos ? JSON.stringify(datos) : undefined });
  } catch { throw new Error('No hay conexión. Revisa tu internet.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(d.error || 'Algo falló. Intenta otra vez.');
    e.estado = r.status;
    if (r.status === 401 && !ruta.startsWith('entrar') && !ruta.startsWith('invitacion')) dispatchEvent(new Event('marea-salir'));
    throw e;
  }
  return d;
}
export const subir = (ruta, archivo, nombre, avance, mensaje = '') => new Promise((bien, mal) => {
  const x = new XMLHttpRequest();
  x.open('PUT', '/api/' + ruta);
  x.setRequestHeader('x-nombre', encodeURIComponent(nombre));
  if (mensaje) x.setRequestHeader('x-mensaje', encodeURIComponent(mensaje));
  x.upload.onprogress = (e) => avance?.(e.loaded / e.total);
  x.onerror = () => mal(new Error('Se cortó la subida. Intenta otra vez.'));
  x.onload = () => {
    let d = {};
    try { d = JSON.parse(x.responseText); } catch {}
    x.status < 300 ? bien(d) : mal(new Error(d.error || 'No se pudo subir. Intenta otra vez.'));
  };
  x.send(archivo);
});

// Repite la consulta mientras la app está a la vista.
export function useDatos(ruta, cada = 12000) {
  const [datos, poner] = useState(null), [error, fallar] = useState('');
  const turno = useRef(0);
  const traer = useCallback(async () => {
    const t = ++turno.current;
    try { const d = await api('GET', ruta); if (t === turno.current) { poner(d); fallar(''); } return d; }
    catch (e) { if (t === turno.current) fallar(e.message); }
  }, [ruta]);
  useEffect(() => {
    poner(null); traer();
    const ver = () => document.visibilityState === 'visible' && traer();
    const i = cada && setInterval(ver, cada);
    document.addEventListener('visibilitychange', ver);
    return () => { turno.current++; clearInterval(i); document.removeEventListener('visibilitychange', ver); };
  }, [ruta]);
  return [datos, traer, error];
}

// ---- Direcciones: #/ruta/id
export const ir = (r) => { location.hash = '#/' + r; };
export function useRuta() {
  const leer = () => location.hash.replace(/^#\/?/, '').split('/');
  const [r, poner] = useState(leer);
  useEffect(() => { const f = () => { poner(leer()); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}

// ---- Textos
export const pesos = (n) => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.');
export const soloNumero = (t) => Number(String(t).replace(/\D/g, '').slice(0, 9)) || 0;
export const peso = (b) => (b == null ? '' : b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : b < 1e9 ? (b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace('.', ',') + ' MB' : (b / 1e9).toFixed(1).replace('.', ',') + ' GB');
export const minuto = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
export function fecha(t) {
  const dia = (x) => new Date(x).setHours(0, 0, 0, 0), d = Math.round((dia(Date.now()) - dia(t)) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
}
export const hora = (t) => new Date(t).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
export const CLASE = { video: 'Video', foto: 'Foto', flyer: 'Flyer', documento: 'Documento' };
export const VARIOS = { video: 'Videos', foto: 'Fotos', flyer: 'Flyers', documento: 'Documentos' };

// ---- Dibujos
const T = {
  baja: 'M12 4 V15 M7 11 L12 16 L17 11 M5 20 H19', candado: 'M6 11 H18 V20 H6 Z M8.5 11 V8 a3.5 3.5 0 0 1 7 0 V11', ok: 'M5 12.5 L10 17.5 L19 7.5',
  atras: 'M15 5 L8 12 L15 19', sigue: 'M9 5 L16 12 L9 19', mas: 'M12 5 V19 M5 12 H19', sube: 'M12 16 V4 M7 9 L12 4 L17 9 M4 16 V20 H20 V16', chat: 'M4 5 H20 V16 H11 L7 20 V16 H4 Z',
  lapiz: 'M5 19 L6 15 L16 5 L19 8 L9 18 Z', carpeta: 'M3 6 H10 L12 8 H21 V19 H3 Z', casa: 'M3 11 L12 3 L21 11 V21 H3 Z', persona: 'M8 8 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M4 21 Q4 15 12 15 Q20 15 20 21',
  equis: 'M6 6 L18 18 M18 6 L6 18', papel: 'M6 3 H14 L19 8 V21 H6 Z M14 3 V8 H19', marco: 'M4 5 H20 V19 H4 Z M12 9 V15 M9 12 H15', ojo: 'M2 12 Q12 2 22 12 Q12 22 2 12 M9.5 12 a2.5 2.5 0 1 0 5 0 a2.5 2.5 0 1 0 -5 0',
  calendario: 'M4 6 H20 V20 H4 Z M4 10 H20 M8 3 V7 M16 3 V7', campana: 'M6 17 V11 a6 6 0 0 1 12 0 V17 L20 19 H4 Z M10 21 H14', menu: 'M12 5 v.01 M12 12 v.01 M12 19 v.01', basura: 'M5 7 H19 M9 7 V4 H15 V7 M7 7 L8 20 H16 L17 7', copia: 'M8 8 H20 V20 H8 Z M4 16 V4 H16',
};
export const I = ({ d, t = 22, c = 'currentColor', g = 2.2 }) => html`<svg width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke=${c} stroke-width=${g} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d=${T[d]} /></svg>`;
export const Play = ({ t = 28 }) => html`<svg width=${t} height=${t} viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 L20 12 L7 20 Z" fill="#0A1533" stroke="#0A1533" stroke-width="2" stroke-linejoin="round" /></svg>`;
export const Pausa = ({ t = 28 }) => html`<svg width=${t} height=${t} viewBox="0 0 24 24" fill="#0A1533" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" /></svg>`;
export const Logo = ({ t = 36 }) => html`<svg width=${t} height=${t} viewBox="0 0 100 100" aria-hidden="true" style="flex:none"><rect width="100" height="100" rx="24" fill="#FF8A75" /><g fill="#0A1533"><rect x="19" y="26" width="14" height="50" rx="7" /><rect x="67" y="26" width="14" height="50" rx="7" /><path d="M42 31 L58 31 L50 49 Z" stroke="#0A1533" stroke-width="8" stroke-linejoin="round" /></g></svg>`;
export const Olas = () => html`<svg class="olas" viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 90 C70 30 130 30 195 80 S330 140 390 70 V300 H0 Z" fill="#EEEAFC" /><path d="M0 160 C80 100 150 120 210 160 S330 210 390 150 V300 H0 Z" fill="#A79BE8" /><path d="M0 230 C70 180 140 190 200 225 S320 270 390 225 V300 H0 Z" fill="#FF8A75" /></svg>`;
const Chulo = () => html`<svg width="110" height="110" viewBox="0 0 110 110" fill="none" aria-hidden="true"><circle cx="55" cy="55" r="55" fill="#FF8A75" /><path d="M32 57 L48 73 L79 40" stroke="#0A1533" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

// ---- Piezas comunes
export const Hecho = ({ titulo, texto, children }) => html`<div class="hecho" role="status"><${Chulo} /><h1>${titulo}</h1><p class="gris" style="font-size:18px">${texto}</p>${children}</div>`;
export const Foto = ({ de, t = 50 }) => de.foto
  ? html`<img class="foto" src=${`/api/foto/${de.id}?${de.foto}`} alt="" width=${t} height=${t} style=${`width:${t}px;height:${t}px`} />`
  : html`<span class="foto" aria-hidden="true" style=${`width:${t}px;height:${t}px;font-size:${t * 0.36}px`}>${de.nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>`;
export function Mini({ src, clase, className = 'mini' }) {
  const [mal, poner] = useState(false);
  useEffect(() => poner(false), [src]);
  return src && !mal ? html`<img class=${className} src=${src} alt="" loading="lazy" onError=${() => poner(true)} />`
    : html`<span class=${className}>${clase === 'video' ? html`<${Play} />` : html`<${I} d=${clase === 'foto' ? 'ojo' : 'papel'} t=${28} />`}</span>`;
}
export const Interruptor = ({ si, nombre, al }) => html`<button type="button" class="interruptor" role="switch" aria-checked=${si ? 'true' : 'false'} aria-label=${nombre} onClick=${al}><span></span></button>`;
export function Elegir({ clase = 'soltar', acepta, varios, al, children }) {
  return html`<label class=${clase}><input class="oculto" type="file" accept=${acepta} multiple=${varios} onChange=${(e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) al(varios ? f : f[0]); }} />${children}</label>`;
}
export function Hoja({ titulo, cerrar, children }) {
  const caja = useRef();
  useEffect(() => {
    const antes = document.activeElement, tecla = (e) => e.key === 'Escape' && cerrar();
    caja.current.focus(); addEventListener('keydown', tecla); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', tecla); document.body.style.overflow = ''; antes?.focus?.(); };
  }, []);
  return html`<div class="fondo" onClick=${(e) => e.target === e.currentTarget && cerrar()}><div class="hoja" ref=${caja} tabindex="-1" role="dialog" aria-modal="true" aria-label=${titulo} style="outline:none"><h2 class="grande" style="font-size:25px">${titulo}</h2>${children}</div></div>`;
}
// Botón que se bloquea mientras trabaja: evita envíos dobles.
export function Accion({ al, clase = '', children, ...resto }) {
  const [va, poner] = useState(false);
  return html`<button type="button" class=${'btn ' + clase} ...${resto} disabled=${va || resto.disabled} onClick=${async () => { poner(true); try { await al(); } catch (e) { decir(e.message); } finally { poner(false); } }}>${children}</button>`;
}
let alDecir = () => {};
export const decir = (t) => alDecir(t);
export function Globo() {
  const [t, poner] = useState('');
  useEffect(() => { let r; alDecir = (x) => { poner(x); clearTimeout(r); r = setTimeout(() => poner(''), 4500); }; }, []);
  return html`<div aria-live="polite">${t && html`<div class="globo">${t}</div>`}</div>`;
}

// ---- Avisos con la app abierta. En la etapa 3 también llegan con la app cerrada.
export function useAvisos(datos, alTocar) {
  const ultimo = useRef(null), [nuevo, poner] = useState(null);
  const primero = datos?.avisos?.[0];
  useEffect(() => {
    if (!datos) return;
    const id = primero?.id || 0;
    if (ultimo.current !== null && id > ultimo.current) { poner(primero); notificar(primero.titulo, primero.texto); }
    ultimo.current = Math.max(id, ultimo.current || 0);
  }, [primero?.id, !datos]);
  useEffect(() => { if (nuevo) { const r = setTimeout(() => poner(null), 7000); return () => clearTimeout(r); } }, [nuevo]);
  return nuevo && html`<button class="aviso-arriba" onClick=${() => { poner(null); alTocar(nuevo); }}><${Logo} t=${44} /><span class="crece"><strong style="display:block">${nuevo.titulo}</strong><span class="chico">${nuevo.texto}</span></span></button>`;
}
export async function notificar(titulo, texto) {
  if (!('Notification' in self) || Notification.permission !== 'granted') return false;
  const sw = await navigator.serviceWorker?.getRegistration();
  if (!sw) return false;
  await sw.showNotification(titulo, { body: texto, icon: '/iconos/192.png', badge: '/iconos/192.png' });
  return true;
}
export async function permitirAvisos() {
  if (!('Notification' in self)) throw new Error('Primero instala Marea en la pantalla de inicio');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Tu celular no permitió los avisos. Actívalos en los ajustes.');
}

// ---- Miniatura JPG hecha en el celular, sin tocar el archivo original.
export async function miniatura(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const fin = (el, ev) => new Promise((b, m) => { el.addEventListener(ev, b, { once: true }); el.addEventListener('error', m, { once: true }); setTimeout(m, 10000); });
    let el, w, h;
    if (/^video\//.test(archivo.type) || /\.(mp4|mov|m4v|webm)$/i.test(archivo.name)) {
      el = document.createElement('video'); el.muted = true; el.playsInline = true; el.preload = 'auto';
      const listo = fin(el, 'loadeddata'); el.src = url; await listo;
      const mov = fin(el, 'seeked'); el.currentTime = Math.min(1, (el.duration || 2) / 2); await mov;
      w = el.videoWidth; h = el.videoHeight;
    } else { el = new Image(); const listo = fin(el, 'load'); el.src = url; await listo; w = el.naturalWidth; h = el.naturalHeight; }
    const k = Math.min(1, 720 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return await new Promise((b) => c.toBlob(b, 'image/jpeg', 0.82));
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}
export async function copiar(t) {
  try { await navigator.clipboard.writeText(t); decir('Copiado'); } catch { decir('No se pudo copiar. Déjalo presionado para copiarlo.'); }
}

// ---- Reproductor compartido. `control` recibe el elemento de video.
export function Visor({ src, clase, bajo, nombre, control, alTiempo, children }) {
  const v = useRef(), [anda, poner] = useState(false), [mal, fallar] = useState(false);
  useEffect(() => { fallar(false); poner(false); }, [src]);
  const no = (e) => e.preventDefault();
  if (!src || mal || clase === 'documento') return html`<div class="visor"><div class="vacio"><${I} d=${clase === 'documento' ? 'papel' : 'candado'} t=${44} /><span>${children || (mal ? 'Este archivo no se puede ver aquí, pero sí descargar.' : nombre)}</span></div></div>`;
  if (clase === 'foto') return html`<div class=${'visor' + (bajo ? ' bajo' : '')} onContextMenu=${no}><img src=${src} alt=${nombre} draggable="false" onError=${() => fallar(true)} /></div>`;
  return html`<div class=${'visor' + (bajo ? ' bajo' : '')} onContextMenu=${no}>
    <video ref=${(e) => { v.current = e; control && (control.current = e); }} src=${src + '#t=0.1'} playsinline preload="metadata" disablepictureinpicture controlslist="nodownload" aria-label=${nombre}
      onPlay=${() => poner(true)} onPause=${() => poner(false)} onError=${() => fallar(true)} onTimeUpdate=${(e) => alTiempo?.(e.target)} onLoadedMetadata=${(e) => alTiempo?.(e.target)} onClick=${() => (v.current.paused ? v.current.play() : v.current.pause())}></video>
    ${!bajo && !anda && html`<button class="gran" aria-label="Reproducir" onClick=${() => v.current.play()}><${Play} t=${30} /></button>`}
  </div>`;
}
export function Tiempo({ video, t, dura, puntos = [] }) {
  const anda = video.current && !video.current.paused;
  return html`<div class="tiempo"><button aria-label=${anda ? 'Pausar' : 'Reproducir'} style="flex:none;width:52px;height:52px;border-radius:50%;background:var(--c);display:flex;align-items:center;justify-content:center" onClick=${() => (anda ? video.current.pause() : video.current?.play())}>${anda ? html`<${Pausa} />` : html`<${Play} />`}</button>
    <div class="pista">${dura > 0 && puntos.map((p) => html`<b class="punto" style=${`left:${(p / dura) * 100}%`}></b>`)}<input type="range" aria-label="Segundo del video" min="0" max=${Math.max(1, Math.floor(dura))} step="1" value=${Math.floor(t)} onInput=${(e) => { video.current.pause(); video.current.currentTime = Number(e.target.value); }} /></div><strong>${minuto(t)}</strong></div>`;
}
