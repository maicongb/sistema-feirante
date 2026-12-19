import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { Unidade } from '../../shared/util/unidade';

const BASE = '/api/v1';
const CABECALHO_JPEG = { 'Content-Type': 'image/jpeg' };
const CABECALHO_PDF = { 'Content-Type': 'application/pdf' };

/** Endereço público da foto (F2-S3): a miniatura (até 320 px) nas listas, a grande no topo da página da banca. */
export function enderecoDaFoto(id: string, tamanho: 'miniatura' | 'grande' = 'miniatura'): string {
  return `${BASE}/public/imagens/${id}${tamanho === 'miniatura' ? '/miniatura' : ''}`;
}

export interface LoginFeiranteResposta {
  accessToken: string;
  expiraEm: string;
  deveTrocarPin: boolean;
}

export interface LoginDiretoriaResposta {
  accessToken: string;
  expiraEm: string;
  /** F2-S1: conta criada por outra pessoa da Diretoria, ou com a senha redefinida. */
  deveTrocarSenha: boolean;
}

/** F2-S1: conta da Diretoria (`GET /admin/contas`). `voce` marca a conta do próprio token. */
export interface ContaDaDiretoria {
  id: number;
  nome: string;
  email: string;
  ativa: boolean;
  deveTrocarSenha: boolean;
  criadaEm: string;
  voce: boolean;
}

export interface PedidoDeConta {
  nome: string;
  email: string;
  /** Sem ela, o servidor gera a senha e a devolve uma vez em `senhaGerada`. */
  senhaInicial?: string;
}

export type StatusAssociado = 'ativo' | 'inadimplente' | 'suspenso';

export interface Carteirinha {
  nome: string;
  telefone: string;
  status: StatusAssociado;
  /** `local`: o lugar da feira do box (FI-S2). */
  boxes: { numero: string; setor: string; local?: string }[];
  atualizadoEm: string;
  /** Foto da carteirinha (F2-S5, US-07); ausente sem foto. Nunca tem endereço público. */
  fotoId?: string | null;
  /**
   * FI-S3: dias da semana em que ele vai, com o lugar de costume. `desde` só vem se o dia ainda vai começar;
   * `ate`, se o dia tem fim. Ausentes numa carteirinha guardada antes da FI-S3.
   */
  dias?: { diaSemana: number; local?: string; desde?: string; ate?: string }[];
  /** FI-S3: as próximas datas em que ele não vai (até 3). */
  ausencias?: string[];
}

export interface AssociadoResumo {
  id: number;
  nome: string;
  telefone: string;
  status: StatusAssociado;
  criadoEm: string;
  /** Soma dos lançamentos em aberto e a parte já vencida (S6). */
  valorEmAberto: number;
  valorVencido: number;
  emAtraso: boolean;
  /** Algum lançamento em aberto com "pagamento informado" (S7). */
  pagamentoInformado: boolean;
  /** Vencimento mais antigo em aberto, só para inadimplente (S7). */
  inadimplenteDesde?: string;
  visivelNaVitrine: boolean;
}

/** Comunicados (S8). */
export type VisibilidadeComunicado = 'INTERNO' | 'PUBLICO';
export type SituacaoComunicado = 'VIGENTE' | 'VENCIDO' | 'RETIRADO';

export interface ComunicadoDoFeirante {
  id: number;
  titulo: string;
  texto: string;
  visibilidade: VisibilidadeComunicado;
  publicadoEm: string;
  /** Último dia de validade (aaaa-mm-dd), ou ausente quando não vence. */
  validoAte?: string | null;
  lido: boolean;
  /** Tamanho do PDF anexado (F2-S6); ausente quando não há documento ou ele não pode ser baixado agora. */
  documentoTamanhoBytes?: number | null;
}

export interface ComunicadoPublico {
  id: number;
  titulo: string;
  texto: string;
  publicadoEm: string;
  validoAte?: string | null;
  /** Tamanho do PDF anexado (F2-S6); ausente quando não há documento ou ele não pode ser baixado agora. */
  documentoTamanhoBytes?: number | null;
}

export interface ComunicadoAdmin {
  id: number;
  titulo: string;
  texto: string;
  visibilidade: VisibilidadeComunicado;
  publicadoEm: string;
  validoAte?: string | null;
  situacao: SituacaoComunicado;
  leituras: number;
  totalAssociados: number;
  /** Tamanho do PDF anexado (F2-S6); ausente sem documento. Some ao retirar. */
  documentoTamanhoBytes?: number | null;
}

/** F2-S10 (US-52): quem ainda não abriu um comunicado interno. `lidos + naoLeram.length === total`. */
export interface NaoLeuComunicado {
  associadoId: number;
  nome: string;
  /** Como o servidor guarda: +5561987654321. */
  telefone: string;
}

export interface PainelDeLeitura {
  comunicadoId: number;
  titulo: string;
  situacao: SituacaoComunicado;
  lidos: number;
  total: number;
  naoLeram: NaoLeuComunicado[];
}

export interface PedidoDeComunicado {
  titulo: string;
  texto: string;
  visibilidade: VisibilidadeComunicado;
  validoAte: string | null;
}

export interface Pagina<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface AssociadoCriado extends AssociadoResumo {
  pinGerado?: string;
}

export interface BoxDoAssociado {
  id: number;
  numero: string;
  setor: string;
  /** O lugar da feira do box (FI-S2). */
  local?: string;
  /** Data (aaaa-mm-dd) em que o vínculo começou. */
  desde: string;
}

export interface AssociadoDetalhe extends AssociadoResumo {
  atualizadoEm: string;
  boxes: BoxDoAssociado[];
  /** Foto da carteirinha (F2-S5); só a Diretoria põe, troca e remove. */
  fotoId?: string | null;
  /** SEG-04: false quando a Diretoria desligou o acesso do feirante ao app. */
  acessoAtivo: boolean;
}

export interface MudancaDeStatus {
  id: number;
  /** Ausente na primeira mudança registrada pelo sistema. */
  statusAnterior?: StatusAssociado;
  statusNovo: StatusAssociado;
  origem: 'DIRETORIA' | 'SISTEMA';
  autorId?: number;
  motivo?: string;
  criadoEm: string;
}

export interface Setor {
  id: number;
  nome: string;
  ordem: number;
  /** O lugar da feira do setor (FI-S2). Não muda depois de criado. */
  localId: number;
  local: string;
}

export interface Box {
  id: number;
  numero: string;
  setorId: number;
  setor: string;
  /** Sempre o lugar do setor (FI-S2): o box não muda de lugar. */
  localId: number;
  local: string;
  /** Ausente quando o box usa o valor padrão da cobrança; 0 isenta. */
  valorIndividual?: number;
  /** Posição do box no mapa; ausente até alguém informar. */
  latitude?: number;
  longitude?: number;
  /** Só vem quando o box está vinculado. */
  titular?: { id: number; nome: string };
}

