// Pasa las fuentes .woff a .ttf para el informe: un PDF no puede llevar .woff por dentro.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
export function aTtf(w) {
  const n = w.readUInt16BE(12), potencia = 2 ** Math.floor(Math.log2(n)), cabeza = Buffer.alloc(12 + 16 * n), partes = [cabeza];
  w.copy(cabeza, 0, 4, 8); cabeza.writeUInt16BE(n, 4); cabeza.writeUInt16BE(potencia * 16, 6); cabeza.writeUInt16BE(Math.log2(potencia), 8); cabeza.writeUInt16BE((n - potencia) * 16, 10);
  let pos = cabeza.length;
  for (let i = 0; i < n; i++) {
    const e = 44 + 20 * i, desde = w.readUInt32BE(e + 4), corto = w.readUInt32BE(e + 8), largo = w.readUInt32BE(e + 12), crudo = w.subarray(desde, desde + corto);
    const tabla = corto < largo ? inflateSync(crudo) : crudo, d = 12 + 16 * i;
    w.copy(cabeza, d, e, e + 4); w.copy(cabeza, d + 4, e + 16, e + 20); cabeza.writeUInt32BE(pos, d + 8); cabeza.writeUInt32BE(largo, d + 12);
    partes.push(tabla, Buffer.alloc(-largo & 3)); pos += largo + (-largo & 3);
  }
  return Buffer.concat(partes);
}
for (const [de, a] of [['figtree/files/figtree-latin-400', 'figtree-400'], ['figtree/files/figtree-latin-700', 'figtree-700'], ['sora/files/sora-latin-700', 'sora-700']]) writeFileSync(`public/fuentes/${a}.ttf`, aTtf(readFileSync(`node_modules/@fontsource/${de}-normal.woff`)));
