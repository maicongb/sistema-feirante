import type { AcompanhamentoDaReserva, ReservaCriada } from '../http/api.service';
import {
  CHAVE_HISTORICO,
  LIMITE_DO_HISTORICO,
  PREFIXO_COPIA,
  ReservaNoHistorico,
  anotarLeitura,
  daReservaCriada,
  devolverAoHistorico,
  estaAberta,
  gravarNoHistorico,
  lerHistorico,
  limparHistorico,
  linkVencido,
  marcarLinkVencido,
  podeMudar,
  temHistorico,
  textoParaMandar,
  tirarDoHistorico,
} from './historico-do-cliente';

const AGORA = new Date('2026-12-19T12:00:00Z');
const DIA = 24 * 60 * 60 * 1000;

/** A resposta do envio, como o servidor manda (com campos que o histórico não pode guardar, para provar o filtro). */
function criada(extra: Partial<ReservaCriada> = {}): ReservaCriada {
  return {
    codigo: 'R7K2M9XP',
    estado: 'PENDENTE',
    diaFeira: '2026-12-21',
    retiradaHorario: '19:30',
    itens: [{ nome: 'Tomate', quantidade: '2 kg', precoUnitario: 8, unidade: 'KG', subtotal: 16 }],
    somaDosItens: 16,
    itensSemPreco: 0,
    whatsappBanca: '+5561999990000',
    local: { nome: 'Estacionamento de Samambaia', endereco: 'QS 1' },
    boxes: [{ numero: '12', setor: 'Hortifrúti', latitude: -15.8, longitude: -48.1 }],
    ...extra,
  };
}

function leitura(extra: Partial<AcompanhamentoDaReserva> = {}): AcompanhamentoDaReserva {
  return {
    codigo: 'R7K2M9XP',
    estado: 'CONFIRMADA',
    banca: { id: 5, nome: 'Banca da Maria' },
    diaFeira: '2026-12-21',
    retiradaHorario: '19:30',
    itens: [{ nome: 'Tomate', quantidade: '2 kg', subtotal: 16 }],
    disponivelAte: new Date(AGORA.getTime() + 29 * DIA).toISOString(),
    boxes: [{ numero: '40', setor: 'Outro setor' }],
    ...extra,
  };
}

function linha(codigo: string, extra: Partial<ReservaNoHistorico> = {}): ReservaNoHistorico {
  return {
    ...daReservaCriada(criada({ codigo }), { id: 5, nome: 'Banca da Maria' }, AGORA),
    ...extra,
  };
}

