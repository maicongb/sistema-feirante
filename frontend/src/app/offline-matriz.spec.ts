import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { SessaoService } from './core/auth/sessao.service';
import { estabilizar, texto } from '../testing/ajudas';

/**
 * S9 (US-37, RNF-RES-06, RNF-USA-05): conteúdo nunca carregado e sem conexão mostra "Sem conexão. Tente novamente."
 * (sem código nem erro técnico). A matriz abaixo diz, para CADA rota do app, como a tela se comporta; o teste
 * falha se uma rota nova não estiver na matriz.
 *
 *  - leitura:    tela que carrega dados. Sem cache e sem rede, mostra a mensagem padrão (este spec prova).
 *  - formulario: tela que só envia (entrar, trocar PIN, novo): a falta de rede aparece ao enviar, com mensagem própria.
 *  - local:      lê só o próprio aparelho (pendências, Minhas reservas): não precisa de rede.
 *  - redireciona: sem conteúdo.
 */
type Tipo = 'leitura' | 'formulario' | 'redireciona' | 'local';
const MATRIZ: Record<string, Tipo> = {
  '': 'leitura', // vitrine
  'bancas/:id': 'leitura',
  'bancas/:id/reservar': 'leitura',
  'reserva/:codigo': 'leitura', // F2-S9: acompanhamento pelo cliente
  entrar: 'formulario',
  'trocar-pin': 'formulario',
  carteirinha: 'leitura',
  comunicados: 'leitura',
  pendencias: 'local',
  'minhas-reservas': 'local', // histórico do cliente: lê só o próprio aparelho; sem rede, mostra o guardado
  mensalidades: 'leitura',
  'minha-banca': 'leitura',
  'minha-banca/cartaz': 'leitura',
  'minha-banca/pix': 'leitura', // Pix da banca: lê do servidor; salvar exige rede
  'minha-banca/boxes': 'leitura', // posição dos boxes no mapa: lê do servidor; salvar exige rede
  reservas: 'leitura',
  'reservas/:id': 'leitura',
  produtos: 'leitura',
  'produtos/novo': 'formulario',
  'produtos/:id': 'leitura',
  'diretoria/entrar': 'formulario',
  'diretoria/cartazes': 'leitura',
  'diretoria': 'redireciona',
  'diretoria/associados': 'leitura',
  'diretoria/associados/novo': 'formulario',
  'diretoria/associados/pin-gerado': 'formulario',
  'diretoria/associados/:id': 'leitura',
  'diretoria/setores': 'leitura',
  'diretoria/feira': 'leitura',
  'diretoria/lugares': 'leitura', // FI-S1: lugares e mudanças por data
  'diretoria/cobranca': 'leitura',
  'diretoria/cobranca/configuracao': 'leitura',
  'diretoria/cobranca/resumo': 'leitura',
  'diretoria/comunicados': 'leitura',
  'diretoria/categorias': 'leitura',
  'diretoria/minha-conta': 'formulario',
  'diretoria/contas': 'leitura',
  'diretoria/contas/nova': 'formulario',
  'diretoria/contas/senha-gerada': 'formulario',
  '**': 'redireciona',
};

interface Folha {
  caminho: string;
  rota: Route;
}

function achatar(lista: Route[], prefixo = ''): Folha[] {
  const folhas: Folha[] = [];
  for (const r of lista) {
    const caminho = [prefixo, r.path ?? ''].filter(Boolean).join('/');
    if (r.children) {
      folhas.push(...achatar(r.children, caminho));
      // O pai com layout carregado sob demanda não é uma tela de conteúdo.
    } else {
      folhas.push({ caminho, rota: r });
    }
  }
  return folhas;
}

const FOLHAS = achatar(routes).filter((f) => !(f.rota.redirectTo && f.caminho !== '**' && f.caminho !== 'diretoria'));

describe('matriz offline (US-37)', () => {
  it('toda rota do app está na matriz, e a matriz não tem rota que não existe mais', () => {
    const existentes = FOLHAS.map((f) => f.caminho).sort();
    const redirecionamentos = ['diretoria'];
    const esperadas = Object.keys(MATRIZ)
      .filter((k) => !redirecionamentos.includes(k) || existentes.includes(k))
      .sort();
    expect(existentes).toEqual(esperadas);
  });

  const leituras = FOLHAS.filter((f) => MATRIZ[f.caminho] === 'leitura' && f.rota.loadComponent);

  it.each(leituras.map((f) => [f.caminho, f] as const))('%s: sem cache e sem rede, mostra "Sem conexão. Tente novamente."', async (_c, folha) => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    // Sessão de feirante e de Diretoria para as telas que leem; nenhuma delas tem cópia guardada.
    TestBed.inject(SessaoService).entrar({
      accessToken: `c.${btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId: 99 })).replace(/=+$/, '')}.a`,
      expiraEm: new Date(Date.now() + 1e7).toISOString(),
      perfil: 'FEIRANTE',
      deveTrocarPin: false,
    });
    const classe = (await (folha.rota.loadComponent as () => Promise<Type<unknown>>)()) as Type<unknown>;
    const fixture = TestBed.createComponent(classe);
    if (folha.caminho.includes(':id')) {
      fixture.componentRef.setInput('id', '1');
    }
    if (folha.caminho.includes(':codigo')) {
      fixture.componentRef.setInput('codigo', 'R7K2M9XP');
    }
    await estabilizar(fixture);
    const backend = TestBed.inject(HttpTestingController);
    for (let i = 0; i < 3; i++) {
      backend.match(() => true).forEach((r) => !r.cancelled && r.error(new ProgressEvent('error')));
      await new Promise((r) => setTimeout(r, 25));
      await estabilizar(fixture);
    }
    const conteudo = texto(fixture.nativeElement as HTMLElement);
    expect(conteudo).toContain('Sem conexão. Tente novamente.');
    expect(conteudo).not.toMatch(/HttpErrorResponse|status 0|undefined|ProgressEvent/);
  });
});
