// Informe en PDF, hecho en el propio dispositivo. Solo se carga al pedirlo porque la librería es pesada.
import { PDFDocument, rgb } from './vendor/pdf-lib.js';
import { CLASE, VARIOS, minuto } from './base.js';
import { contar, estado } from './historial.js';

const color = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
const N = color('#0A1533'), C = color('#FF8A75'), L = color('#A79BE8'), LL = color('#EEEAFC'), G = color('#545C75'), RAYA = color('#E3E0EC');
const ANCHO = 595, ALTO = 842, M = 48, UTIL = ANCHO - 2 * M;
const fecha = (t) => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
const caja = (w, h, r) => `M${r} 0 H${w - r} Q${w} 0 ${w} ${r} V${h - r} Q${w} ${h} ${w - r} ${h} H${r} Q0 ${h} 0 ${h - r} V${r} Q0 0 ${r} 0 Z`;

const cargarFontkit = () => self.fontkit || new Promise((bien, mal) => {
  const s = document.createElement('script');
  s.src = '/vendor/fontkit.js'; s.onload = () => bien(self.fontkit); s.onerror = () => mal(new Error('No se pudo preparar el informe. Revisa tu internet.'));
  document.head.append(s);
});
const bajar = async (ruta) => { const x = await fetch(ruta); return x.ok ? x.arrayBuffer() : null; };

