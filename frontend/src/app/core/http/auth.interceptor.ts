import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError, timeout } from 'rxjs';
import { SessaoService } from '../auth/sessao.service';

const TEMPO_LIMITE_MS = 20_000;

/** Põe o token nas chamadas à API, aplica tempo limite e trata "sessão acabou" (401 com NAO_AUTENTICADO). */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  const sessoes = inject(SessaoService);
  const router = inject(Router);
  const atual = sessoes.sessao();
  const requisicao = atual
    ? req.clone({ setHeaders: { Authorization: `Bearer ${atual.accessToken}` } })
    : req;

  return next(requisicao).pipe(
    timeout(TEMPO_LIMITE_MS),
    catchError((erro: unknown) => {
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
      return throwError(() => erro);
    }),
  );
};
