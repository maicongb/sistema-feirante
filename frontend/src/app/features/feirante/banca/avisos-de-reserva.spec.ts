import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { AvisoNoCelular, EstadoDoAviso } from '../../../core/push/aviso-no-celular';
import { AvisosDeReserva } from './avisos-de-reserva';

async function abrir(estado: EstadoDoAviso, mensagem: string | null = null) {
  const falso = {
    estado: signal<EstadoDoAviso>(estado),
    mensagem: signal<string | null>(mensagem),
    ocupado: signal(false),
    carregar: vi.fn(),
    ativar: vi.fn(),
    desativar: vi.fn(),
    testar: vi.fn(),
  };
  TestBed.configureTestingModule({ providers: [{ provide: AvisoNoCelular, useValue: falso }] });
  const fixture = TestBed.createComponent(AvisosDeReserva);
  await estabilizar(fixture);
  return { falso, el: fixture.nativeElement as HTMLElement, fixture };
}

describe('cartão "Avisos de reserva no celular"', () => {
  it('carrega o estado ao abrir', async () => {
    const { falso } = await abrir('desligado');
    expect(falso.carregar).toHaveBeenCalledTimes(1);
  });

  it('indisponível: o cartão nem aparece', async () => {
    const { el } = await abrir('indisponivel');
    expect(texto(el)).toBe('');
  });

  it('desligado: explica que o aviso não mostra dado do cliente e oferece ativar', async () => {
    const { el, falso } = await abrir('desligado');
    expect(texto(el)).toContain('Avisos de reserva no celular');
    expect(texto(el)).toContain('não mostra o nome nem o telefone do cliente');
    botaoPorTexto(el, 'Ativar avisos').click();
    expect(falso.ativar).toHaveBeenCalled();
  });

  it('ligado: oferece testar e desativar', async () => {
    const { el, falso } = await abrir('ligado');
    expect(texto(el)).toContain('Avisos ativados neste aparelho.');
    botaoPorTexto(el, 'Enviar aviso de teste').click();
    botaoPorTexto(el, 'Desativar avisos').click();
    expect(falso.testar).toHaveBeenCalled();
    expect(falso.desativar).toHaveBeenCalled();
  });

  it('iPhone: manda instalar na tela inicial; bloqueado: manda liberar nas configurações', async () => {
    expect(texto((await abrir('instalar-no-iphone')).el)).toContain('instale o app na tela inicial');
    TestBed.resetTestingModule();
    expect(texto((await abrir('bloqueado')).el)).toContain('bloqueados neste aparelho');
  });

  it('sem conexão: oferece tentar de novo; o resultado da ação é anunciado em role=status', async () => {
    const { el, falso } = await abrir('sem-conexao', 'Aviso de teste enviado.');
    botaoPorTexto(el, 'Tentar de novo').click();
    expect(falso.carregar).toHaveBeenCalledTimes(2);
    expect(texto(el)).toContain('Aviso de teste enviado.');
  });
});
