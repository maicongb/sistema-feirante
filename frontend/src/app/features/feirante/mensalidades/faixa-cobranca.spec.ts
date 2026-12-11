import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SituacaoCobranca } from '../../../core/http/api.service';
import { estabilizar, texto } from '../../../../testing/ajudas';
import { CobrancaFeirante } from './cobranca-feirante';
import { FaixaCobranca, avisoDeCobranca } from './faixa-cobranca';

const base: SituacaoCobranca = {
  status: 'ativo',
  visivelNaVitrine: true,
  totalEmAberto: 0,
  totalVencido: 0,
};

describe('faixa de alerta de cobrança', () => {
  it('em dia, não aparece', () => {
    expect(avisoDeCobranca(base)).toBeNull();
    expect(avisoDeCobranca(null)).toBeNull();
  });

  it('dentro da tolerância, diz quantos dias a banca continua na vitrine', () => {
    const a = avisoDeCobranca({ ...base, status: 'inadimplente', diasToleranciaRestantes: 5 });
    expect(a?.texto).toBe('Você tem mensalidade vencida. Sua banca continua na vitrine por mais 5 dias.');
    expect(a?.variante).toBe('alerta');
    expect(avisoDeCobranca({ ...base, status: 'inadimplente', diasToleranciaRestantes: 1 })?.texto).toContain('por mais 1 dia.');
    expect(avisoDeCobranca({ ...base, status: 'inadimplente', diasToleranciaRestantes: 0 })?.texto).toContain('Hoje é o último dia.');
  });

  it('esgotada, diz que a banca está oculta e não recebe reservas', () => {
    const a = avisoDeCobranca({ ...base, status: 'inadimplente', diasToleranciaRestantes: 0, visivelNaVitrine: false });
    expect(a?.texto).toBe('Sua banca está oculta e não recebe reservas até você regularizar.');
    expect(a?.variante).toBe('erro');
  });

  it('suspenso, diz que só a Diretoria reativa', () => {
    expect(avisoDeCobranca({ ...base, status: 'suspenso', visivelNaVitrine: false })?.texto).toContain('Só a Diretoria pode reativar');
  });

  it('a faixa mostra o texto, o link para as mensalidades e some quando o feirante regulariza', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const cobranca = TestBed.inject(CobrancaFeirante);
    cobranca.situacao.set({ ...base, status: 'inadimplente', diasToleranciaRestantes: 3 });
    const fixture = TestBed.createComponent(FaixaCobranca);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('por mais 3 dias');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/mensalidades');
    cobranca.situacao.set({ ...base });
    await estabilizar(fixture);
    expect(texto(el)).toBe('');
  });
});
