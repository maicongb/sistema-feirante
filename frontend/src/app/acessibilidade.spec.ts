import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { estabilizar } from '../testing/ajudas';
import { FluxoAssociado } from './features/admin/associados/fluxo-associado';
import { ListaAssociados } from './features/admin/associados/lista-associados';
import { NovoAssociado } from './features/admin/associados/novo-associado';
import { PinGerado } from './features/admin/associados/pin-gerado';
import { EntrarDiretoria } from './features/admin/entrar/entrar-diretoria';
import { Carteirinha } from './features/feirante/carteirinha/carteirinha';
import { EntrarFeirante } from './features/feirante/entrar/entrar-feirante';
import { TrocarPin } from './features/feirante/trocar-pin/trocar-pin';

/**
 * INV-6 e INV-9 (docs/ux-tokens.md, seção 9): auditoria automática de acessibilidade (axe) nas
 * telas da fatia, sem violações críticas. O contraste é conferido nos tokens (tokens-ux.spec.ts),
 * porque o jsdom não calcula cores renderizadas.
 */
async function auditar(componente: Type<unknown>, antes?: (b: HttpTestingController) => void) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fluxo = TestBed.inject(FluxoAssociado);
  fluxo.pinGerado.set({ nome: 'Maria', pin: '483915', contexto: 'cadastro' });
  const fixture = TestBed.createComponent(componente);
  document.documentElement.lang = 'pt-BR';
  document.body.appendChild(fixture.nativeElement);
  await estabilizar(fixture);
  antes?.(TestBed.inject(HttpTestingController));
  await estabilizar(fixture);
  const resultado = await axe.run(fixture.nativeElement as HTMLElement, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  fixture.nativeElement.remove();
  return resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html).join(' | ')}`);
}

const associado = { id: 1, nome: 'Ana', telefone: '+5511987654321', status: 'ativo', criadoEm: new Date().toISOString() };

describe('acessibilidade (axe)', () => {
  it('T-F1 login do feirante', async () => expect(await auditar(EntrarFeirante)).toEqual([]));
  it('T-F2 trocar PIN', async () => expect(await auditar(TrocarPin)).toEqual([]));
  it('T-F3 carteirinha', async () =>
    expect(
      await auditar(Carteirinha, (b) =>
        b.expectOne('/api/v1/feirante/carteirinha').flush({
          nome: 'Maria Feirante',
          telefone: '+5511987654321',
          status: 'ativo',
          boxes: [],
          atualizadoEm: new Date().toISOString(),
        }),
      ),
    ).toEqual([]));
  it('T-A1 login da Diretoria', async () => expect(await auditar(EntrarDiretoria)).toEqual([]));
  it('T-A2 lista de associados', async () =>
    expect(
      await auditar(ListaAssociados, (b) =>
        b.expectOne('/api/v1/admin/associados?page=0&size=20').flush({
          content: [associado, { ...associado, id: 2, nome: 'Zeca', status: 'suspenso' }],
          page: 0,
          size: 20,
          totalElements: 2,
        }),
      ),
    ).toEqual([]));
  it('T-A3 novo associado', async () => expect(await auditar(NovoAssociado)).toEqual([]));
  it('tela de PIN gerado', async () => expect(await auditar(PinGerado)).toEqual([]));
});
