// Dónde viven los datos locales. Windows no abre rutas de más de 260 letras,
// así que si el proyecto está en una carpeta muy honda se usa la carpeta temporal.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const DATOS = process.env.MAREA_DATOS || (process.platform === 'win32' && process.cwd().length > 120 ? join(tmpdir(), 'marea-datos') : join(process.cwd(), '.wrangler', 'state'));
export const WRANGLER = join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
