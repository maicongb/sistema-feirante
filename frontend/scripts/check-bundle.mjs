// REQ-23 / RNF-PWA-04: o JS inicial não pode passar de 300 KB comprimido (gzip). Falha o build se passar.
import { readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const LIMITE = 300 * 1024;
const pasta = process.argv[2] ?? 'dist/frontend/browser';
const indexHtml = join(pasta, 'index.html');
if (!existsSync(indexHtml)) {
  console.error(`Não achei ${indexHtml}. Rode "ng build" antes.`);
  process.exit(2);
}

const html = readFileSync(indexHtml, 'utf8');
// JS inicial = scripts da página + pré-carregamentos de módulos (chunks carregados no início).
const arquivos = new Set();
for (const m of html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)) arquivos.add(m[1]);
for (const m of html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+\.js)"/g)) arquivos.add(m[1]);
for (const m of html.matchAll(/<link[^>]+href="([^"]+\.js)"[^>]+rel="modulepreload"/g)) arquivos.add(m[1]);

if (arquivos.size === 0) {
  console.error('Nenhum JS inicial encontrado no index.html.');
  process.exit(2);
}

let total = 0;
for (const arq of arquivos) {
  const bytes = gzipSync(readFileSync(join(pasta, arq)), { level: 9 }).length;
  total += bytes;
  console.log(`  ${arq.padEnd(40)} ${(bytes / 1024).toFixed(1)} KB (gzip)`);
}
const kb = (total / 1024).toFixed(1);
if (total > LIMITE) {
  console.error(`FALHA: JS inicial = ${kb} KB comprimido, acima do limite de 300 KB.`);
  process.exit(1);
}
console.log(`OK: JS inicial = ${kb} KB comprimido (limite 300 KB).`);