/** Campos que a Diretoria ainda não preencheu vêm ausentes. */
export interface ConfiguracaoCobranca {
  valorPadraoBox?: number;
  diaVencimento?: number;
  toleranciaDias: number;
  chavePix?: string;
  whatsappAssociacao?: string;
  limiteReservasPendentes: number;
  /** F2-S8: nome do recebedor (até 25) e cidade (até 15) do Pix Copia e Cola com valor. */
  pixNomeRecebedor?: string;
  pixCidade?: string;
  /** Só na resposta do servidor: se o Pix com valor está ligado e como a chave vai no código. */
  pixComValor?: PixComValor;
  /** FI-S5: como a mensalidade é calculada. Ausente fica como está no servidor. */
  regraCobranca?: RegraCobranca;
  /** FI-S5: valor de cada feira nas regras por dia. */
  valorPorFeira?: number;
  /** SEG-02: só no envio. Senha de quem salva, exigida quando muda chave Pix, recebedor, cidade ou WhatsApp. */
  senhaAtual?: string;
}

/** SEG-02: mudança recente na chave Pix, no recebedor, na cidade ou no WhatsApp (últimos 7 dias). */
export interface MudancaSensivel {
  quando: string;
  campos: ('chavePix' | 'pixNomeRecebedor' | 'pixCidade' | 'whatsappAssociacao')[];
}

/** FI-S5: mensal por box (como antes), por dia de feira, ou por dia e por lugar. */
export type RegraCobranca = 'MENSAL_POR_BOX' | 'POR_DIA' | 'POR_DIA_E_LOCAL';

/**
 * FI-S5: uma linha da conta da mensalidade. Sem valor é só aviso; negativo é desconto (o arredondamento de
 * mensalidades geradas antes de 13/12/2026).
 */
export interface ItemDaConta {
  descricao: string;
  valor?: number | null;
}

export type PendenciaPixComValor = 'SEM_CHAVE' | 'CHAVE_NAO_RECONHECIDA' | 'SEM_NOME' | 'SEM_CIDADE';

/** F2-S8 (C-11): o que falta para o botão "Copiar Pix com valor" aparecer ao feirante. */
export interface PixComValor {
  ativo: boolean;
  tipoChave?: 'ALEATORIA' | 'EMAIL' | 'TELEFONE' | 'CPF' | 'CNPJ';
  chaveNoCodigo?: string;
  pendencias: PendenciaPixComValor[];
}

export type EstadoLancamento = 'EM_ABERTO' | 'PAGO' | 'CANCELADO';
export type FiltroLancamento = 'EM_ABERTO' | 'VENCIDO' | 'PAGO' | 'CANCELADO';
export type FormaPagamento = 'PIX' | 'DINHEIRO' | 'BOLETO' | 'OUTRO';

/** F2-S7 (US-50): quantidade e soma de um grupo de lançamentos do mês. */
export interface TotalDoMes {
  quantidade: number;
  total: number;
}

export interface RecebidoPorForma extends TotalDoMes {
  forma: FormaPagamento;
}

/** O recebido no mês por mês do serviço: "AAAA-MM" da mensalidade, null nas taxas. */
export interface RecebidoPorReferencia extends TotalDoMes {
  referencia: string | null;
}

/** Associado inadimplente ou suspenso hoje, com o que tem em aberto em todos os meses (C-4). Nunca o telefone. */
export interface AssociadoEmAtencao {
  id: number;
  nome: string;
  status: StatusAssociado;
  inadimplenteDesde: string | null;
  emAberto: number;
}

/** F2-S7 (US-50): resumo do mês da Diretoria. Previsto = recebido + em aberto; vencido faz parte do em aberto. */
export interface ResumoDoMes {
  competencia: string;
  previsto: TotalDoMes;
  recebido: TotalDoMes;
  emAberto: TotalDoMes;
  vencido: TotalDoMes;
  cancelado: TotalDoMes;
  recebidoPorForma: RecebidoPorForma[];
  recebidoPorReferencia: RecebidoPorReferencia[];
  inadimplentesESuspensos: AssociadoEmAtencao[];
}

export interface Lancamento {
  id: number;
  associadoId: number;
  associadoNome?: string;
  tipo: 'MENSALIDADE' | 'TAXA';
  /** "AAAA-MM", só nas mensalidades. */
  competencia?: string;
  descricao: string;
  valor: number;
  vencimento: string;
  estado: EstadoLancamento;
  vencido: boolean;
  pagoEm?: string;
  forma?: FormaPagamento;
  observacao?: string;
  criadoEm: string;
  /** O feirante avisou que pagou; o lançamento segue em aberto até a baixa (S7). */
  pagamentoInformadoEm?: string;
  /** Print do pagamento enviado pelo feirante (F2-S4); some 90 dias depois da baixa ou do cancelamento. */
  comprovanteId?: string | null;
  /** FI-S5: conta detalhada; vazia nas avulsas e nas mensalidades de antes. */
  itens?: ItemDaConta[];
}

/** O que o feirante vê da própria cobrança (S7). */
export interface SituacaoCobranca {
  status: StatusAssociado;
  inadimplenteDesde?: string;
  /** Só para inadimplente; 0 = hoje é o último dia visível. */
  diasToleranciaRestantes?: number;
  visivelNaVitrine: boolean;
  totalEmAberto: number;
  totalVencido: number;
}

export interface LancamentoDoFeirante {
  id: number;
  tipo: 'MENSALIDADE' | 'TAXA';
  competencia?: string;
  descricao: string;
  valor: number;
  vencimento: string;
  estado: EstadoLancamento;
  vencido: boolean;
  pagoEm?: string;
  forma?: FormaPagamento;
  pagamentoInformadoEm?: string;
  /** Só nos lançamentos em aberto. */
  mensagemSugerida?: string;
  /** Print do pagamento (F2-S4); nulo sem comprovante. */
  comprovanteId?: string | null;
  /** F2-S8: Pix Copia e Cola com o valor deste lançamento; só em aberto e com a configuração completa. */
  pixCopiaECola?: string;
  /** FI-S5: conta detalhada; vazia nas avulsas e nas mensalidades de antes. */
  itens?: ItemDaConta[];
}

/** Resposta do envio e da remoção do comprovante (F2-S4). */
export interface SituacaoDoComprovante {
  comprovanteId?: string | null;
  informadoEm?: string;
}

export interface DadosDePagamento {
  chavePix?: string;
  whatsappAssociacao?: string;
}

export interface PagamentoInformado {
  informadoEm: string;
  whatsappAssociacao?: string;
  mensagemSugerida: string;
}

export type MotivoIgnorada = 'SUSPENSO' | 'JA_GERADA' | 'SEM_BOX' | 'ISENTO' | 'SEM_FEIRA_NO_MES';

export interface PorMotivo {
  motivo: MotivoIgnorada;
  quantidade: number;
}

export interface PreviaMensalidades {
  competencia: string;
  vencimento: string;
  associadosAbrangidos: number;
  valorTotal: number;
  jaGeradas: number;
  ignoradasPorMotivo: PorMotivo[];
  /** A competência já venceu: os lançamentos nascem vencidos (S7). */
  vencimentoJaPassou: boolean;
  /** O mês escolhido é o atual, que ainda não terminou (cobrança pós-paga, PP-2). */
  mesAindaNaoTerminou?: boolean;
  /** FI-S5: a regra usada no cálculo. */
  regra?: RegraCobranca;
}

/** FI-S5 (DI-3): mensalidades já geradas de um mês, para o aviso ao cancelar uma data. */
export interface MensalidadesDaCompetencia {
  competencia: string;
  emAberto: number;
  pagas: { lancamentoId: number; associadoId: number; associadoNome?: string; valor: number }[];
}

