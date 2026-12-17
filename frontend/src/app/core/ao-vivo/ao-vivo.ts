import { Injectable, inject } from '@angular/core';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';

/** Espera crescente entre tentativas de reconectar, com folga para o servidor e o 4G se recomporem. */
export const ESPERA_INICIAL_MS = 1_000;
export const ESPERA_MAXIMA_MS = 30_000;
/** Pausa antes de reabrir um canal que o servidor fechou de propósito (a cada poucos minutos). */
const PAUSA_APOS_FECHAR_MS = 500;
/** Vitrine sem canal: consulta lenta, porque muita gente a mantém aberta. */
export const CONSULTA_DA_VITRINE_MS = 30_000;
/** Depois de um aviso, cada cliente espera de 0 a 1,5 s antes de buscar: centenas de telas não chegam juntas. */
export const ATRASO_DA_VITRINE_MS = 1_500;

export interface OpcoesDoCanal {
  /** Endereço do canal ao vivo (SSE). */
  url: string;
  /** Canal do feirante manda o token; os canais públicos não mandam nada. */
  comToken: boolean;
  /**
   * Busca de novo o que a tela mostra, pelo endereço de sempre. O canal só avisa; nenhum dado trafega por ele.
   * Roda a cada aviso que interessa, a cada (re)conexão (recupera o que passou durante uma queda) e, enquanto o canal
   * está fora do ar, a cada {@link consultaMs}.
   */
  aoBuscar: () => void;
  /** Quando existe, só os avisos aceitos por ela disparam a busca (ex.: a banca aberta, não as outras). */
  deveBuscar?: (evento: string, dados: unknown) => boolean;
  /** Consulta de segurança enquanto o canal não conecta (operadora ou proxy que corta stream, servidor cheio). */
  consultaMs: number;
  /** Atraso aleatório antes de buscar, para muita gente não bater no servidor no mesmo instante. */
  jitterMs?: number;
}

export interface CanalAberto {
  fechar(): void;
}

export interface EventoRecebido {
  evento: string;
  dados: string;
}

/**
 * Lê blocos de texto SSE ("event:" e "data:" separados por linha em branco). O que ficou incompleto no fim volta em
 * `resto`, para juntar com o próximo pedaço que chegar. Linhas que começam com ":" são comentário (o batimento).
 */
export function lerBlocos(texto: string): { eventos: EventoRecebido[]; resto: string } {
  const partes = texto.replace(/\r\n?/g, '\n').split('\n\n');
  const resto = partes.pop() ?? '';
  const eventos: EventoRecebido[] = [];
  for (const bloco of partes) {
    let evento = 'message';
    const dados: string[] = [];
    let temCampo = false;
    for (const linha of bloco.split('\n')) {
      if (!linha || linha.startsWith(':')) {
        continue;
      }
      const dois = linha.indexOf(':');
      const campo = dois < 0 ? linha : linha.slice(0, dois);
      const valor = dois < 0 ? '' : linha.slice(dois + 1).replace(/^ /, '');
      if (campo === 'event') {
        evento = valor;
        temCampo = true;
      } else if (campo === 'data') {
        dados.push(valor);
        temCampo = true;
      }
    }
    if (temCampo) {
      eventos.push({ evento, dados: dados.join('\n') });
    }
  }
  return { eventos, resto };
}

/**
 * Canais ao vivo (SSE): o servidor avisa na hora que algo mudou e a tela busca de novo pelo endereço de sempre.
 * Usa `fetch` com leitura do stream, e não `EventSource`, porque o `EventSource` não manda o cabeçalho
 * `Authorization` e o token na URL iria parar em log. O canal fecha com a aba oculta, reabre ao voltar, reconecta
 * sozinho com espera crescente e, se não conseguir conectar, cai para a consulta de tempos em tempos.
 */
@Injectable({ providedIn: 'root' })
export class AoVivo {
  private readonly sessoes = inject(SessaoService);
  private readonly conexao = inject(ConexaoService);

  /**
   * Vitrine ao vivo: avisa quando algo que o cliente vê mudou (produto, preço, foto, dados da banca, banca oculta, dias
   * e lugar da feira, box). O aviso só leva o id da banca, ou nada quando a mudança vale para todas: aí toda tela
   * busca de novo e {@code deveBuscar} nem é consultado. Sem canal, a tela consulta a cada 30 s, com atraso aleatório
   * para muita gente não bater junto.
   */
  abrirVitrine(
    aoBuscar: () => void,
    deveBuscar?: (bancaId: number) => boolean,
  ): CanalAberto {
    return this.abrir({
      url: '/api/v1/public/vitrine/eventos',
      comToken: false,
      aoBuscar,
      deveBuscar: deveBuscar
        ? (_evento, dados) => {
            const bancaId = (dados as { bancaId?: number } | null)?.bancaId;
            return typeof bancaId !== 'number' || deveBuscar(bancaId);
          }
        : undefined,
      consultaMs: CONSULTA_DA_VITRINE_MS,
      jitterMs: ATRASO_DA_VITRINE_MS,
    });
  }

