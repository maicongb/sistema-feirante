import { ReservaDoFeirante } from '../http/api.service';
import { podarReservasVencidas } from './retencao';

const DIA = 24 * 60 * 60 * 1000;
const AGORA = Date.parse('2026-12-11T12:00:00Z');

const reserva = (id: number, idadeEmDias: number): ReservaDoFeirante => ({
  id,
  codigo: `COD${id}`,
  estado: 'CONCLUIDA',
  diaFeira: '2026-11-01',
  retiradaHorario: '09:30',
  clienteNome: 'Joana Souza',
  clienteTelefone: '+5511977778888',
  observacao: 'Bem madurinho',
  itens: [{ nome: 'Tomate', quantidade: '2 kg' }],
  criadoEm: new Date(AGORA - idadeEmDias * DIA).toISOString(),
  fechamentoEm: '2026-11-01T15:00:00Z',
  mensagemSugerida: 'Olá, Joana!',
});

describe('podarReservasVencidas (S5, Q-5)', () => {
  it('tira nome, telefone, observação e mensagem de quem passou de 30 dias, e mantém o histórico', () => {
    const [velha] = podarReservasVencidas([reserva(1, 31)], AGORA);
    expect(velha.clienteNome).toBeUndefined();
    expect(velha.clienteTelefone).toBeUndefined();
    expect(velha.observacao).toBeUndefined();
    expect(velha.mensagemSugerida).toBeUndefined();
    expect(velha).toMatchObject({ id: 1, codigo: 'COD1', estado: 'CONCLUIDA', itens: [{ nome: 'Tomate', quantidade: '2 kg' }] });
  });

  it('não mexe em reserva com 30 dias ou menos', () => {
    const lista = [reserva(1, 30), reserva(2, 2)];
    expect(podarReservasVencidas(lista, AGORA)).toBe(lista);
  });

  it('devolve a mesma lista quando não há nada a podar, inclusive de reserva já anonimizada', () => {
    const { clienteNome, clienteTelefone, observacao, mensagemSugerida, ...apagada } = reserva(3, 40);
    void clienteNome, clienteTelefone, observacao, mensagemSugerida;
    const lista = [apagada as ReservaDoFeirante];
    expect(podarReservasVencidas(lista, AGORA)).toBe(lista);
  });
});