export interface ResultadoGeracao {
  criadas: number;
  ignoradas: number;
  ignoradasPorMotivo: PorMotivo[];
}

/** 1 = segunda ... 7 = domingo (ISO). Horários em "HH:mm". {@code localId}: lugar de costume (FI-S1). */
export interface DiaDeFeira {
  diaSemana: number;
  abertura: string;
  fechamento: string;
  ativo: boolean;
  localId?: number;
}

/** FI-S3: um dia da semana em que o associado vai, com início, fim e o lugar de costume daquele dia. */
export interface DiaDaBanca {
  id: number;
  diaSemana: number;
  inicio: string;
  fim?: string;
  /** Falso quando a feira deixou de ter esse dia da semana. */
  diaAtivo: boolean;
  localId?: number;
  local?: string;
}

/** FI-S3: data em que o associado não vai ("não vai nesta data"). */
export interface AusenciaDoAssociado {
  id: number;
  data: string;
  diaSemana: number;
}

/** FI-S1: lugar onde a feira acontece num dia. O endereço é opcional; o link do mapa sai dele. */
export interface LugarDaFeira {
  id: number;
  nome: string;
  endereco?: string;
  ativo: boolean;
  /** FI-S5: valor de cada feira neste lugar na regra "por dia e por lugar". Ausente usa o valor geral. */
  valorPorFeira?: number;
}

export type TipoMudanca = 'CANCELADA' | 'OUTRO_LOCAL';

/** FI-S1: mudança numa data que teria feira. */
export interface MudancaDeData {
  id: number;
  data: string;
  diaSemana: number;
  tipo: TipoMudanca;
  localId?: number;
  localNome?: string;
  motivo?: string;
}

export interface NovaMudanca {
  data: string;
  tipo: TipoMudanca;
  localId?: number;
  motivo?: string;
}

export interface LocalPublico {
  nome: string;
  endereco?: string;
}

/** Por que a banca não aparece na vitrine (ausente quando aparece). */
export type MotivoOculta = 'SUSPENSO' | 'INADIMPLENTE' | 'SEM_PRODUTOS';

export interface MinhaBanca {
  id: number;
  nome: string;
  descricao?: string;
  whatsappComercial?: string;
  visivelNaVitrine: boolean;
  motivoOculta?: MotivoOculta;
  /** O feirante ainda não salvou a banca: a tela mostra a dica do nome. */
  primeiraAbertura: boolean;
  /** Foto da banca (F2-S3, US-44); nula sem foto. */
  fotoId?: string | null;
  /** Pix da banca (docs/pix-da-banca.md); ausente sem chave. */
  pix?: PixDaBanca;
  /** Última vez que a chave Pix foi cadastrada, trocada ou tirada; fica mesmo depois de tirar. */
  pixAlteradoEm?: string;
}

export type TipoDeChavePix = 'ALEATORIA' | 'EMAIL' | 'TELEFONE' | 'CPF' | 'CNPJ';

/** Chave no formato do padrão do Pix (CPF só números, celular com +55), nome do titular e cidade da conta. */
export interface PixDaBanca {
  chave: string;
  tipo: TipoDeChavePix;
  titular: string;
  cidade: string;
}

export interface MeuProduto {
  id: number;
  nome: string;
  categoriaId: number;
  categoria: string;
  descricaoCurta?: string;
  precoInfo?: string;
  /** Etapa 2 do Pix da banca: preço em número e unidade, os dois ou nenhum. */
  preco?: number;
  unidade?: Unidade;
  disponivel: boolean;
  /** Foto do produto (F2-S3, US-43); nula sem foto. */
  fotoId?: string | null;
}

export interface DadosDoProduto {
  nome: string;
  categoriaId: number;
  descricaoCurta?: string;
  precoInfo?: string;
  /** Sem preço, a unidade é ignorada. */
  preco?: number;
  unidade?: Unidade;
}

export interface CategoriaAdmin {
  id: number;
  nome: string;
  ordem: number;
  ativa: boolean;
  produtosAtivos: number;
}

export interface Categoria {
  id: number;
  nome: string;
}

/** Box do feirante logado, para ele marcar a posição no mapa. */
export interface BoxDoFeirante {
  id: number;
  numero: string;
  setor: string;
  local: string;
  latitude?: number;
  longitude?: number;
}

export interface BoxPublico {
  numero: string;
  setor: string;
  /** Posição do box no mapa; ausente quando o feirante não informou. */
  latitude?: number;
  longitude?: number;
  /** O lugar da feira do box (FI-S2). */
  local?: string;
}

export interface BancaResumo {
  id: number;
  nome: string;
  descricao?: string;
  boxes: BoxPublico[];
  fotoId?: string | null;
}

/** Cartaz da banca com QR Code (F2-S2, US-42): só o que a página pública da banca já mostra. */
export interface CartazDaBanca {
  bancaId: number;
  nome: string;
  /** Todos os boxes, de todos os lugares (como antes das folhas). */
  boxes: BoxPublico[];
  /** Uma folha por lugar, com os dias e os boxes da banca lá; sem lugar quando a banca não tem box nem dia. */
  folhas: FolhaDoCartaz[];
  /** Fora da vitrine, quem lê o QR vê "Banca não encontrada" (RN-STA-05). */
  visivelNaVitrine: boolean;
}

/** Uma folha do cartaz: um lugar, os dias da banca lá e os boxes dela lá (docs/plano-cartaz-varios-lugares.md). */
export interface FolhaDoCartaz {
  local?: string;
  dias: DiaDoCartaz[];
  boxes: BoxPublico[];
}

export interface DiaDoCartaz {
  /** ISO: 1 = segunda ... 7 = domingo. */
  diaSemana: number;
  /** Só quando o dia começa depois de hoje. */
  desde?: string;
  ate?: string;
}

export interface ProdutoDaBanca {
  id: number;
  nome: string;
  categoria: string;
  descricaoCurta?: string;
  precoInfo?: string;
  preco?: number;
  unidade?: Unidade;
  disponivel: boolean;
  fotoId?: string | null;
}

/** Um dia da banca na semana (FI-S4): o lugar de costume e os boxes dela lá. */
export interface OndeEncontrar {
  diaSemana: number;
  local?: LocalPublico;
  boxes: BoxPublico[];
  /** Só quando o dia começa a valer depois de hoje. */
  desde?: string;
  /** Quando o dia tem data para acabar. */
  ate?: string;
}

/** A próxima data da banca na feira (FI-S4), com o lugar daquela data. */
export interface ProximaDataDaBanca {
  data: string;
  diaSemana: number;
  abertura: string;
  fechamento: string;
  local?: LocalPublico;
}

export interface BancaPublica extends BancaResumo {
  whatsappComercial?: string;
  produtos: ProdutoDaBanca[];
  /** Há data da banca na feira e produto disponível: o botão "Reservar" é oferecido (US-31). */
  aceitaReserva: boolean;
  /** FI-S4: os dias da banca com o lugar; vazio quando ela não tem dia marcado. */
  onde?: OndeEncontrar[];
  /** FI-S4: ausente quando a banca não tem feira aberta pela frente. */
  proximaData?: ProximaDataDaBanca;
}

// ----- Reservas (S4) -----

