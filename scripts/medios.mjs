// Crea videos, fotos y un PDF de prueba con sus muestras marcadas.
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const DIR = 'seed/medios';
export async function crearMedios() {
  if (existsSync(`${DIR}/menu.pdf`)) return;
  mkdirSync(DIR, { recursive: true });
  const b = await chromium.launch({ channel: 'msedge' });
  const p = await b.newPage();
  await p.setContent('<canvas id=c></canvas>');
  const dibujar = (o) => p.evaluate(async (o) => {
    const c = document.getElementById('c'), x = c.getContext('2d'), [w, h] = o.lado; c.width = w; c.height = h;
    const cuadro = (t) => {
      const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, o.colores[0]); g.addColorStop(1, o.colores[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.55)';
      for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(w * (0.5 + 0.38 * Math.sin(t / 2 + i * 1.3)), h * (0.5 + 0.36 * Math.cos(t / 3 + i * 2)), Math.min(w, h) * (0.05 + i * 0.022), 0, 7); x.fill(); }
      x.fillStyle = '#0A1533'; x.textAlign = 'center'; x.font = `700 ${Math.min(w, h) / 10}px Segoe UI`; x.fillText(o.texto, w / 2, h / 2);
      if (o.segundos) { x.font = `600 ${Math.min(w, h) / 14}px Segoe UI`; x.fillText('segundo ' + Math.floor(t), w / 2, h / 2 + Math.min(w, h) / 7); }
      if (o.marca) { x.save(); x.translate(w / 2, h / 2); x.rotate(-0.5); x.font = `800 ${Math.min(w, h) / 12}px Segoe UI`; x.fillStyle = 'rgba(255,255,255,.75)'; for (let i = -4; i <= 4; i++) x.fillText('MAREA   MUESTRA   MAREA   MUESTRA', 0, i * Math.min(w, h) / 4.5); x.restore(); }
    };
    let blob;
    if (!o.segundos) { cuadro(1); blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', o.marca ? 0.5 : 0.97)); }
    else {
      const tipo = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(c.captureStream(25), { mimeType: tipo, videoBitsPerSecond: o.marca ? 5e5 : 4e6 }), partes = [];
      r.ondataavailable = (e) => partes.push(e.data);
      const t0 = performance.now(); cuadro(0); r.start(); const i = setInterval(() => cuadro((performance.now() - t0) / 1000), 40);
      await new Promise((s) => setTimeout(s, o.segundos * 1000)); clearInterval(i);
      await new Promise((s) => { r.onstop = s; r.stop(); }); blob = new Blob(partes, { type: tipo });
    }
    const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { tipo: blob.type, datos: btoa(s) };
  }, o);
  const lista = [
    ['reel-cafe', { texto: 'Café Montaña', lado: [720, 1280], segundos: 14, colores: ['#FFD2C7', '#A79BE8'] }],
    ['reel-brasa', { texto: 'La Brasa', lado: [1280, 720], segundos: 12, colores: ['#FF8A75', '#FFE9E3'] }, true],
    ['foto-cafe-1', { texto: 'Capuchino', lado: [2400, 1800], colores: ['#EEEAFC', '#FF8A75'] }],
    ['foto-cafe-2', { texto: 'Terraza', lado: [1800, 2400], colores: ['#A79BE8', '#EEEAFC'] }],
    ['foto-brasa', { texto: 'Plato del día', lado: [2400, 1800], colores: ['#FFE9E3', '#A79BE8'] }],
  ];
  const ext = (t) => (t.startsWith('video/mp4') ? 'mp4' : t.startsWith('video') ? 'webm' : 'jpg');
  for (const [n, o, marca] of lista) for (const m of marca ? [false, true] : [false]) {
    const r = await dibujar({ ...o, marca: m });
    writeFileSync(`${DIR}/${n}${m ? '-muestra' : ''}.${ext(r.tipo)}`, Buffer.from(r.datos, 'base64'));
  }
  await p.setContent('<h1 style="font:700 40px Segoe UI">Menú de La Brasa</h1><p style="font:20px Segoe UI">Documento de prueba.</p>');
  await p.pdf({ path: `${DIR}/menu.pdf` });
  await b.close();
}
