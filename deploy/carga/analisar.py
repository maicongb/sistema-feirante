"""Resume uma rodada do teste de carga: python3 -I analisar.py resultados/<nome> <rampa_s> <patamar_s>
Lê pontos.json.gz (saída --out json do k6) e recursos.csv (docker stats). Só conta o patamar (100 pessoas)."""
import csv, gzip, json, sys, datetime, statistics
from collections import defaultdict

pasta, rampa, patamar = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
pts = []
with gzip.open(f'{pasta}/pontos.json.gz', 'rt') as f:
    for linha in f:
        o = json.loads(linha)
        if o.get('type') == 'Point' and o['metric'] == 'http_req_duration':
            d = o['data']
            t = datetime.datetime.fromisoformat(d['time'].replace('Z', '+00:00')).timestamp()
            pts.append((t, d['value'], d['tags'].get('tela', '?'), int(d['tags'].get('status', '0') or 0)))
t0 = min(p[0] for p in pts)
ini, fim = t0 + rampa, t0 + rampa + patamar
pat = [p for p in pts if ini <= p[0] < fim]

def pct(v, q):
    v = sorted(v)
    return v[min(len(v) - 1, int(round(q * (len(v) - 1))))] if v else 0

def linha(nome, xs):
    dur = [x[1] for x in xs]
    err = sum(1 for x in xs if x[3] == 0 or x[3] >= 400)
    l429 = sum(1 for x in xs if x[3] == 429)
    ok = [x[1] for x in xs if 200 <= x[3] < 400]
    return dict(tela=nome, n=len(xs), p50=pct(dur, .5), p95=pct(dur, .95), p99=pct(dur, .99),
                p95_ok=pct(ok, .95), erros_pct=100 * err / max(1, len(xs)), l429_pct=100 * l429 / max(1, len(xs)))

por = defaultdict(list)
for p in pat:
    por[p[2]].append(p)
api = [p for p in pat if not p[2].startswith('app:')]
res = dict(total=linha('todas as chamadas da API', api), rps=len(pat) / patamar,
           telas=sorted((linha(k, v) for k, v in por.items()), key=lambda r: -r['p95']),
           status=dict(sorted(defaultdict(int, {}).items())))
st = defaultdict(int)
for p in pat:
    st[p[3]] += 1
res['status'] = dict(sorted(st.items()))

# Recursos no patamar
def mib(s):
    n, u = float(s[:-3]), s[-3:]
    return n * {'MiB': 1, 'GiB': 1024, 'KiB': 1 / 1024}[u]
rec = defaultdict(lambda: {'cpu': [], 'mem': []})
with open(f'{pasta}/recursos.csv') as f:
    for r in csv.reader(f):
        if len(r) < 4 or not (ini <= int(r[0]) < fim):
            continue
        rec[r[1]]['cpu'].append(float(r[2].rstrip('%')))
        rec[r[1]]['mem'].append(mib(r[3].split(' / ')[0]))
res['recursos'] = {k: dict(cpu_media=statistics.mean(v['cpu']), cpu_max=max(v['cpu']),
                           mem_max_mib=max(v['mem'])) for k, v in rec.items() if v['cpu']}
json.dump(res, open(f'{pasta}/analise.json', 'w'), ensure_ascii=False, indent=1)
t = res['total']
print(f"{pasta}: {t['n']} chamadas no patamar, {res['rps']:.1f} req/s, p50 {t['p50']:.0f} ms, p95 {t['p95']:.0f} ms, "
      f"p99 {t['p99']:.0f} ms, erros {t['erros_pct']:.2f}% (429: {t['l429_pct']:.2f}%)")
print('status:', res['status'])
for k, v in res['recursos'].items():
    print(f"  {k}: CPU média {v['cpu_media']:.0f}% (máx {v['cpu_max']:.0f}%), memória máx {v['mem_max_mib']:.0f} MiB")
for r in res['telas']:
    print(f"  {r['tela']:<38} n={r['n']:<6} p50={r['p50']:6.0f} p95={r['p95']:6.0f} p99={r['p99']:6.0f} erros={r['erros_pct']:5.1f}% 429={r['l429_pct']:5.1f}%")