export type EstadoReserva = 'PENDENTE' | 'CONFIRMADA' | 'RECUSADA' | 'EXPIRADA' | 'CONCLUIDA' | 'ENCERRADA';
export type AcaoDeReserva = 'confirmacao' | 'recusa' | 'conclusao';

export interface ItemDaReserva {
  nome: string;
  quantidade: string;
  /** Etapa 2 do Pix da banca: só no item com preço em número (preço da hora do pedido). */
  precoUnitario?: number;
  unidade?: Unidade;
  subtotal?: number;
}

/**
 * A conta dos itens (etapa 2 do Pix da banca). `somaDosItens`: dos itens com preço em número, ausente se nenhum
 * tem; `itensSemPreco`: quantos ficaram de fora. Com zero, a soma é o total estimado.
 */
export interface ContaDosItens {
  somaDosItens?: number;
  itensSemPreco?: number;
}

export interface PedidoDeReserva {
  clienteNome: string;
  clienteTelefone: string;
  /** "HH:mm". */
  retiradaHorario: string;
  observacao?: string;
  /** `quantidadeNumero`: na unidade do preço do produto, só em produto com preço em número. */
  itens: { produtoId: number; quantidade: string; quantidadeNumero?: number }[];
  /** Campo isca: sempre vazio para gente. */
  contato?: string;
}

/** O que o cliente recebe ao reservar: o código, sem nome nem telefone de volta. */
export interface ReservaCriada extends ContaDosItens {
  codigo: string;
  estado: EstadoReserva;
  diaFeira: string;
  retiradaHorario: string;
  itens: ItemDaReserva[];
  whatsappBanca?: string;
  /** FI-S4: onde retirar (o lugar da feira naquela data). */
  local?: LocalPublico;
  /** Os boxes da banca nesse lugar, com a posição no mapa quando existe; vazio se a feira foi para outro lugar. */
  boxes?: BoxPublico[];
}

/**
 * O que o cliente vê ao abrir o link da reserva (US-49, F2-S9). Nunca traz nome, telefone nem observação.
 * `disponivelAte`: instante em que o link para de funcionar (30 dias depois da reserva).
 */
export interface AcompanhamentoDaReserva extends ContaDosItens {
  codigo: string;
  estado: EstadoReserva;
  banca: { id: number; nome: string };
  diaFeira: string;
  retiradaHorario: string;
  itens: ItemDaReserva[];
  disponivelAte: string;
  /** FI-S4: onde retirar; ausente nas reservas antigas. */
  local?: LocalPublico;
  /** Boxes da banca nesse lugar, hoje; vazio quando a feira foi para outro lugar ou a banca não tem box lá. */
  boxes?: BoxPublico[];
  /** FI-S4 (DI-2): a feira daquela data foi cancelada depois da reserva. */
  feiraCancelada?: boolean;
  /** Pix da banca: só na reserva confirmada, ainda não paga, com a feira de pé e a chave cadastrada. */
  pix?: PixParaOCliente;
  /** O feirante marcou que recebeu o pagamento. */
  pagamentoRecebido?: boolean;
}

/** `valor` e `copiaECola` só quando o feirante pôs o valor da reserva. */
export interface PixParaOCliente {
  chave: string;
  tipo: TipoDeChavePix;
  titular: string;
  valor?: number;
  copiaECola?: string;
}

/** Nome e telefone ficam ausentes depois da anonimização (S5). */
export interface ReservaDoFeirante extends ContaDosItens {
  id: number;
  codigo: string;
  estado: EstadoReserva;
  diaFeira: string;
  retiradaHorario: string;
  clienteNome?: string;
  clienteTelefone?: string;
  observacao?: string;
  itens: ItemDaReserva[];
  criadoEm: string;
  fechamentoEm: string;
  /** Texto pronto para avisar o cliente pelo WhatsApp (só em reserva confirmada ou recusada). */
  mensagemSugerida?: string;
  /** FI-S4: onde retirar; ausente nas reservas antigas. */
  local?: LocalPublico;
  /** FI-S4 (DI-2): a feira daquela data foi cancelada, ou a banca não vai nela. O feirante avisa o cliente. */
  aviso?: 'FEIRA_CANCELADA' | 'NAO_VAI';
  /** Pix da banca: o valor que o feirante pôs para o cliente pagar (com desconto, se quis). */
  valorPix?: number;
  /** Quando o feirante marcou que recebeu o pagamento. */
  pagoEm?: string;
}

/** Quantas reservas em aberto uma data tem (FI-S4, DI-2), para a Diretoria ver antes de cancelar. */
export interface ReservasDaData {
  data: string;
  pendentes: number;
  confirmadas: number;
}

export interface ProdutoPublico {
  id: number;
  nome: string;
  categoria: string;
  precoInfo?: string;
  preco?: number;
  unidade?: Unidade;
  disponivel: boolean;
  banca: { id: number; nome: string };
  fotoId?: string | null;
}

export interface FeiraPublica {
  dias: { diaSemana: number; abertura: string; fechamento: string; local?: LocalPublico }[];
  proximaFeira?: { data: string; diaSemana: number; abertura: string; fechamento: string; local?: LocalPublico };
  /** FI-S1: mudanças dos próximos dias (data cancelada ou em outro lugar). */
  mudancas?: { data: string; diaSemana: number; tipo: TipoMudanca; local?: LocalPublico }[];
  /** FI-S4: as datas com feira dos próximos 7 dias, para escolher na vitrine. */
  datas?: DataDaFeira[];
}

export interface DataDaFeira {
  data: string;
  diaSemana: number;
  abertura: string;
  fechamento: string;
  local?: LocalPublico;
}

/** Leitura pública com o momento em que o servidor a gerou (cabeçalho Date), que vem junto do cache offline. */
export interface Leitura<T> {
  dados: T;
  geradoEm: Date | null;
}

export interface FiltroVitrine {
  q?: string;
  categoriaId?: number;
  /** FI-S4: só as bancas que estão na feira nessa data ("AAAA-MM-DD"). */
  data?: string;
  page?: number;
  size?: number;
}

function leitura<T>(r: HttpResponse<T>): Leitura<T> {
  const data = r.headers.get('Date');
  const momento = data ? new Date(data) : null;
  return { dados: r.body as T, geradoEm: momento && !isNaN(momento.getTime()) ? momento : null };
}