describe('histórico do cliente no aparelho', () => {
  beforeEach(() => localStorage.clear());

  it('HC-2: grava sem nome, telefone, observação, chave Pix nem WhatsApp da banca', () => {
    const comDados = {
      ...criada(),
      clienteNome: 'Joana Cliente',
      clienteTelefone: '+5561988887777',
      observacao: 'sem cebola',
    } as ReservaCriada;
    expect(
      gravarNoHistorico(daReservaCriada(comDados, { id: 5, nome: 'Banca da Maria' }, AGORA), AGORA),
    ).toBe(true);
    anotarLeitura(
      {
        ...leitura({
          pix: {
            chave: 'maria@pix.com',
            tipo: 'EMAIL',
            titular: 'Fulana Titular',
            valor: 15,
            copiaECola: '000201X',
          },
        }),
        clienteNome: 'Joana Cliente',
      } as AcompanhamentoDaReserva,
      AGORA,
    );
    const bruto = localStorage.getItem(CHAVE_HISTORICO)!;
    for (const proibido of [
      'Joana',
      '8888',
      '7777',
      'sem cebola',
      'maria@pix.com',
      '000201',
      '99990000',
      'Fulana',
    ]) {
      expect(bruto).not.toContain(proibido);
    }
    const [r] = lerHistorico(AGORA);
    expect(r.valorCombinado).toBe(15);
    expect(r.boxesDoDia).toEqual([{ numero: '12', setor: 'Hortifrúti' }]);
    expect(r.banca).toEqual({ id: 5, nome: 'Banca da Maria' });
  });

  it('HC-3: a leitura depois não troca o box do dia da reserva pelo box de hoje', () => {
    gravarNoHistorico(linha('R7K2M9XP'), AGORA);
    anotarLeitura(leitura(), AGORA);
    expect(lerHistorico(AGORA)[0].boxesDoDia).toEqual([{ numero: '12', setor: 'Hortifrúti' }]);
    expect(lerHistorico(AGORA)[0].estado).toBe('CONFIRMADA');
  });

  it('P-3: guarda o valor combinado depois que o Pix some da resposta, e o "Pagamento recebido"', () => {
    anotarLeitura(leitura({ pix: { chave: 'x', tipo: 'EMAIL', titular: 'M', valor: 15 } }), AGORA);
    anotarLeitura(leitura({ pagamentoRecebido: true }), AGORA);
    const [r] = lerHistorico(AGORA);
    expect(r.valorCombinado).toBe(15);
    expect(r.pagamentoRecebido).toBe(true);
  });

  it('HC-6: traz as cópias antigas da página "Sua reserva" uma vez só', () => {
    localStorage.setItem(
      PREFIXO_COPIA + 'ANTIGA01',
      JSON.stringify({
        reserva: leitura({ codigo: 'ANTIGA01', diaFeira: '2026-12-10' }),
        gravadoEm: AGORA.toISOString(),
      }),
    );
    localStorage.setItem(PREFIXO_COPIA + 'QUEBRADA', '{nada');
    const lista = lerHistorico(AGORA);
    expect(lista.map((r) => r.codigo)).toEqual(['ANTIGA01']);
    // Feira de 10/12 já passou: o box de "hoje" não vira o box do dia.
    expect(lista[0].boxesDoDia).toBeUndefined();
    // Uma cópia que aparece depois da migração não entra sozinha.
    localStorage.setItem(
      PREFIXO_COPIA + 'NOVA0001',
      JSON.stringify({ reserva: leitura({ codigo: 'NOVA0001' }), gravadoEm: AGORA.toISOString() }),
    );
    expect(lerHistorico(AGORA).map((r) => r.codigo)).toEqual(['ANTIGA01']);
  });

  it('HC-10: guarda no máximo 50, saindo as mais antigas', () => {
    for (let i = 0; i < LIMITE_DO_HISTORICO + 5; i++) {
      const dia = new Date(Date.UTC(2026, 9, 1) + i * DIA).toISOString().slice(0, 10);
      gravarNoHistorico(linha(`COD${String(i).padStart(5, '0')}`, { diaFeira: dia }), AGORA);
    }
    const lista = lerHistorico(AGORA);
    expect(lista).toHaveLength(LIMITE_DO_HISTORICO);
    expect(lista[0].codigo).toBe('COD00054');
    expect(lista.at(-1)!.codigo).toBe('COD00005');
  });

  it('P-2: apaga a reserva feita há mais de 6 meses', () => {
    gravarNoHistorico(linha('VELHA001', { criadaEm: '2026-06-18T12:00:00Z' }), AGORA);
    gravarNoHistorico(linha('RECENTE1', { criadaEm: '2026-06-20T12:00:00Z' }), AGORA);
    expect(lerHistorico(AGORA).map((r) => r.codigo)).toEqual(['RECENTE1']);
  });

  it('funciona sem localStorage (navegador bloqueado) sem lançar erro', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('bloqueado', 'SecurityError');
      },
    });
    try {
      expect(gravarNoHistorico(linha('R7K2M9XP'), AGORA)).toBe(false);
      expect(lerHistorico(AGORA)).toEqual([]);
      expect(temHistorico(AGORA)).toBe(false);
      expect(tirarDoHistorico(['R7K2M9XP'], AGORA).reservas).toEqual([]);
      expect(() => anotarLeitura(leitura(), AGORA)).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });

  it('aberta, terminada e link vencido', () => {
    const hoje = '2026-12-19';
    expect(estaAberta(linha('A', { estado: 'PENDENTE' }), AGORA)).toBe(true);
    expect(estaAberta(linha('B', { estado: 'CONFIRMADA', diaFeira: hoje }), AGORA)).toBe(true);
    expect(estaAberta(linha('C', { estado: 'CONFIRMADA', diaFeira: '2026-12-18' }), AGORA)).toBe(
      false,
    );
    expect(estaAberta(linha('D', { estado: 'CONCLUIDA' }), AGORA)).toBe(false);
    const vencida = linha('E', { linkValeAte: '2026-12-01T00:00:00Z' });
    expect(linkVencido(vencida, AGORA)).toBe(true);
    expect(estaAberta(vencida, AGORA)).toBe(false);
    expect(podeMudar(vencida, AGORA)).toBe(false);
    // Confirmada de feira passada ainda pode virar "Retirada": consulta, mas não pede confirmação para tirar.
    expect(podeMudar(linha('C', { estado: 'CONFIRMADA', diaFeira: '2026-12-18' }), AGORA)).toBe(
      true,
    );
    expect(podeMudar(linha('D', { estado: 'RECUSADA' }), AGORA)).toBe(false);
  });

  it('o servidor não acha mais: a linha fica, com o link vencido', () => {
    gravarNoHistorico(linha('R7K2M9XP'), AGORA);
    marcarLinkVencido('R7K2M9XP', AGORA);
    const [r] = lerHistorico(AGORA);
    expect(linkVencido(r, new Date(AGORA.getTime() + 1))).toBe(true);
  });

  describe('apagar (seção 10)', () => {
    const copia = (codigo: string) =>
      JSON.stringify({ reserva: leitura({ codigo }), gravadoEm: AGORA.toISOString() });

    it('HC-11: tirar apaga a linha e a cópia, e a migração não traz de volta', () => {
      lerHistorico(AGORA); // já migrado
      gravarNoHistorico(linha('R7K2M9XP'), AGORA);
      localStorage.setItem(PREFIXO_COPIA + 'R7K2M9XP', copia('R7K2M9XP'));
      tirarDoHistorico(['R7K2M9XP'], AGORA);
      expect(localStorage.getItem(PREFIXO_COPIA + 'R7K2M9XP')).toBeNull();
      expect(lerHistorico(AGORA)).toEqual([]);
      expect(temHistorico(AGORA)).toBe(false);
    });

    it('HC-15: desfazer devolve a linha e a cópia exatamente como estavam', () => {
      gravarNoHistorico(linha('R7K2M9XP'), AGORA);
      gravarNoHistorico(linha('OUTRA001', { diaFeira: '2026-12-01', estado: 'CONCLUIDA' }), AGORA);
      localStorage.setItem(PREFIXO_COPIA + 'R7K2M9XP', copia('R7K2M9XP'));
      const antes = lerHistorico(AGORA);
      const removidas = tirarDoHistorico(['R7K2M9XP'], AGORA);
      devolverAoHistorico(removidas, AGORA);
      expect(lerHistorico(AGORA)).toEqual(antes);
      expect(localStorage.getItem(PREFIXO_COPIA + 'R7K2M9XP')).toBe(copia('R7K2M9XP'));
    });

    it('HC-14: limpar só as terminadas mantém as abertas; limpar tudo esvazia', () => {
      gravarNoHistorico(linha('ABERTA01', { estado: 'PENDENTE' }), AGORA);
      gravarNoHistorico(linha('FEITA001', { estado: 'CONCLUIDA', diaFeira: '2026-12-01' }), AGORA);
      gravarNoHistorico(
        linha('VENCIDA1', { estado: 'PENDENTE', linkValeAte: '2026-12-01T00:00:00Z' }),
        AGORA,
      );
      expect(
        limparHistorico(true, AGORA)
          .reservas.map((r) => r.codigo)
          .sort(),
      ).toEqual(['FEITA001', 'VENCIDA1']);
      expect(lerHistorico(AGORA).map((r) => r.codigo)).toEqual(['ABERTA01']);
      limparHistorico(false, AGORA);
      expect(lerHistorico(AGORA)).toEqual([]);
    });

    it('HC-16: abrir o link de novo devolve a reserva à lista', () => {
      gravarNoHistorico(linha('R7K2M9XP'), AGORA);
      tirarDoHistorico(['R7K2M9XP'], AGORA);
      anotarLeitura(leitura(), AGORA);
      expect(lerHistorico(AGORA).map((r) => r.codigo)).toEqual(['R7K2M9XP']);
    });
  });

  it('o texto para mandar a si mesmo leva código, banca, dia, hora e o link', () => {
    expect(
      textoParaMandar({
        codigo: 'R7K2M9XP',
        banca: 'Banca da Maria',
        diaFeira: '2026-12-21',
        retiradaHorario: '19:30',
      }),
    ).toBe(
      `Minha reserva R7K2M9XP na banca Banca da Maria, dia 21/12 às 19:30: ${location.origin}/reserva/R7K2M9XP`,
    );
  });
});