export async function crearInforme(d, r, modo) {
  const [kit, ...fuentes] = await Promise.all([cargarFontkit(), ...['figtree-400', 'figtree-700', 'sora-700'].map((f) => bajar(`/fuentes/${f}.ttf`))]);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(kit);
  const [normal, negra, sora] = await Promise.all(fuentes.map((f) => pdf.embedFont(f)));
  const negocio = d.cliente.nombre;
  pdf.setTitle(`Informe de contenido, ${r.nombre}. ${negocio}`); pdf.setAuthor('Equipo de Marea'); pdf.setLanguage('es');

  // Los emojis y letras que la fuente no tiene se quitan, para que no salgan cuadros.
  const tiene = new Map([normal, negra, sora].map((f) => [f, new Set(f.getCharacterSet())]));
  const limpio = (t, f) => [...String(t).normalize('NFC').replace(/\s+/g, ' ')].filter((x) => tiene.get(f).has(x.codePointAt(0))).join('').replace(/ {2,}/g, ' ').trim();
  function partir(t, f, s, w) {
    const out = []; let l = '';
    const mide = (x) => f.widthOfTextAtSize(x, s);
    for (let p of limpio(t, f).split(' ')) {
      while (mide(p) > w) { let i = p.length; while (mide(p.slice(0, i)) > w) i--; if (l) { out.push(l); l = ''; } out.push(p.slice(0, i)); p = p.slice(i); }
      if (l && mide(l + ' ' + p) > w) { out.push(l); l = p; } else l = l ? l + ' ' + p : p;
    }
    return l ? [...out, l] : out;
  }

  const X = M + 94, LARGO = UTIL - 94;
  const altoDe = (p) => Math.min(600, Math.max(62, partir(p.nombre, negra, 13, LARGO).length * 18 + 32 + partir(p.nota, normal, 11, LARGO).length * 15.4) + 22);

  let pag, y;
  const hoja = () => { pag = pdf.addPage([ANCHO, ALTO]); y = ALTO - M; };
  const cabe = (h) => { if (y - h < 64) hoja(); };
  const bloque = (t, { f = normal, s = 11, c = N, x = M, w = ANCHO - M - x, alto = s * 1.4 } = {}) => {
    for (const l of partir(t, f, s, w)) { cabe(alto); pag.drawText(l, { x, y: y - s, size: s, font: f, color: c }); y -= alto; }
  };
  const seccion = (t) => { y -= 14; bloque(t, { f: sora, s: 15 }); y -= 8; };

  // Encabezado
  hoja();
  pag.drawSvgPath(caja(40, 40, 10), { x: M, y, color: C });
  for (const x of [7.6, 26.8]) pag.drawSvgPath(caja(5.6, 20, 2.8), { x: M + x, y: y - 10.4, color: N });
  pag.drawSvgPath('M42 31 L58 31 L50 49 Z', { x: M, y, scale: 0.4, color: N, borderColor: N, borderWidth: 3 });
  pag.drawText('Marea', { x: M + 52, y: y - 27, size: 18, font: sora, color: N });
  y -= 72;
  bloque('Informe de contenido', { f: sora, s: 26 }); y -= 2;
  bloque(negocio, { f: negra, s: 16 });
  bloque(modo === 'mes' ? r.nombre[0].toUpperCase() + r.nombre.slice(1) : 'Semana del ' + r.nombre, { s: 13, c: G }); y -= 14;

  // Resumen
  const total = d.piezas.length, si = d.piezas.filter((p) => p.estado === 'aprobada').length, n = d.ajustes.length;
  const avance = si === total ? (total === 1 ? 'Ya está aprobado.' : 'Todo está aprobado.') : si ? `${si} de ${total} ya ${si === 1 ? 'está aprobado' : 'están aprobados'}.` : 'Falta la aprobación.';
  const cuando = modo === 'mes' ? `En ${r.nombre}` : `En la semana del ${r.nombre}`;
  bloque((total ? `${cuando}, el equipo de Marea entregó a ${negocio} ${contar(d.piezas)}. ${avance}` : `${cuando}, el equipo de Marea trabajó en ajustes para ${negocio}.`)
    + (n ? ` ${n === 1 ? 'Se hizo 1 ajuste' : `Se hicieron ${n} ajustes`} después de la primera entrega.` : '') + (r.hasta > Date.now() ? ` Información al ${fecha(Date.now())}.` : ''), { s: 12.5, alto: 18 });
  y -= 14;
  const grupos = Object.keys(CLASE).filter((k) => d.piezas.some((p) => p.grupo === k));
  const casillas = grupos.map((k) => { const q = d.piezas.filter((p) => p.grupo === k).length; return [q, (q === 1 ? CLASE : VARIOS)[k], C]; });
  if (n) casillas.push([n, n === 1 ? 'Ajuste' : 'Ajustes', LL]);
  const w = Math.min(160, (UTIL - 10 * (casillas.length - 1)) / casillas.length);
  casillas.forEach(([q, t, c], i) => {
    const x = M + i * (w + 10);
    pag.drawSvgPath(caja(w, 66, 12), { x, y, color: c });
    pag.drawText(String(q), { x: x + 14, y: y - 33, size: 24, font: sora, color: N });
    pag.drawText(t, { x: x + 14, y: y - 52, size: 11, font: normal, color: N });
  });
  y -= 76;

  // Contenido
  for (const k of grupos) {
    // El título nunca queda solo al final de una hoja: se mueve con su primera pieza.
    cabe(altoDe(d.piezas.find((p) => p.grupo === k)) + (k === grupos[0] ? 70 : 24));
    if (k === grupos[0]) seccion('Contenido entregado');
    bloque(VARIOS[k], { f: negra, s: 12, c: G }); y -= 6;
    for (const p of d.piezas.filter((q) => q.grupo === k)) {
      const e = estado(p, d.aprobaciones), x = X, nombre = partir(p.nombre, negra, 13, LARGO);
      cabe(altoDe(p));
      const arriba = y, primera = pag;
      // Si debe, en el informe solo va la miniatura de la muestra.
      const bytes = (p.debe != null ? p.hay_mini_muestra : p.hay_mini) ? await bajar(`/api/archivo/${p.id}/mini${p.debe != null ? '?muestra' : ''}`).catch(() => null) : null;
      pag.drawSvgPath(caja(80, 60, 8), { x: M, y: arriba, color: LL });
      let im = null;
      if (bytes) try { im = await pdf.embedJpg(bytes); } catch { /* una miniatura dañada no detiene el informe */ }
      if (im) { const z = Math.min(80 / im.width, 60 / im.height), a = im.width * z, h = im.height * z; pag.drawImage(im, { x: M + (80 - a) / 2, y: arriba - 60 + (60 - h) / 2, width: a, height: h }); }
      else pag.drawText(CLASE[k], { x: M + 40 - normal.widthOfTextAtSize(CLASE[k], 10) / 2, y: arriba - 33, size: 10, font: normal, color: G });
      for (const l of nombre) { pag.drawText(l, { x, y: y - 12, size: 13, font: negra, color: N }); y -= 18; }
      bloque(`Entregado el ${fecha(p.entregada)}${p.version > 1 ? `. Va en la versión ${p.version}` : ''}`, { s: 10.5, c: G, x });
      bloque(p.nota, { x, alto: 15.4 });
      bloque(e.texto + (e.fecha ? ` el ${fecha(e.fecha)}` : ''), { s: 10.5, f: negra, x });
      y = (pag === primera ? Math.min(y, arriba - 60) : y) - 10;
      pag.drawLine({ start: { x: M, y }, end: { x: ANCHO - M, y }, thickness: 0.7, color: RAYA }); y -= 12;
    }
  }

  if (n) {
    cabe(120); seccion('Ajustes realizados');
    for (const a of d.ajustes) {
      cabe(64);
      bloque(`${a.nombre}, versión ${a.version}`, { f: negra, s: 12 });
      bloque(`Entregada el ${fecha(a.publicada)}`, { s: 10.5, c: G });
      for (const q of d.notas.filter((q) => q.pieza === a.id && q.version === a.version - 1)) bloque(`${q.quien || 'El negocio'} pidió: ${q.texto}${q.segundo == null ? '' : ` (segundo ${minuto(q.segundo)})`}`, { s: 10.5 });
      if (a.nota) bloque(`Qué se hizo: ${a.nota}`);
      y -= 12;
    }
  }

  const hojas = pdf.getPages();
  hojas.forEach((p, i) => {
    const t = `${i + 1} de ${hojas.length}`;
    p.drawRectangle({ x: 0, y: 0, width: ANCHO, height: 6, color: L });
    p.drawText(`Preparado por el equipo de Marea el ${fecha(Date.now())} de ${new Date().getFullYear()}`, { x: M, y: 28, size: 9, font: normal, color: G });
    p.drawText(t, { x: ANCHO - M - normal.widthOfTextAtSize(t, 9), y: 28, size: 9, font: normal, color: G });
  });
  return { bytes: await pdf.save(), nombre: `Informe Marea, ${negocio.replace(/[\\/:*?"<>|]/g, ' ')}, ${r.nombre}.pdf` };
}