function parametros(f: FiltroVitrine): HttpParams {
  let p = new HttpParams().set('page', f.page ?? 0).set('size', f.size ?? 20);
  if (f.q?.trim()) {
    p = p.set('q', f.q.trim());
  }
  if (f.categoriaId) {
    p = p.set('categoriaId', f.categoriaId);
  }
  if (f.data) {
    p = p.set('data', f.data);
  }
  return p;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  loginFeirante(telefone: string, pin: string): Observable<LoginFeiranteResposta> {
    return this.http.post<LoginFeiranteResposta>(`${BASE}/auth/feirante/login`, { telefone, pin });
  }

  loginDiretoria(email: string, senha: string): Observable<LoginDiretoriaResposta> {
    return this.http.post<LoginDiretoriaResposta>(`${BASE}/auth/diretoria/login`, { email, senha });
  }

  trocarPin(pinAtual: string, pinNovo: string): Observable<void> {
    return this.http.put<void>(`${BASE}/auth/pin`, { pinAtual, pinNovo });
  }

  trocarSenha(senhaAtual: string, senhaNova: string): Observable<void> {
    return this.http.put<void>(`${BASE}/auth/senha`, { senhaAtual, senhaNova });
  }

  contas(): Observable<ContaDaDiretoria[]> {
    return this.http.get<ContaDaDiretoria[]>(`${BASE}/admin/contas`);
  }

  criarConta(pedido: PedidoDeConta): Observable<{ id: number; senhaGerada?: string }> {
    return this.http.post<{ id: number; senhaGerada?: string }>(`${BASE}/admin/contas`, pedido);
  }

  definirContaAtiva(id: number, ativa: boolean): Observable<void> {
    return this.http.put<void>(`${BASE}/admin/contas/${id}/ativa`, { ativa });
  }

  redefinirSenhaConta(id: number, senhaInicial?: string): Observable<{ senhaGerada?: string }> {
    return this.http.post<{ senhaGerada?: string }>(
      `${BASE}/admin/contas/${id}/senha`,
      senhaInicial ? { senhaInicial } : {},
    );
  }

  carteirinha(): Observable<Carteirinha> {
    return this.http.get<Carteirinha>(`${BASE}/feirante/carteirinha`);
  }

  associados(page: number, size: number, emAtraso = false, pagamentoInformado = false): Observable<Pagina<AssociadoResumo>> {
    const params: Record<string, number | boolean> = { page, size };
    if (emAtraso) {
      params['emAtraso'] = true;
    }
    if (pagamentoInformado) {
      params['pagamentoInformado'] = true;
    }
    return this.http.get<Pagina<AssociadoResumo>>(`${BASE}/admin/associados`, { params });
  }

  cadastrarAssociado(nome: string, telefone: string, pinInicial?: string): Observable<AssociadoCriado> {
    const corpo: Record<string, string> = { nome, telefone };
    if (pinInicial) {
      corpo['pinInicial'] = pinInicial;
    }
    return this.http.post<AssociadoCriado>(`${BASE}/admin/associados`, corpo);
  }

  /** 200 com `pinGerado` quando o sistema gera, 204 (corpo vazio) quando a Diretoria informa. */
  redefinirPin(id: number, pinNovo?: string): Observable<{ pinGerado?: string } | null> {
    return this.http.put<{ pinGerado?: string } | null>(
      `${BASE}/admin/associados/${id}/pin`,
      pinNovo ? { pinNovo } : {},
    );
  }

  associado(id: number): Observable<AssociadoDetalhe> {
    return this.http.get<AssociadoDetalhe>(`${BASE}/admin/associados/${id}`);
  }

  editarAssociado(id: number, nome: string, telefone: string): Observable<AssociadoDetalhe> {
    return this.http.put<AssociadoDetalhe>(`${BASE}/admin/associados/${id}`, { nome, telefone });
  }

  mudarStatus(id: number, status: 'ativo' | 'suspenso', motivo?: string): Observable<AssociadoDetalhe> {
    return this.http.patch<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/status`, motivo ? { status, motivo } : { status });
  }

  /** SEG-04: o feirante perde o acesso ao app e fica suspenso. */
  desligarAcesso(id: number, motivo?: string): Observable<AssociadoDetalhe> {
    return this.http.post<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/acesso/desligar`, motivo ? { motivo } : {});
  }

  /** SEG-04: o feirante volta a entrar com o mesmo PIN; o status não muda. */
  religarAcesso(id: number): Observable<AssociadoDetalhe> {
    return this.http.post<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/acesso/religar`, {});
  }

  historicoDeStatus(id: number): Observable<MudancaDeStatus[]> {
    return this.http.get<MudancaDeStatus[]>(`${BASE}/admin/associados/${id}/historico-status`);
  }

  setores(): Observable<Setor[]> {
    return this.http.get<Setor[]>(`${BASE}/admin/setores`);
  }

  /** Sem `localId`, o setor vai para o primeiro lugar ativo (FI-S2). */
  criarSetor(nome: string, localId?: number): Observable<Setor> {
    return this.http.post<Setor>(`${BASE}/admin/setores`, localId ? { nome, localId } : { nome });
  }

  editarSetor(id: number, nome: string, ordem: number): Observable<Setor> {
    return this.http.put<Setor>(`${BASE}/admin/setores/${id}`, { nome, ordem });
  }

  removerSetor(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/setores/${id}`);
  }

  boxes(livres = false): Observable<Box[]> {
    return this.http.get<Box[]>(`${BASE}/admin/boxes`, livres ? { params: { livres: true } } : {});
  }

  criarBox(numero: string, setorId: number): Observable<Box> {
    return this.http.post<Box>(`${BASE}/admin/boxes`, { numero, setorId });
  }

  editarBox(id: number, numero: string, setorId: number): Observable<Box> {
    return this.http.put<Box>(`${BASE}/admin/boxes/${id}`, { numero, setorId });
  }

  vincularBox(boxId: number, associadoId: number): Observable<Box> {
    return this.http.post<Box>(`${BASE}/admin/boxes/${boxId}/vinculo`, { associadoId });
  }

  desvincularBox(boxId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/boxes/${boxId}/vinculo`);
  }

  /** Diretoria: marca (ou, com as duas nulas, apaga) a posição do box no mapa. */
  posicaoDoBoxAdmin(boxId: number, latitude: number | null, longitude: number | null): Observable<Box> {
    return this.http.put<Box>(`${BASE}/admin/boxes/${boxId}/posicao`, { latitude, longitude });
  }

  /** Feirante: os boxes dele, com a posição de cada um. */
  boxesDoFeirante(): Observable<BoxDoFeirante[]> {
    return this.http.get<BoxDoFeirante[]>(`${BASE}/feirante/boxes`);
  }

  posicionarBox(boxId: number, latitude: number, longitude: number): Observable<BoxDoFeirante> {
    return this.http.put<BoxDoFeirante>(`${BASE}/feirante/boxes/${boxId}/posicao`, { latitude, longitude });
  }

  apagarPosicaoDoBox(boxId: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/feirante/boxes/${boxId}/posicao`);
  }

  /** `valorIndividual` nulo devolve o box ao valor padrão. */
  valorDoBox(boxId: number, valorIndividual: number | null): Observable<Box> {
    return this.http.put<Box>(`${BASE}/admin/boxes/${boxId}/valor`, { valorIndividual });
  }

  // ----- Cobrança da Diretoria (S6) -----

  configuracaoCobranca(): Observable<ConfiguracaoCobranca> {
    return this.http.get<ConfiguracaoCobranca>(`${BASE}/admin/configuracao`);
  }

  salvarConfiguracaoCobranca(c: ConfiguracaoCobranca): Observable<ConfiguracaoCobranca> {
    return this.http.put<ConfiguracaoCobranca>(`${BASE}/admin/configuracao`, c);
  }

  /** SEG-02: aviso de mudança recente no destino do Pix ou no WhatsApp, para todas as contas da Diretoria. */
  mudancasRecentesDoPagamento(): Observable<MudancaSensivel[]> {
    return this.http.get<MudancaSensivel[]>(`${BASE}/admin/configuracao/mudancas-recentes`);
  }

  previaMensalidades(competencia: string): Observable<PreviaMensalidades> {
    return this.http.get<PreviaMensalidades>(`${BASE}/admin/mensalidades/previa`, { params: { competencia } });
  }

  gerarMensalidades(competencia: string): Observable<ResultadoGeracao> {
    return this.http.post<ResultadoGeracao>(`${BASE}/admin/mensalidades/geracao`, { competencia });
  }

  lancamentos(
    filtro: { estado?: FiltroLancamento; competencia?: string; associadoId?: number; pagamentoInformado?: boolean },
    page: number,
    size: number,
  ): Observable<Pagina<Lancamento>> {
    const params: Record<string, string | number> = { page, size };
    if (filtro.estado) {
      params['estado'] = filtro.estado;
    }
    if (filtro.competencia) {
      params['competencia'] = filtro.competencia;
    }
    if (filtro.associadoId) {
      params['associadoId'] = filtro.associadoId;
    }
    if (filtro.pagamentoInformado) {
      params['pagamentoInformado'] = 'true';
    }
    return this.http.get<Pagina<Lancamento>>(`${BASE}/admin/lancamentos`, { params });
  }

  criarTaxa(corpo: {
    associadoId: number;
    descricao: string;
    valor: number;
    vencimento: string;
  }): Observable<Lancamento> {
    return this.http.post<Lancamento>(`${BASE}/admin/lancamentos`, corpo);
  }

  darBaixa(
    id: number,
    corpo: { dataPagamento: string; forma: FormaPagamento; observacao?: string },
  ): Observable<Lancamento> {
    return this.http.post<Lancamento>(`${BASE}/admin/lancamentos/${id}/baixa`, corpo);
  }

  estornarBaixa(id: number, motivo?: string): Observable<Lancamento> {
    return this.http.post<Lancamento>(`${BASE}/admin/lancamentos/${id}/estorno`, motivo ? { motivo } : {});
  }

  cancelarLancamento(id: number, motivo?: string): Observable<Lancamento> {
    return this.http.post<Lancamento>(`${BASE}/admin/lancamentos/${id}/cancelamento`, motivo ? { motivo } : {});
  }

  // ----- Resumo do mês e planilha (F2-S7) -----

  resumoDoMes(competencia: string): Observable<ResumoDoMes> {
    return this.http.get<ResumoDoMes>(`${BASE}/admin/resumo-do-mes`, { params: { competencia } });
  }

  planilhaDoMes(competencia: string): Observable<Blob> {
    return this.http.get(`${BASE}/admin/resumo-do-mes/planilha`, { params: { competencia }, responseType: 'blob' });
  }

  // ----- Cobrança do feirante (S7) -----

  situacaoCobranca(): Observable<SituacaoCobranca> {
    return this.http.get<SituacaoCobranca>(`${BASE}/feirante/situacao`);
  }

  lancamentosDoFeirante(): Observable<LancamentoDoFeirante[]> {
    return this.http.get<LancamentoDoFeirante[]>(`${BASE}/feirante/lancamentos`);
  }

  dadosDePagamento(): Observable<DadosDePagamento> {
    return this.http.get<DadosDePagamento>(`${BASE}/feirante/pagamento`);
  }

  informarPagamento(lancamentoId: number): Observable<PagamentoInformado> {
    return this.http.post<PagamentoInformado>(`${BASE}/feirante/lancamentos/${lancamentoId}/pagamento-informado`, {});
  }

  // ----- Comunicados (S8) -----

  comunicadosDoFeirante(): Observable<ComunicadoDoFeirante[]> {
    return this.http.get<ComunicadoDoFeirante[]>(`${BASE}/feirante/comunicados`);
  }

  /** 204. Repetir não muda nada: o servidor guarda a data da primeira leitura. */
  marcarComunicadoLido(id: number): Observable<void> {
    return this.http.post<void>(`${BASE}/feirante/comunicados/${id}/leitura`, {});
  }

  comunicadosAdmin(situacao: SituacaoComunicado | null, page: number, size: number): Observable<Pagina<ComunicadoAdmin>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (situacao) {
      params = params.set('situacao', situacao);
    }
    return this.http.get<Pagina<ComunicadoAdmin>>(`${BASE}/admin/comunicados`, { params });
  }

  /** F2-S10: só comunicado interno (público dá 409 COMUNICADO_PUBLICO); só com rede, como a tela da Diretoria. */
  painelDeLeitura(id: number): Observable<PainelDeLeitura> {
    return this.http.get<PainelDeLeitura>(`${BASE}/admin/comunicados/${id}/leitura`);
  }

  publicarComunicado(pedido: PedidoDeComunicado): Observable<ComunicadoAdmin> {
    return this.http.post<ComunicadoAdmin>(`${BASE}/admin/comunicados`, pedido);
  }

  editarComunicado(id: number, pedido: PedidoDeComunicado): Observable<ComunicadoAdmin> {
    return this.http.put<ComunicadoAdmin>(`${BASE}/admin/comunicados/${id}`, pedido);
  }

  retirarComunicado(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/comunicados/${id}`);
  }

  // ----- Documento do comunicado (F2-S6): só com conexão, fora da fila de escrita (DF-7); sempre como download -----

  enviarDocumentoDoComunicado(id: number, pdf: Blob): Observable<ComunicadoAdmin> {
    return this.http.put<ComunicadoAdmin>(`${BASE}/admin/comunicados/${id}/documento`, pdf, { headers: CABECALHO_PDF });
  }

  removerDocumentoDoComunicado(id: number): Observable<ComunicadoAdmin> {
    return this.http.delete<ComunicadoAdmin>(`${BASE}/admin/comunicados/${id}/documento`);
  }

  documentoDaDiretoria(id: number): Observable<Blob> {
    return this.http.get(`${BASE}/admin/comunicados/${id}/documento`, { responseType: 'blob' });
  }

  documentoDoFeirante(id: number): Observable<Blob> {
    return this.http.get(`${BASE}/feirante/comunicados/${id}/documento`, { responseType: 'blob' });
  }

  documentoPublico(id: number): Observable<Blob> {
    return this.http.get(`${BASE}/public/comunicados/${id}/documento`, { responseType: 'blob' });
  }

  diasDeFeira(): Observable<DiaDeFeira[]> {
    return this.http.get<DiaDeFeira[]>(`${BASE}/admin/feira/dias`);
  }

  salvarDiasDeFeira(dias: DiaDeFeira[]): Observable<DiaDeFeira[]> {
    return this.http.put<DiaDeFeira[]>(`${BASE}/admin/feira/dias`, dias);
  }

  // ----- Dias da banca e "não vai nesta data" (FI-S3) -----

  diasDaBanca(associadoId: number): Observable<DiaDaBanca[]> {
    return this.http.get<DiaDaBanca[]>(`${BASE}/admin/associados/${associadoId}/participacoes`);
  }

  marcarDiaDaBanca(associadoId: number, diaSemana: number, inicio: string): Observable<DiaDaBanca> {
    return this.http.post<DiaDaBanca>(`${BASE}/admin/associados/${associadoId}/participacoes`, { diaSemana, inicio });
  }

  encerrarDiaDaBanca(associadoId: number, id: number, fim: string): Observable<DiaDaBanca> {
    return this.http.put<DiaDaBanca>(`${BASE}/admin/associados/${associadoId}/participacoes/${id}/fim`, { fim });
  }

  /** Desfaz o encerramento de um dia da banca (o servidor só aceita se o último dia ainda não passou). */
  desfazerEncerramentoDaBanca(associadoId: number, id: number): Observable<DiaDaBanca> {
    return this.http.delete<DiaDaBanca>(`${BASE}/admin/associados/${associadoId}/participacoes/${id}/fim`);
  }

  ausencias(associadoId: number): Observable<AusenciaDoAssociado[]> {
    return this.http.get<AusenciaDoAssociado[]>(`${BASE}/admin/associados/${associadoId}/ausencias`);
  }

  marcarAusencia(associadoId: number, data: string): Observable<AusenciaDoAssociado> {
    return this.http.post<AusenciaDoAssociado>(`${BASE}/admin/associados/${associadoId}/ausencias`, { data });
  }

  apagarAusencia(associadoId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/associados/${associadoId}/ausencias/${id}`);
  }

  // ----- Lugares da feira itinerante (FI-S1) -----

  lugares(): Observable<LugarDaFeira[]> {
    return this.http.get<LugarDaFeira[]>(`${BASE}/admin/lugares`);
  }

  criarLugar(nome: string, endereco: string): Observable<LugarDaFeira> {
    return this.http.post<LugarDaFeira>(`${BASE}/admin/lugares`, { nome, endereco });
  }

  editarLugar(id: number, nome: string, endereco: string, ativo: boolean): Observable<LugarDaFeira> {
    return this.http.put<LugarDaFeira>(`${BASE}/admin/lugares/${id}`, { nome, endereco, ativo });
  }

  /** FI-S5: valor próprio do lugar; nulo volta a usar o valor por feira geral. */
  definirValorPorFeiraDoLugar(id: number, valorPorFeira: number | null): Observable<LugarDaFeira> {
    return this.http.put<LugarDaFeira>(`${BASE}/admin/lugares/${id}/valor-por-feira`, { valorPorFeira });
  }

  mudancasDeData(): Observable<MudancaDeData[]> {
    return this.http.get<MudancaDeData[]>(`${BASE}/admin/feira/excecoes`);
  }

  criarMudancaDeData(mudanca: NovaMudanca): Observable<MudancaDeData> {
    return this.http.post<MudancaDeData>(`${BASE}/admin/feira/excecoes`, mudanca);
  }

  removerMudancaDeData(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/feira/excecoes/${id}`);
  }

  // ----- Feirante: banca e produtos (S3) -----

  minhaBanca(): Observable<MinhaBanca> {
    return this.http.get<MinhaBanca>(`${BASE}/feirante/banca`);
  }

  salvarBanca(nome: string, descricao: string, whatsappComercial: string): Observable<MinhaBanca> {
    return this.http.put<MinhaBanca>(`${BASE}/feirante/banca`, { nome, descricao, whatsappComercial });
  }

  /** Pix da banca: cadastrar ou trocar a chave. Pede o PIN; só com conexão (fora da fila de envio). */
  definirPixDaBanca(chave: string, titular: string, cidade: string, pin: string): Observable<MinhaBanca> {
    return this.http.put<MinhaBanca>(`${BASE}/feirante/banca/pix`, { chave, titular, cidade, pin });
  }

  removerPixDaBanca(pin: string): Observable<MinhaBanca> {
    return this.http.post<MinhaBanca>(`${BASE}/feirante/banca/pix/remocao`, { pin });
  }

  cartazDaMinhaBanca(): Observable<CartazDaBanca> {
    return this.http.get<CartazDaBanca>(`${BASE}/feirante/banca/cartaz`);
  }

  /** Cartazes das bancas que já existem; com o associado, só a banca dele (F2-S2). */
  cartazes(associadoId?: number): Observable<CartazDaBanca[]> {
    return this.http.get<CartazDaBanca[]>(
      `${BASE}/admin/cartazes`,
      associadoId === undefined ? {} : { params: { associadoId } },
    );
  }

  meusProdutos(): Observable<MeuProduto[]> {
    return this.http.get<MeuProduto[]>(`${BASE}/feirante/produtos`);
  }

  cadastrarProduto(dados: DadosDoProduto): Observable<MeuProduto> {
    return this.http.post<MeuProduto>(`${BASE}/feirante/produtos`, dados);
  }

  editarProduto(id: number, dados: DadosDoProduto): Observable<MeuProduto> {
    return this.http.put<MeuProduto>(`${BASE}/feirante/produtos/${id}`, dados);
  }

  /** Valor absoluto: repetir dá o mesmo resultado. Quem chama é a fila de envio. */
  alterarDisponibilidade(id: number, disponivel: boolean): Observable<MeuProduto> {
    return this.http.put<MeuProduto>(`${BASE}/feirante/produtos/${id}/disponibilidade`, { disponivel });
  }

  removerProduto(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/feirante/produtos/${id}`);
  }

  // ----- Fotos (F2-S3): só com conexão, fora da fila de escrita (DF-7) -----

  enviarFotoDoProduto(id: number, foto: Blob): Observable<MeuProduto> {
    return this.http.put<MeuProduto>(`${BASE}/feirante/produtos/${id}/foto`, foto, { headers: CABECALHO_JPEG });
  }

  removerFotoDoProduto(id: number): Observable<MeuProduto> {
    return this.http.delete<MeuProduto>(`${BASE}/feirante/produtos/${id}/foto`);
  }

  /** A foto do próprio produto, mesmo com a banca fora da vitrine (prévia do feirante). */
  fotoDoProduto(id: number): Observable<Blob> {
    return this.http.get(`${BASE}/feirante/produtos/${id}/foto`, { responseType: 'blob' });
  }

  enviarFotoDaBanca(foto: Blob): Observable<MinhaBanca> {
    return this.http.put<MinhaBanca>(`${BASE}/feirante/banca/foto`, foto, { headers: CABECALHO_JPEG });
  }

  removerFotoDaBanca(): Observable<MinhaBanca> {
    return this.http.delete<MinhaBanca>(`${BASE}/feirante/banca/foto`);
  }

  fotoDaBanca(): Observable<Blob> {
    return this.http.get(`${BASE}/feirante/banca/foto`, { responseType: 'blob' });
  }

  // ----- Comprovante do pagamento (F2-S4): só com conexão, fora da fila de escrita (DF-7) -----

  enviarComprovante(lancamentoId: number, print: Blob): Observable<SituacaoDoComprovante> {
    return this.http.put<SituacaoDoComprovante>(`${BASE}/feirante/lancamentos/${lancamentoId}/comprovante`, print, {
      headers: CABECALHO_JPEG,
    });
  }

  removerComprovante(lancamentoId: number): Observable<SituacaoDoComprovante> {
    return this.http.delete<SituacaoDoComprovante>(`${BASE}/feirante/lancamentos/${lancamentoId}/comprovante`);
  }

  comprovanteDoFeirante(lancamentoId: number): Observable<Blob> {
    return this.http.get(`${BASE}/feirante/lancamentos/${lancamentoId}/comprovante`, { responseType: 'blob' });
  }

  comprovanteDaDiretoria(lancamentoId: number): Observable<Blob> {
    return this.http.get(`${BASE}/admin/lancamentos/${lancamentoId}/comprovante`, { responseType: 'blob' });
  }

  // ----- Foto da carteirinha (F2-S5): só a Diretoria põe; só com conexão, fora da fila de escrita (DF-7) -----

  enviarFotoDoAssociado(id: number, foto: Blob): Observable<AssociadoDetalhe> {
    return this.http.put<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/foto`, foto, { headers: CABECALHO_JPEG });
  }

  removerFotoDoAssociado(id: number): Observable<AssociadoDetalhe> {
    return this.http.delete<AssociadoDetalhe>(`${BASE}/admin/associados/${id}/foto`);
  }

  fotoDoAssociado(id: number): Observable<Blob> {
    return this.http.get(`${BASE}/admin/associados/${id}/foto`, { responseType: 'blob' });
  }

  /** A foto da própria carteirinha; o associado vem do token. */
  fotoDaCarteirinha(): Observable<Blob> {
    return this.http.get(`${BASE}/feirante/carteirinha/foto`, { responseType: 'blob' });
  }

  // ----- Aviso de reserva nova no celular (Web Push) -----

  /** 404 quando o servidor está sem as chaves: o cartão de avisos não aparece. */
  chaveDoAvisoNoCelular(): Observable<{ chavePublica: string }> {
    return this.http.get<{ chavePublica: string }>(`${BASE}/feirante/push/chave`);
  }

  inscreverAvisoNoCelular(endpoint: string, p256dh: string, auth: string): Observable<void> {
    return this.http.put<void>(`${BASE}/feirante/push/inscricao`, { endpoint, chaves: { p256dh, auth } });
  }

  removerAvisoNoCelular(endpoint: string): Observable<void> {
    return this.http.post<void>(`${BASE}/feirante/push/inscricao/remocao`, { endpoint });
  }

  testarAvisoNoCelular(): Observable<{ aparelhos: number }> {
    return this.http.post<{ aparelhos: number }>(`${BASE}/feirante/push/teste`, {});
  }

  // ----- Reservas do feirante (S4) -----

  reservasDoFeirante(): Observable<ReservaDoFeirante[]> {
    return this.http.get<ReservaDoFeirante[]>(`${BASE}/feirante/reservas`);
  }

  reservaDoFeirante(id: number): Observable<ReservaDoFeirante> {
    return this.http.get<ReservaDoFeirante>(`${BASE}/feirante/reservas/${id}`);
  }

  /** Repetir a ação já aplicada devolve a reserva sem mudar nada. Quem chama é a fila de envio. */
  responderReserva(id: number, acao: AcaoDeReserva): Observable<ReservaDoFeirante> {
    return this.http.post<ReservaDoFeirante>(`${BASE}/feirante/reservas/${id}/${acao}`, {});
  }

  /** Pix da banca: o valor que o cliente vai pagar; `null` tira. Só com conexão. */
  definirValorDaReserva(id: number, valor: number | null): Observable<ReservaDoFeirante> {
    return this.http.put<ReservaDoFeirante>(`${BASE}/feirante/reservas/${id}/valor`, { valor });
  }

  /** O feirante conferiu o extrato: marca (ou desfaz) que recebeu. Só com conexão. */
  marcarReservaPaga(id: number, paga: boolean): Observable<ReservaDoFeirante> {
    const url = `${BASE}/feirante/reservas/${id}/pagamento`;
    return paga ? this.http.post<ReservaDoFeirante>(url, {}) : this.http.delete<ReservaDoFeirante>(url);
  }

  // ----- Diretoria: categorias (S3) -----

  categoriasAdmin(): Observable<CategoriaAdmin[]> {
    return this.http.get<CategoriaAdmin[]>(`${BASE}/admin/categorias`);
  }

  criarCategoria(nome: string): Observable<CategoriaAdmin> {
    return this.http.post<CategoriaAdmin>(`${BASE}/admin/categorias`, { nome });
  }

  renomearCategoria(id: number, nome: string): Observable<CategoriaAdmin> {
    return this.http.put<CategoriaAdmin>(`${BASE}/admin/categorias/${id}`, { nome });
  }

  removerCategoria(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE}/admin/categorias/${id}`);
  }

  // ----- Vitrine pública (S3) -----

  feira(): Observable<Leitura<FeiraPublica>> {
    return this.http.get<FeiraPublica>(`${BASE}/public/feira`, { observe: 'response' }).pipe(map(leitura));
  }

  comunicadosPublicos(): Observable<Leitura<ComunicadoPublico[]>> {
    return this.http
      .get<ComunicadoPublico[]>(`${BASE}/public/comunicados`, { observe: 'response' })
      .pipe(map(leitura));
  }

  categorias(): Observable<Leitura<Categoria[]>> {
    return this.http.get<Categoria[]>(`${BASE}/public/categorias`, { observe: 'response' }).pipe(map(leitura));
  }

  /**
   * `revalidar`: depois de um aviso ao vivo a lista não pode vir do cache do navegador (as leituras públicas ficam 60 s
   * em cache): o navegador pergunta ao servidor pelo ETag e, se nada mudou, recebe 304.
   */
  bancas(filtro: FiltroVitrine, revalidar = false): Observable<Leitura<Pagina<BancaResumo>>> {
    return this.http
      .get<Pagina<BancaResumo>>(`${BASE}/public/bancas`, {
        observe: 'response',
        params: parametros(filtro),
        ...(revalidar ? { cache: 'no-cache' } : {}),
      })
      .pipe(map(leitura));
  }

  produtos(filtro: FiltroVitrine, revalidar = false): Observable<Leitura<Pagina<ProdutoPublico>>> {
    return this.http
      .get<Pagina<ProdutoPublico>>(`${BASE}/public/produtos`, {
        observe: 'response',
        params: parametros(filtro),
        ...(revalidar ? { cache: 'no-cache' } : {}),
      })
      .pipe(map(leitura));
  }

  /**
   * Reserva sem cadastro. A mesma `chave` em todas as tentativas faz o servidor devolver a mesma reserva
   * em vez de criar outra (Arquitetura 5.4).
   */
  reservar(bancaId: number, chave: string, pedido: PedidoDeReserva): Observable<ReservaCriada> {
    return this.http.post<ReservaCriada>(`${BASE}/public/bancas/${bancaId}/reservas`, pedido, {
      headers: { 'Idempotency-Key': chave },
    });
  }

  /** Acompanhamento da reserva pelo código (F2-S9). Sem cache no caminho: a resposta muda quando o feirante responde. */
  acompanharReserva(codigo: string): Observable<AcompanhamentoDaReserva> {
    return this.http.get<AcompanhamentoDaReserva>(`${BASE}/public/reservas/${encodeURIComponent(codigo)}`);
  }

  /** Quantas reservas em aberto a data tem (FI-S4), para a Diretoria ver antes de cancelar a feira. */
  /** FI-S5 (DI-3): mensalidades já geradas do mês, em aberto e pagas, para o aviso ao cancelar uma data. */
  mensalidadesDaCompetencia(competencia: string): Observable<MensalidadesDaCompetencia> {
    return this.http.get<MensalidadesDaCompetencia>(`${BASE}/admin/mensalidades/da-competencia`, {
      params: { competencia },
    });
  }

  reservasDaData(data: string): Observable<ReservasDaData> {
    return this.http.get<ReservasDaData>(`${BASE}/admin/reservas/contagem`, { params: { data } });
  }

  banca(id: number, revalidar = false): Observable<Leitura<BancaPublica>> {
    return this.http
      .get<BancaPublica>(`${BASE}/public/bancas/${id}`, {
        observe: 'response',
        ...(revalidar ? { cache: 'no-cache' } : {}),
      })
      .pipe(map(leitura));
  }
}
