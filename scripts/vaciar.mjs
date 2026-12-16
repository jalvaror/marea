// npm run vaciar: borra SOLO los datos de prueba de este computador. Cierra Marea antes de usarlo.
import { rmSync } from 'node:fs';
import { DATOS } from './datos.mjs';
rmSync(DATOS, { recursive: true, force: true }); console.log('Datos de prueba borrados');
