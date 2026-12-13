import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tokens de UX (docs/ux-tokens.md, seção 9): contraste, alvo de toque e tamanho de texto.
 * A fonte é o próprio `tokens.css`: se um valor mudar e o par cair, o teste falha na CI.
 */
const raiz = process.cwd();
const tokensCss = readFileSync(join(raiz, 'src/styles/tokens.css'), 'utf8');

function token(nome: string): string {
  const m = tokensCss.match(new RegExp(`--${nome}:\\s*([^;]+);`));
  if (!m) {
    throw new Error(`Token --${nome} não existe`);
  }
  return m[1].trim();
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [maior, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (maior + 0.05) / (menor + 0.05);
}

const PARES_TEXTO: [string, string][] = [
  ['feira-texto', 'feira-fundo'],
  ['feira-texto', 'feira-superficie'],
  ['feira-texto-2', 'feira-fundo'],
  ['feira-texto-2', 'feira-superficie'],
  ['feira-primaria', 'feira-fundo'],
  ['feira-primaria', 'feira-superficie'],
  ['feira-sobre-primaria', 'feira-primaria'],
  ['feira-sucesso', 'feira-sucesso-fundo'],
  ['feira-sucesso', 'feira-fundo'],
  ['feira-alerta', 'feira-alerta-fundo'],
  ['feira-alerta', 'feira-fundo'],
  ['feira-erro', 'feira-erro-fundo'],
  ['feira-erro', 'feira-fundo'],
  ['feira-info', 'feira-info-fundo'],
  // Cartão de comunicado novo (S8): texto comum sobre o fundo de destaque.
  ['feira-texto', 'feira-info-fundo'],
  ['feira-texto-2', 'feira-info-fundo'],
  ['feira-neutro', 'feira-neutro-fundo'],
  ['feira-neutro', 'feira-fundo'],
  ['feira-sobre-primaria', 'feira-faixa-offline'],
  ['feira-sobre-primaria', 'feira-faixa-reconectando'],
  ['feira-sobre-primaria', 'feira-faixa-falha'],
  ['feira-sobre-primaria', 'feira-perigo'],
  // v2.0 (identidade da Feira Noturna): fundo creme da página e cores da marca.
  ['feira-texto', 'feira-pagina'],
  ['feira-texto-2', 'feira-pagina'],
  ['feira-primaria', 'feira-pagina'],
  ['feira-marca', 'feira-pagina'],
  ['feira-marca', 'feira-fundo'],
  ['feira-sobre-marca', 'feira-marca'],
  ['feira-sobre-primaria', 'feira-primaria-forte'],
  ['feira-sobre-destaque', 'feira-destaque'],
  ['feira-texto', 'feira-destaque-fundo'],
  ['feira-marca', 'feira-destaque-fundo'],
  ['feira-laranja-texto', 'feira-pagina'],
  ['feira-laranja-texto', 'feira-fundo'],
  // Cartão amarelo da próxima feira na vitrine.
  ['feira-texto-2', 'feira-destaque-fundo'],
  ['feira-laranja-texto', 'feira-destaque-fundo'],
  ['feira-primaria-forte', 'feira-destaque-fundo'],
  // Banca sem foto: a inicial sobre o verde-claro.
  ['feira-marca', 'feira-sucesso-fundo'],
  ['feira-sucesso', 'feira-pagina'],
  ['feira-alerta', 'feira-pagina'],
  ['feira-erro', 'feira-pagina'],
  ['feira-neutro', 'feira-pagina'],
  ['feira-sobre-primaria', 'feira-marca'],
  // "Noturna" em amarelo no cabeçalho verde-mata (marca sobre fundo escuro).
  ['feira-destaque', 'feira-marca'],
];

describe('tokens de UX', () => {
  it.each(PARES_TEXTO)('texto %s sobre %s tem contraste de pelo menos 7:1 (INV-8)', (frente, fundo) => {
    expect(contraste(token(frente), token(fundo))).toBeGreaterThanOrEqual(7);
  });

  it.each(['feira-borda'])('componente %s sobre o fundo tem contraste de pelo menos 3:1', (nome) => {
    expect(contraste(token(nome), token('feira-fundo'))).toBeGreaterThanOrEqual(3);
    expect(contraste(token(nome), token('feira-pagina'))).toBeGreaterThanOrEqual(3);
  });

  it('o amarelo de destaque, usado como marca da aba ativa, se distingue do verde da marca (3:1)', () => {
    expect(contraste(token('feira-destaque'), token('feira-marca'))).toBeGreaterThanOrEqual(3);
  });

  it('alvos de toque seguem o mínimo de 48 px (INV-7)', () => {
    expect(parseInt(token('feira-alvo'))).toBeGreaterThanOrEqual(48);
    expect(parseInt(token('feira-botao-principal'))).toBeGreaterThanOrEqual(56);
    expect(parseInt(token('feira-campo'))).toBeGreaterThanOrEqual(56);
  });

  it('o tamanho mínimo de texto é 16 px (INV-7)', () => {
    expect(parseFloat(token('feira-fonte-apoio')) * 16).toBeGreaterThanOrEqual(16);
  });
});

function arquivos(pasta: string, ext: string[]): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) {
      return arquivos(caminho, ext);
    }
    return ext.some((e) => nome.endsWith(e)) && !nome.endsWith('.spec.ts') ? [caminho] : [];
  });
}

