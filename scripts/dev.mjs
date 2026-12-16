// npm run dev: prepara la base y abre Marea en este computador.
import { spawn, spawnSync } from 'node:child_process';
import { DATOS, WRANGLER } from './datos.mjs';
const puerto = process.env.PORT || '8787', env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const m = spawnSync(process.execPath, [WRANGLER, 'd1', 'migrations', 'apply', 'marea', '--local', '--persist-to', DATOS], { stdio: 'inherit', env });
if (m.status) process.exit(m.status);
const h = spawn(process.execPath, [WRANGLER, 'dev', '--port', puerto, '--persist-to', DATOS, '--show-interactive-dev-session=false'], { stdio: 'inherit', env });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => h.kill(s));
h.on('exit', (c) => process.exit(c ?? 0));
