// Habla con Marea como lo haría un navegador, con su propia sesión.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
export function persona(base) {
  let galleta = '';
  const pedir = async (metodo, ruta, cuerpo, cabeceras = {}) => {
    const crudo = Buffer.isBuffer(cuerpo);
    const r = await fetch(`${base}/api/${ruta}`, { method: metodo, body: cuerpo === undefined ? undefined : crudo ? cuerpo : JSON.stringify(cuerpo), headers: { origin: base, ...(galleta && { cookie: galleta }), ...(cuerpo !== undefined && !crudo && { 'content-type': 'application/json' }), ...cabeceras } });
    const s = r.headers.get('set-cookie'); if (s) galleta = s.split(';')[0];
    return r;
  };
  const datos = async (...a) => { const r = await pedir(...a), d = await r.json(); if (!r.ok) throw Object.assign(new Error(`${a[0]} ${a[1]}: ${r.status} ${d.error}`), { estado: r.status }); return d; };
  const subir = (ruta, archivo, nombre) => datos('PUT', ruta, Buffer.isBuffer(archivo) ? archivo : readFileSync(archivo), { 'x-nombre': encodeURIComponent(nombre || basename(archivo)) });
  return { pedir, datos, subir };
}