describe('estilos do app', () => {
  const fontes = arquivos(join(raiz, 'src'), ['.ts', '.css']).filter((f) => !f.includes('testing'));

  function tamanhoEmPx(valor: string): number | null {
    const v = valor.trim();
    const var_ = v.match(/^var\(--([a-z0-9-]+)\)$/);
    if (var_) {
      return tamanhoEmPx(token(var_[1]));
    }
    const rem = v.match(/^([\d.]+)rem$/);
    if (rem) {
      return parseFloat(rem[1]) * 16;
    }
    const px = v.match(/^([\d.]+)px$/);
    return px ? parseFloat(px[1]) : null;
  }

  it('nenhum font-size declarado fica abaixo de 16 px (INV-7)', () => {
    const abaixo: string[] = [];
    for (const arquivo of fontes) {
      for (const m of readFileSync(arquivo, 'utf8').matchAll(/font-size:\s*([^;]+);/g)) {
        const px = tamanhoEmPx(m[1]);
        if (px !== null && px < 16) {
          abaixo.push(`${arquivo}: ${m[0]}`);
        }
      }
    }
    expect(abaixo).toEqual([]);
  });

  it('nenhum controle declara altura abaixo de 48 px (INV-7)', () => {
    // Faixas só de enfeite, que nunca são tocáveis (o toldo listrado do cartaz).
    const DECORATIVOS = ['var(--feira-toldo)'];
    const baixos: string[] = [];
    for (const arquivo of fontes) {
      for (const m of readFileSync(arquivo, 'utf8').matchAll(/(?:^|[\s;{])(min-height|height):\s*([^;]+);/g)) {
        if (DECORATIVOS.includes(m[2].trim())) {
          continue;
        }
        const px = tamanhoEmPx(m[2]);
        if (px !== null && px > 1 && px < 48) {
          baixos.push(`${arquivo}: ${m[1]}: ${m[2]}`);
        }
      }
    }
    // 1px é o texto só para leitor de tela (invisível). Só os ícones (1.25em) e o ponto de ícone usam altura menor, e não são tocáveis.
    expect(baixos).toEqual([]);
  });

  it('a regra global garante 48 px para todo elemento tocável', () => {
    const base = readFileSync(join(raiz, 'src/styles/base.css'), 'utf8');
    expect(base).toMatch(/button,\s*input,\s*select,\s*textarea,\s*a\[appBotao\]\s*\{\s*min-height:\s*var\(--feira-alvo\)/);
  });
});
