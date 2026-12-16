import { chromium } from 'playwright-core';
const M = `<g fill="#0A1533"><rect x="19" y="26" width="14" height="50" rx="7"/><rect x="67" y="26" width="14" height="50" rx="7"/><path d="M42 31 L58 31 L50 49 Z" stroke="#0A1533" stroke-width="8" stroke-linejoin="round"/></g>`;
const b = await chromium.launch({ channel: 'msedge' });
for (const [n, t, rx, k] of [['192', 192, 24, 1], ['512', 512, 24, 1], ['180', 180, 0, 1], ['512-lleno', 512, 0, 0.78]]) {
  const p = await b.newPage({ viewport: { width: t, height: t } });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style><svg width="${t}" height="${t}" viewBox="0 0 100 100"><rect width="100" height="100" rx="${rx}" fill="#FF8A75"/><g transform="translate(${50 - 50 * k} ${50 - 50 * k}) scale(${k})">${M}</g></svg>`);
  await p.screenshot({ path: `public/iconos/${n}.png`, omitBackground: true });
}
await b.close();
