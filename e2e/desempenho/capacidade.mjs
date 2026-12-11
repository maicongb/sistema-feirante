// RNF-CAP-01 (S9, informativo): 100 leituras públicas simultâneas, p95 <= 1 s. Sem dependência.
//   node desempenho/capacidade.mjs [url-base]      (padrão: E2E_URL ou http://localhost:8090)
// Os limites por IP de leitura pública (120/min) valem na stack real: rode contra a stack de E2E (limites altos)
// ou ajuste FEIRA_LIMITE_PUBLICO_POR_MINUTO. Resultado informativo: imprime o p95 e sai com 1 só se passar de 1 s e
// CAPACIDADE_BLOQUEIA=1 estiver definido.
const base = process.argv[2] ?? process.env.E2E_URL ?? 'http://localhost:8090';
const rotas = ['/api/v1/public/feira', '/api/v1/public/bancas', '/api/v1/public/produtos'];
const SIMULTANEOS = 100;

async function medir(rota) {
  const t0 = performance.now();
  const r = await fetch(base + rota);
  await r.arrayBuffer();
  return { ms: performance.now() - t0, status: r.status };
}

let falhou = false;
for (const rota of rotas) {
  await medir(rota); // esquenta
  const resultados = await Promise.all(Array.from({ length: SIMULTANEOS }, () => medir(rota)));
  const tempos = resultados.map((r) => r.ms).sort((a, b) => a - b);
  const p95 = tempos[Math.ceil(tempos.length * 0.95) - 1];
  const erros = resultados.filter((r) => r.status !== 200).length;
  console.log(`${rota}: ${SIMULTANEOS} simultâneas, p95 = ${p95.toFixed(0)} ms, máx. = ${tempos.at(-1).toFixed(0)} ms, não-200 = ${erros}`);
  if (p95 > 1000 || erros > 0) falhou = true;
}
console.log(falhou ? 'Acima da meta (p95 <= 1 s, sem erro).' : 'Dentro da meta (p95 <= 1 s).');
process.exit(falhou && process.env.CAPACIDADE_BLOQUEIA === '1' ? 1 : 0);
