import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AoVivo, OpcoesDoCanal } from '../../../core/ao-vivo/ao-vivo';
import { SomDeAviso } from '../../../core/ao-vivo/som-de-aviso';
import { SessaoService } from '../../../core/auth/sessao.service';
import { ConexaoService } from '../../../core/conexao.service';
import { ReservaDoFeirante } from '../../../core/http/api.service';
import { ArmazenamentoLocal } from '../../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../../core/offline/fila-de-envio';
import { botaoPorTexto, digitar, estabilizar, texto } from '../../../../testing/ajudas';
import { Reserva } from './reserva';
import { Reservas } from './reservas';

function tokenDe(associadoId: number): string {
  const corpo = btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '');
  return `cabecalho.${corpo}.assinatura`;
}

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url: string, metodo = 'GET'): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.urlWithParams === url && r.method === metodo);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido ${metodo} ${url}`);
}

/** Canal ao vivo falso: guarda as opções para o teste simular o aviso do servidor. */
let canais: OpcoesDoCanal[] = [];
const aoVivoFalso = { abrir: (o: OpcoesDoCanal) => (canais.push(o), { fechar: () => undefined }) };

async function abrir<T>(componente: Type<T>, entradas: Record<string, unknown> = {}) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: AoVivo, useValue: aoVivoFalso },
    ],
  });
  canais = [];
  TestBed.inject(SessaoService).entrar({
    accessToken: tokenDe(7),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  const armazenamento = TestBed.inject(ArmazenamentoLocal);
  await armazenamento.limparTudo();
  const fixture = TestBed.createComponent(componente);
  for (const [nome, valor] of Object.entries(entradas)) {
    fixture.componentRef.setInput(nome, valor);
  }
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  return {
    el,
    assentar,
    armazenamento,
    backend: TestBed.inject(HttpTestingController),
    conexao: TestBed.inject(ConexaoService),
    fila: TestBed.inject(FilaDeEnvio),
  };
}

const reserva = (id: number, extra: Partial<ReservaDoFeirante> = {}): ReservaDoFeirante => ({
  id,
  codigo: `CODIGO${id}A`,
  estado: 'PENDENTE',
  diaFeira: '2026-12-12',
  retiradaHorario: '09:30',
  clienteNome: 'Joana Souza',
  clienteTelefone: '+5511977778888',
  observacao: 'Bem madurinho',
  itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
  criadoEm: '2026-12-11T10:00:00Z',
  fechamentoEm: '2026-12-12T15:00:00Z',
  ...extra,
});

describe('T-F7 reservas', () => {
  it('lista as pendentes por padrão, com horário, cliente e itens, e filtra', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([
      reserva(1),
      reserva(2, { retiradaHorario: '10:00', clienteNome: 'Pedro', estado: 'CONFIRMADA' }),
    ]);
    await assentar();
    expect(texto(el)).toContain('12/12/2026 às 09:30');
    expect(texto(el)).toContain('Joana Souza · CODIGO1A');
    expect(texto(el)).toContain('2 kg de Tomate');
    expect(texto(el)).toContain('Aguardando resposta');
    expect(texto(el)).not.toContain('Pedro');

    botaoPorTexto(el, 'Confirmadas').click();
    await assentar();
    expect(texto(el)).toContain('Pedro');
    expect(texto(el)).not.toContain('Joana');
    botaoPorTexto(el, 'Todas').click();
    await assentar();
    expect(el.querySelectorAll('app-selo-reserva').length).toBe(2);
  });

  it('sem reservas mostra o estado vazio', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([]);
    await assentar();
    expect(texto(el)).toContain('Nenhuma reserva pendente');
  });

  it('sem conexão, abre a lista guardada no aparelho com "Atualizado em"', async () => {
    const { backend, el, assentar, armazenamento } = await abrir(Reservas);
    await armazenamento.gravarDado('reservas', { associadoId: 7, valor: [reserva(1)], gravadoEm: Date.now() });
    (await pedido(backend, '/api/v1/feirante/reservas')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('CODIGO1A');
    expect(texto(el)).toContain('Atualizado em');
  });

  it('o estado provisório da fila já aparece na lista, com "Pendente de envio"', async () => {
    const { backend, el, assentar, fila, conexao } = await abrir(Reservas);
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    conexao.online.set(false);
    await fila.responderReserva(1, 'confirmacao');
    botaoPorTexto(el, 'Todas').click();
    await assentar();
    expect(texto(el)).toContain('Confirmada');
    expect(texto(el)).toContain('Pendente de envio');
  });
});

describe('reservas ao vivo', () => {
  it('abre o canal do feirante com token, e um aviso busca a lista sem piscar e anuncia a reserva nova', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    expect(canais).toHaveLength(1);
    expect(canais[0].url).toBe('/api/v1/feirante/reservas/eventos');
    expect(canais[0].comToken).toBe(true);
    expect(el.querySelector('.nova')).toBeNull();

    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1), reserva(2, { clienteNome: 'Pedro' })]);
    await assentar();
    expect(texto(el)).toContain('Chegou uma reserva nova.');
    expect(texto(el)).toContain('Pedro');
    expect(texto(el)).not.toContain('Carregando');
    expect(el.querySelector('[role=status] .nova')).not.toBeNull();

    botaoPorTexto(el, 'Entendi').click();
    await assentar();
    expect(el.querySelector('.nova')).toBeNull();
  });

  it('toca o som só quando chega reserva nova (nunca na primeira carga) e respeita o botão de silenciar', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    const som = TestBed.inject(SomDeAviso);
    const tocar = vi.spyOn(som, 'tocar').mockImplementation(() => undefined);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    expect(tocar).not.toHaveBeenCalled();

    // Aviso sem reserva nova (outra mudança): nada de som.
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    expect(tocar).not.toHaveBeenCalled();

    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1), reserva(2)]);
    await assentar();
    expect(tocar).toHaveBeenCalledTimes(1);

    expect(texto(el)).toContain('Som e vibração: ligado');
    expect(el.querySelector('button.som')?.getAttribute('aria-pressed')).toBe('true');
    vi.spyOn(som, 'preparar').mockImplementation(() => undefined);
    botaoPorTexto(el, 'Som e vibração').click();
    await assentar();
    expect(texto(el)).toContain('Som e vibração: desligado');
    expect(el.querySelector('button.som')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('o primeiro toque na tela prepara o áudio', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    const preparar = vi.spyOn(TestBed.inject(SomDeAviso), 'preparar').mockImplementation(() => undefined);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    el.querySelector('main')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(preparar).toHaveBeenCalled();
  });

  it('se a busca do aviso falhar, a lista de agora fica e nenhum erro aparece', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([reserva(1)]);
    await assentar();
    canais[0].aoBuscar();
    (await pedido(backend, '/api/v1/feirante/reservas')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('CODIGO1A');
    expect(el.querySelector('.aviso')).toBeNull();
  });
});

describe('T-F8 reserva', () => {
  it('pendente: confirma pela fila, mostra "Enviado" e oferece avisar o cliente no WhatsApp', async () => {
    const { backend, el, assentar, fila } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1));
    await assentar();
    expect(texto(el)).toContain('Reserva CODIGO1A');
    expect(texto(el)).toContain('(11) 97777-8888');
    expect(texto(el)).toContain('Bem madurinho');
    expect(el.querySelector('a[href^="https://wa.me/"]')).toBeNull();

    botaoPorTexto(el, 'Confirmar').click();
    const req = await pedido(backend, '/api/v1/feirante/reservas/1/confirmacao', 'POST');
    await assentar();
    expect(texto(el)).toContain('Confirmada');
    req.flush(reserva(1, { estado: 'CONFIRMADA', mensagemSugerida: 'Olá, Joana! Sua reserva foi confirmada.' }));
    await assentar();
    expect(texto(el)).toContain('Enviado');
    const whatsapp = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/5511977778888"]')!;
    expect(decodeURIComponent(whatsapp.href)).toContain('Olá, Joana! Sua reserva foi confirmada.');
    expect(texto(el)).toContain('Marcar como retirada');
  });

  it('sem conexão a confirmação fica "Pendente de envio" e conclui ao religar; repetir não muda nada', async () => {
    const { backend, el, assentar, fila, conexao } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1));
    await assentar();
    conexao.online.set(false);
    botaoPorTexto(el, 'Confirmar').click();
    await assentar();
    expect(texto(el)).toContain('Pendente de envio');
    expect(texto(el)).toContain('Confirmada');
    // Sem rede ainda não existe mensagem para avisar o cliente.
    expect(el.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    backend.expectNone('/api/v1/feirante/reservas/1/confirmacao');

    conexao.online.set(true);
    const req = await pedido(backend, '/api/v1/feirante/reservas/1/confirmacao', 'POST');
    req.flush(reserva(1, { estado: 'CONFIRMADA', mensagemSugerida: 'Pode retirar.' }));
    await assentar();
    expect(texto(el)).toContain('Enviado');
    expect(fila.pendentes()).toBe(0);
  });

  it('recusar pede confirmação e só então envia', async () => {
    const { backend, el, assentar, fila } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1));
    await assentar();
    botaoPorTexto(el, 'Recusar').click();
    await assentar();
    expect(texto(el)).toContain('Recusar esta reserva?');
    backend.expectNone('/api/v1/feirante/reservas/1/recusa');
    botaoPorTexto(el, 'Recusar reserva').click();
    const req = await pedido(backend, '/api/v1/feirante/reservas/1/recusa', 'POST');
    req.flush(reserva(1, { estado: 'RECUSADA', mensagemSugerida: 'Infelizmente não deu.' }));
    await assentar();
    expect(texto(el)).toContain('Recusada');
    expect(el.querySelector('a[href^="https://wa.me/"]')).not.toBeNull();
  });

  it('409 (reserva expirou) falha na hora com o motivo, e dá para descartar', async () => {
    const { backend, el, assentar, fila } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1));
    await assentar();
    botaoPorTexto(el, 'Confirmar').click();
    (await pedido(backend, '/api/v1/feirante/reservas/1/confirmacao', 'POST')).flush(
      { detail: 'Esta reserva expirou.', codigo: 'RESERVA_EXPIRADA' },
      { status: 409, statusText: 'Conflict' },
    );
    await assentar();
    expect(texto(el)).toContain('Esta reserva expirou.');
    expect(texto(el)).toContain('Falhou. Toque para tentar de novo');
    botaoPorTexto(el, 'Descartar').click();
    await assentar();
    expect(texto(el)).not.toContain('Falhou');
    expect(texto(el)).toContain('Aguardando resposta');
  });

  it('confirmada: marca como retirada', async () => {
    const { backend, el, assentar, fila } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1, { estado: 'CONFIRMADA' }));
    await assentar();
    expect(texto(el)).not.toContain('Recusar');
    botaoPorTexto(el, 'Marcar como retirada').click();
    (await pedido(backend, '/api/v1/feirante/reservas/1/conclusao', 'POST')).flush(reserva(1, { estado: 'CONCLUIDA' }));
    await assentar();
    expect(texto(el)).toContain('Retirada');
    expect(texto(el)).not.toContain('Marcar como retirada');
  });

  it('FI-S4: lista e detalhe mostram o lugar e o aviso de feira cancelada ou de data sem ir', async () => {
    const lugar = { nome: 'Estacionamento de Samambaia', endereco: 'QS 1, Samambaia' };
    const lista = await abrir(Reservas);
    (await pedido(lista.backend, '/api/v1/feirante/reservas')).flush([
      reserva(1, { local: lugar, aviso: 'FEIRA_CANCELADA' }),
      reserva(2, { clienteNome: 'Pedro', aviso: 'NAO_VAI' }),
    ]);
    await lista.assentar();
    expect(texto(lista.el)).toContain('Estacionamento de Samambaia');
    expect(texto(lista.el)).toContain('A feira deste dia foi cancelada. Avise o cliente.');
    expect(texto(lista.el)).toContain('Você não vai nesta data. Avise o cliente.');
    TestBed.resetTestingModule();

    const detalhe = await abrir(Reserva, { id: '1' });
    (await pedido(detalhe.backend, '/api/v1/feirante/reservas/1')).flush(reserva(1, { local: lugar, aviso: 'FEIRA_CANCELADA' }));
    await detalhe.assentar();
    expect(texto(detalhe.el)).toContain('Estacionamento de Samambaia, QS 1, Samambaia');
    expect(texto(detalhe.el)).toContain('A feira deste dia foi cancelada. Avise o cliente.');
  });

  it('reserva de outra banca ou inexistente: "Reserva não encontrada"', async () => {
    const { backend, el, assentar } = await abrir(Reserva, { id: '9' });
    (await pedido(backend, '/api/v1/feirante/reservas/9')).flush(
      { detail: 'Reserva não encontrada.', codigo: 'NAO_ENCONTRADO' },
      { status: 404, statusText: 'Not Found' },
    );
    await assentar();
    expect(texto(el)).toContain('Reserva não encontrada');
  });

  it('depois de anonimizada, sem nome nem telefone, não oferece o WhatsApp', async () => {
    const { backend, el, assentar } = await abrir(Reserva, { id: '1' });
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(
      reserva(1, { estado: 'CONCLUIDA', clienteNome: undefined, clienteTelefone: undefined, observacao: undefined }),
    );
    await assentar();
    expect(texto(el)).toContain('Dados apagados (30 dias)');
    expect(el.querySelector('a[href^="https://wa.me/"]')).toBeNull();
  });
});

describe('S5 reservas vencidas e dados apagados', () => {
  it('lista mostra "Expirada" e "Encerrada" em "Todas" e "Dados apagados" no lugar do cliente', async () => {
    const { backend, el, assentar } = await abrir(Reservas);
    (await pedido(backend, '/api/v1/feirante/reservas')).flush([
      reserva(1, { estado: 'EXPIRADA' }),
      reserva(2, { estado: 'ENCERRADA' }),
      reserva(3, { estado: 'CONCLUIDA', clienteNome: undefined, clienteTelefone: undefined, observacao: undefined }),
    ]);
    await assentar();
    expect(texto(el)).toContain('Nenhuma reserva pendente');
    botaoPorTexto(el, 'Todas').click();
    await assentar();
    expect(texto(el)).toContain('Expirada');
    expect(texto(el)).toContain('Encerrada');
    expect(texto(el)).toContain('Dados apagados · CODIGO3A');
    expect(texto(el)).not.toContain('Joana Souza · CODIGO3A');
  });

  it('sem conexão, a lista guardada perde nome e telefone de reservas com mais de 30 dias (Q-5)', async () => {
    const { backend, el, assentar, armazenamento } = await abrir(Reservas);
    const velha = reserva(1, { criadoEm: new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString(), estado: 'CONCLUIDA' });
    const nova = reserva(2, { estado: 'CONFIRMADA' });
    await armazenamento.gravarDado('reservas', { associadoId: 7, valor: [velha, nova], gravadoEm: Date.now() });
    (await pedido(backend, '/api/v1/feirante/reservas')).error(new ProgressEvent('error'));
    await assentar();
    botaoPorTexto(el, 'Todas').click();
    await assentar();
    expect(texto(el)).toContain('Dados apagados · CODIGO1A');
    expect(texto(el)).toContain('Joana Souza · CODIGO2A');
    const guardado = await armazenamento.lerDado<ReservaDoFeirante[]>('reservas');
    expect(guardado!.valor[0].clienteNome).toBeUndefined();
    expect(guardado!.valor[0].clienteTelefone).toBeUndefined();
    expect(guardado!.valor[1].clienteTelefone).toBe('+5511977778888');
  });

  it('detalhe de reserva expirada ou encerrada: sem botões de ação e com o motivo', async () => {
    for (const [estado, frase] of [
      ['EXPIRADA', 'Esta reserva expirou: a feira fechou sem resposta.'],
      ['ENCERRADA', 'Esta reserva foi encerrada ao fim da feira.'],
    ] as const) {
      TestBed.resetTestingModule();
      const { backend, el, assentar } = await abrir(Reserva, { id: '1' });
      (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1, { estado }));
      await assentar();
      expect(texto(el)).toContain(frase);
      for (const nome of ['Confirmar', 'Recusar', 'Marcar como retirada']) {
        expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === nome)).toBe(false);
      }
    }
  });

  it('fila: confirmar com a rede desligada e religar depois do fechamento falha com o motivo e o estado volta ao real', async () => {
    const { backend, el, assentar, fila, conexao } = await abrir(Reserva, { id: '1' });
    await fila.iniciar(7);
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1));
    await assentar();
    conexao.online.set(false);
    botaoPorTexto(el, 'Confirmar').click();
    await assentar();
    expect(texto(el)).toContain('Pendente de envio');
    expect(texto(el)).toContain('Confirmada');

    conexao.online.set(true);
    (await pedido(backend, '/api/v1/feirante/reservas/1/confirmacao', 'POST')).flush(
      { detail: 'Esta reserva expirou.', codigo: 'RESERVA_EXPIRADA' },
      { status: 409, statusText: 'Conflict' },
    );
    await assentar();
    expect(texto(el)).toContain('Esta reserva expirou.');
    expect(texto(el)).toContain('Falhou. Toque para tentar de novo');
    // O estado que a tela mostrava por antecipação sai de cena: volta o que o servidor tem.
    expect(el.querySelector('app-selo-reserva')?.textContent).not.toContain('Confirmada');
  });
});

describe('Pix da banca na reserva', () => {
  const BANCA = '/api/v1/feirante/banca';
  const comPix = { id: 3, nome: 'Banca da Maria', visivelNaVitrine: true, primeiraAbertura: false,
    pix: { chave: '52998224725', tipo: 'CPF', titular: 'Maria da Silva', cidade: 'Brasilia' } };

  it('confirmada: põe o valor com desconto, a mensagem leva o link e o total, e marca como paga', async () => {
    const { backend, el, assentar } = await abrir(Reserva, { id: '1' });
    const confirmada = reserva(1, { estado: 'CONFIRMADA', mensagemSugerida: 'Pode retirar.' });
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(confirmada);
    (await pedido(backend, BANCA)).flush(comPix);
    await assentar();
    expect(texto(el)).toContain('Pagamento por Pix');
    expect(texto(el)).not.toContain('Cadastre a chave Pix');

    digitar(el, 'Valor para o Pix (opcional)', '45,5x');
    botaoPorTexto(el, 'Salvar valor').click();
    await assentar();
    expect(texto(el)).toContain('Digite o valor assim: 45,50.');
    backend.expectNone('/api/v1/feirante/reservas/1/valor');

    digitar(el, 'Valor para o Pix (opcional)', '45,50');
    botaoPorTexto(el, 'Salvar valor').click();
    const req = await pedido(backend, '/api/v1/feirante/reservas/1/valor', 'PUT');
    expect(req.request.body).toEqual({ valor: 45.5 });
    req.flush({ ...confirmada, valorPix: 45.5 });
    await assentar();
    expect(texto(el)).toContain('Valor salvo.');
    const whatsapp = decodeURIComponent(el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!.href);
    expect(whatsapp).toContain('Pode retirar. Total: R$ 45,50. Para pagar por Pix, abra: ');
    expect(whatsapp).toContain('/reserva/CODIGO1A');

    botaoPorTexto(el, 'Marcar como paga').click();
    await assentar();
    expect(texto(el)).toContain('Confira no extrato do banco se o Pix chegou.');
    backend.expectNone('/api/v1/feirante/reservas/1/pagamento');
    botaoPorTexto(el.querySelector('app-dialogo-confirmacao')!, 'Marcar como paga').click();
    (await pedido(backend, '/api/v1/feirante/reservas/1/pagamento', 'POST')).flush({
      ...confirmada, valorPix: 45.5, pagoEm: '2026-12-12T12:30:00Z',
    });
    await assentar();
    expect(texto(el)).toContain('Paga (R$ 45,50). Marcada em 12/12/2026 às 09:30.');
    expect(el.querySelector('app-dialogo-confirmacao')).toBeNull();
    // Depois de paga, a mensagem volta a ser só a do servidor.
    expect(decodeURIComponent(el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!.href)).not.toContain(
      'Para pagar por Pix',
    );

    botaoPorTexto(el, 'Desfazer: não recebi').click();
    (await pedido(backend, '/api/v1/feirante/reservas/1/pagamento', 'DELETE')).flush({ ...confirmada, valorPix: 45.5 });
    await assentar();
    expect(texto(el)).toContain('Marcar como paga');
    expect((el.querySelector('input[inputmode="decimal"]') as HTMLInputElement).value).toBe('45,50');
  });

  it('sem chave cadastrada avisa e não põe link na mensagem; sem conexão não marca como paga', async () => {
    const { backend, el, assentar, conexao } = await abrir(Reserva, { id: '1' });
    (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(
      reserva(1, { estado: 'CONFIRMADA', mensagemSugerida: 'Pode retirar.' }),
    );
    (await pedido(backend, BANCA)).flush({ ...comPix, pix: undefined });
    await assentar();
    expect(texto(el)).toContain('Cadastre a chave Pix da banca para o cliente pagar pelo app do banco.');
    expect(el.querySelector('a[href="/minha-banca/pix"]')).not.toBeNull();
    expect(decodeURIComponent(el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!.href)).not.toContain('Pix');

    conexao.online.set(false);
    botaoPorTexto(el, 'Marcar como paga').click();
    await assentar();
    botaoPorTexto(el.querySelector('app-dialogo-confirmacao')!, 'Marcar como paga').click();
    (await pedido(backend, '/api/v1/feirante/reservas/1/pagamento', 'POST')).error(new ProgressEvent('error'), {
      status: 0,
      statusText: '',
    });
    await assentar();
    expect(texto(el)).toContain('Sem conexão. Para isso é preciso internet.');
  });

  it('pendente ou recusada não mostram o pagamento', async () => {
    for (const estado of ['PENDENTE', 'RECUSADA'] as const) {
      TestBed.resetTestingModule();
      const { backend, el, assentar } = await abrir(Reserva, { id: '1' });
      (await pedido(backend, '/api/v1/feirante/reservas/1')).flush(reserva(1, { estado }));
      (await pedido(backend, BANCA)).flush(comPix);
      await assentar();
      expect(texto(el)).not.toContain('Pagamento por Pix');
    }
  });
});
