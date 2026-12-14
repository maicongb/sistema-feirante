import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, tap, throwError, timeout } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';

const TEMPO_LIMITE_MS = 20_000;

/**
 * Documento do mural (F2-S6, C-12): até 5 MB para subir ou baixar. Com 20 s, uma rede de feira lenta não terminaria;
 * por isso essas rotas esperam até 2 minutos.
 */
const ROTA_DE_DOCUMENTO = /^\/api\/v1\/(admin|feirante|public)\/comunicados\/\d+\/documento$/;
const TEMPO_LIMITE_DO_DOCUMENTO_MS = 120_000;

/**
 * Rotas de login são públicas e nunca levam token. Com um token velho (ex.: logo depois de trocar
 * o PIN, que invalida os tokens antigos), o backend recusaria o pedido com 401 antes de olhar o login.
 */
const ROTA_DE_LOGIN = /^\/api\/v1\/auth\/[^/]+\/login$/;

/**
 * Leituras públicas da vitrine também vão sem token: um token velho faria o servidor recusar uma leitura
 * que não precisa de login, e a resposta guardada no cache não deve depender de quem a pediu.
 */
const ROTA_PUBLICA = /^\/api\/v1\/public\//;

/** Põe o token nas chamadas à API, aplica tempo limite e trata "sessão acabou" (401 com NAO_AUTENTICADO). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  const sessoes = inject(SessaoService);
  const router = inject(Router);
  const conexao = inject(ConexaoService);
  const atual = sessoes.sessao();
  const token = atual && !ROTA_DE_LOGIN.test(req.url) && !ROTA_PUBLICA.test(req.url) ? atual.accessToken : null;
  const requisicao = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(requisicao).pipe(
    timeout(ROTA_DE_DOCUMENTO.test(req.url) ? TEMPO_LIMITE_DO_DOCUMENTO_MS : TEMPO_LIMITE_MS),
    // SEG-03: o servidor aceitou o token. Conta para o limite de 7 dias sem falar com o servidor.
    tap((evento) => {
      if (token && evento instanceof HttpResponse && sessoes.sessao()?.accessToken === token) {
        sessoes.confirmar();
      }
    }),
    catchError((erro: unknown) => {
      // Falha de rede ou tempo esgotado: o aparelho pode dizer "online" sem rede útil (seção 6.4).
      if ((erro instanceof HttpErrorResponse && erro.status === 0) || (erro instanceof Error && erro.name === 'TimeoutError')) {
        conexao.marcarSemRede();
      }
      if (
        erro instanceof HttpErrorResponse &&
        erro.status === 401 &&
        (erro.error as { codigo?: string } | null)?.codigo === 'NAO_AUTENTICADO' &&
        atual
      ) {
        const perfil = atual.perfil;
        sessoes.expirar();
        void router.navigateByUrl(perfil === 'DIRETORIA' ? '/diretoria/entrar' : '/entrar');
      }
      // F2-S1 (Q-1): o servidor recusou porque a senha ainda precisa ser trocada. Leva a "Minha conta".
      if (
        erro instanceof HttpErrorResponse &&
        erro.status === 403 &&
        (erro.error as { codigo?: string } | null)?.codigo === 'TROCA_DE_SENHA_PENDENTE' &&
        atual?.perfil === 'DIRETORIA'
      ) {
        sessoes.atualizar({ deveTrocarPin: true });
        void router.navigateByUrl('/diretoria/minha-conta');
      }
      return throwError(() => erro);
    }),
  );
};
