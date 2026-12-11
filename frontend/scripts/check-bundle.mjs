// REQ-23 / RNF-PWA-04: o JS inicial não pode passar de 300 KB comprimido (gzip). Falha o build se passar.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMITE = 300 * 1024;
// Gate de variação (S9): linha de base versionada + margem. O teto de 300 KB é o requisito; este protege contra o aumento aos poucos.
const base = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'bundle-base.json'), 'utf8'));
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
const maximo = base.baseKB + base.margemKB;
if (total / 1024 > maximo) {
  console.error(
    `FALHA: JS inicial = ${kb} KB, acima da linha de base ${base.baseKB} KB + ${base.margemKB} KB (${maximo.toFixed(1)} KB). ` +
      'Reduza ou, se o aumento for aceito, atualize scripts/bundle-base.json.',
  );
  process.exit(1);
}
console.log(`  variação sobre a base de ${base.baseKB} KB: ${(total / 1024 - base.baseKB >= 0 ? '+' : '')}${(total / 1024 - base.baseKB).toFixed(1)} KB (máx. +${base.margemKB} KB)`);
console.log(`OK: JS inicial = ${kb} KB comprimido (limite 300 KB).`);

// Chunks sob demanda novos grandes: informativo (não bloqueia).
const grandes = [];
for (const arq of existsSync(pasta) ? readdirSync(pasta) : []) {
  if (!arq.endsWith('.js') || arquivos.has(arq) || /^(ngsw|worker|safety|polyfills)/.test(arq)) continue;
  const kbChunk = gzipSync(readFileSync(join(pasta, arq)), { level: 9 }).length / 1024;
  if (kbChunk > base.chunkNovoMaxKB) grandes.push(`${arq} ${kbChunk.toFixed(1)} KB`);
}
if (grandes.length) console.log(`  informativo: chunks sob demanda acima de ${base.chunkNovoMaxKB} KB: ${grandes.join(', ')}`);
