import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { SessaoService } from './sessao.service';

/** Telas do feirante. Sem sessão de feirante, vai para a entrada dele. */
function exigirFeirante(permitirTroca: boolean): CanActivateFn {
  return () => {
    const sessoes = inject(SessaoService);
    const router = inject(Router);
    const s = sessoes.valida('FEIRANTE');
    if (!s) {
      return router.createUrlTree(['/entrar']);
    }
    // REQ-11: com troca de PIN pendente, a troca vem antes de qualquer outra tela.
    if (s.deveTrocarPin && !permitirTroca) {
      return router.createUrlTree(['/trocar-pin']);
    }
    if (!s.deveTrocarPin && permitirTroca) {
      return router.createUrlTree(['/carteirinha']);
    }
    return true;
  };
}

export const feiranteGuard: CanActivateFn = exigirFeirante(false);
export const trocaDePinGuard: CanActivateFn = exigirFeirante(true);

/** REQ-16: feirante (ou ninguém) em /diretoria/* vai para a entrada da Diretoria. */
export const diretoriaGuard: CanActivateFn = () => {
  const sessoes = inject(SessaoService);
  const router = inject(Router);
  return sessoes.valida('DIRETORIA') ? true : router.createUrlTree(['/diretoria/entrar']);
};

export const MINHA_CONTA = '/diretoria/minha-conta';

/**
 * F2-S1 (US-41): com troca de senha pendente, a Diretoria só abre "Minha conta" até trocar.
 * O servidor também recusa `/admin/**` nesse estado (Q-1); aqui a pessoa nem chega a ver a tela.
 */
export const trocaDeSenhaGuard: CanActivateChildFn = (_rota, estado) => {
  const s = inject(SessaoService).valida('DIRETORIA');
  if (!s) {
    return inject(Router).createUrlTree(['/diretoria/entrar']);
  }
  if (s.deveTrocarPin && !estado.url.startsWith(MINHA_CONTA)) {
    return inject(Router).createUrlTree([MINHA_CONTA]);
  }
  return true;
};