  abrir(opcoes: OpcoesDoCanal): CanalAberto {
    const doc = typeof document === 'undefined' ? null : document;
    const janela = typeof window === 'undefined' ? null : window;
    let ativo = true;
    let controlador: AbortController | null = null;
    let tentativas = 0;
    let religar: ReturnType<typeof setTimeout> | null = null;
    let consulta: ReturnType<typeof setInterval> | null = null;
    let adiada: ReturnType<typeof setTimeout> | null = null;

    const visivel = () => !doc || doc.visibilityState !== 'hidden';

    const buscar = () => {
      const jitter = opcoes.jitterMs ?? 0;
      if (jitter <= 0) {
        opcoes.aoBuscar();
        return;
      }
      if (adiada) {
        return; // já há uma busca marcada: os avisos seguidos viram uma só
      }
      adiada = setTimeout(() => {
        adiada = null;
        if (ativo) {
          opcoes.aoBuscar();
        }
      }, Math.random() * jitter);
    };

    const pararConsulta = () => {
      if (consulta) {
        clearInterval(consulta);
        consulta = null;
      }
    };
    const iniciarConsulta = () => {
      if (!consulta && ativo && visivel()) {
        consulta = setInterval(() => {
          if (visivel() && this.conexao.online()) {
            buscar();
          }
        }, opcoes.consultaMs);
      }
    };
    const pararReligar = () => {
      if (religar) {
        clearTimeout(religar);
        religar = null;
      }
    };
    const reagendar = (ms: number) => {
      pararReligar();
      if (ativo && visivel()) {
        religar = setTimeout(() => {
          religar = null;
          void conectar();
        }, ms);
      }
    };
    const aoReceber = (e: EventoRecebido) => {
      if (e.evento === 'aberto') {
        return;
      }
      let dados: unknown = null;
      try {
        dados = e.dados ? JSON.parse(e.dados) : null;
      } catch {
        dados = null;
      }
      if (!opcoes.deveBuscar || opcoes.deveBuscar(e.evento, dados)) {
        buscar();
      }
    };

    const conectar = async (): Promise<void> => {
      if (!ativo || controlador || !visivel()) {
        return;
      }
      if (!this.conexao.online()) {
        reagendar(ESPERA_MAXIMA_MS);
        return;
      }
      const headers: Record<string, string> = { Accept: 'text/event-stream' };
      if (opcoes.comToken) {
        const token = this.sessoes.sessao()?.accessToken;
        if (!token) {
          return; // sem sessão não há o que ouvir
        }
        headers['Authorization'] = `Bearer ${token}`;
      }
      const meu = new AbortController();
      controlador = meu;
      let abriu = false;
      try {
        const resposta = await fetch(opcoes.url, { headers, signal: meu.signal, cache: 'no-store' });
        if (resposta.status === 401 || resposta.status === 403 || resposta.status === 404) {
          // Sessão acabou ou a reserva sumiu: tentar de novo não resolve. A tela segue pelo caminho normal.
          ativo = false;
          return;
        }
        if (!resposta.ok || !resposta.body) {
          throw new Error('canal indisponível');
        }
        abriu = true;
        tentativas = 0;
        pararConsulta();
        buscar(); // recupera o que mudou enquanto não havia canal
        const leitor = resposta.body.getReader();
        const decodificador = new TextDecoder();
        let resto = '';
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) {
            break;
          }
          const lidos = lerBlocos(resto + decodificador.decode(value, { stream: true }));
          resto = lidos.resto;
          lidos.eventos.forEach(aoReceber);
        }
      } catch {
        // Queda de rede, servidor reiniciando ou fechado por nós: o tratamento é o mesmo logo abaixo.
      } finally {
        if (controlador === meu) {
          controlador = null;
        }
      }
      if (!ativo || meu.signal.aborted) {
        return;
      }
      if (abriu) {
        // O servidor fecha o canal a cada poucos minutos de propósito: reabre sem alarde.
        reagendar(PAUSA_APOS_FECHAR_MS);
        return;
      }
      // Não conectou: a tela continua se atualizando por consulta até o canal voltar.
      iniciarConsulta();
      const espera = Math.min(ESPERA_MAXIMA_MS, ESPERA_INICIAL_MS * 2 ** tentativas);
      tentativas++;
      reagendar(espera * (0.8 + Math.random() * 0.4));
    };

    const aoMudarVisibilidade = () => {
      if (!ativo) {
        return;
      }
      if (visivel()) {
        tentativas = 0;
        void conectar();
      } else {
        // Aba oculta: poupa bateria e uma conexão do servidor. Ao voltar, reconecta e busca.
        pararReligar();
        pararConsulta();
        controlador?.abort();
      }
    };
    const aoVoltarARede = () => {
      if (ativo && !controlador) {
        tentativas = 0;
        pararReligar();
        void conectar();
      }
    };

    doc?.addEventListener('visibilitychange', aoMudarVisibilidade);
    janela?.addEventListener('online', aoVoltarARede);
    void conectar();

    return {
      fechar: () => {
        ativo = false;
        pararReligar();
        pararConsulta();
        if (adiada) {
          clearTimeout(adiada);
          adiada = null;
        }
        controlador?.abort();
        doc?.removeEventListener('visibilitychange', aoMudarVisibilidade);
        janela?.removeEventListener('online', aoVoltarARede);
      },
    };
  }
}
