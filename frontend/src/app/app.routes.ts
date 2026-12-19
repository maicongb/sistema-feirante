import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { diretoriaGuard, feiranteGuard, trocaDePinGuard, trocaDeSenhaGuard } from './core/auth/guards';
import { FluxoAssociado } from './features/admin/associados/fluxo-associado';
import { FluxoContas } from './features/admin/contas/fluxo-contas';

/** A tela de PIN gerado só abre com um PIN na memória: recarregar a página não o mostra de novo. */
export const pinGeradoGuard: CanActivateFn = () =>
  inject(FluxoAssociado).pinGerado() ? true : inject(Router).createUrlTree(['/diretoria/associados']);

/** Igual para a senha gerada de uma conta da Diretoria (T-A13, F2-S1). */
export const senhaGeradaGuard: CanActivateFn = () =>
  inject(FluxoContas).senhaGerada() ? true : inject(Router).createUrlTree(['/diretoria/contas']);

/** Três áreas carregadas sob demanda: vitrine pública (S3), feirante e Diretoria. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Vitrine da feira',
    loadComponent: () => import('./features/vitrine/vitrine').then((m) => m.Vitrine),
  },
  {
    path: 'bancas/:id',
    title: 'Banca',
    loadComponent: () => import('./features/vitrine/banca-publica').then((m) => m.BancaPublica),
  },
  {
    path: 'bancas/:id/reservar',
    title: 'Reservar',
    loadComponent: () => import('./features/vitrine/reservar').then((m) => m.Reservar),
  },
  // F2-S9: acompanhamento da reserva pelo cliente, pelo código, sem login.
  {
    path: 'reserva/:codigo',
    title: 'Sua reserva',
    loadComponent: () => import('./features/vitrine/acompanhar-reserva').then((m) => m.AcompanharReserva),
  },
  // Plano do histórico do cliente: a lista das reservas feitas neste celular, sem login.
  {
    path: 'minhas-reservas',
    title: 'Minhas reservas',
    loadComponent: () => import('./features/vitrine/minhas-reservas').then((m) => m.MinhasReservas),
  },
  {
    path: 'entrar',
    title: 'Entrar',
    loadComponent: () => import('./features/feirante/entrar/entrar-feirante').then((m) => m.EntrarFeirante),
  },
  {
    path: 'trocar-pin',
    title: 'Trocar PIN',
    canActivate: [trocaDePinGuard],
    loadComponent: () => import('./features/feirante/trocar-pin/trocar-pin').then((m) => m.TrocarPin),
  },
  // F2-S2: os cartazes ficam fora das molduras, para menu e barra inferior não saírem na impressão.
  {
    path: 'minha-banca/cartaz',
    title: 'Cartaz da banca',
    canActivate: [feiranteGuard],
    loadComponent: () => import('./features/feirante/banca/cartaz-feirante').then((m) => m.CartazFeirante),
  },
  {
    path: '',
    canActivate: [feiranteGuard],
    loadComponent: () => import('./features/feirante/feirante-layout').then((m) => m.FeiranteLayout),
    children: [
      {
        path: 'carteirinha',
        title: 'Carteirinha',
        loadComponent: () => import('./features/feirante/carteirinha/carteirinha').then((m) => m.Carteirinha),
      },
      {
        path: 'comunicados',
        title: 'Comunicados',
        loadComponent: () => import('./features/feirante/comunicados/comunicados').then((m) => m.Comunicados),
      },
      {
        path: 'mensalidades',
        title: 'Mensalidades',
        loadComponent: () => import('./features/feirante/mensalidades/mensalidades').then((m) => m.Mensalidades),
      },
      {
        path: 'pendencias',
        title: 'Pendências',
        loadComponent: () => import('./features/feirante/pendencias/pendencias').then((m) => m.Pendencias),
      },
      {
        path: 'minha-banca',
        title: 'Minha banca',
        loadComponent: () => import('./features/feirante/banca/minha-banca').then((m) => m.MinhaBanca),
      },
      {
        path: 'minha-banca/pix',
        title: 'Pix da banca',
        loadComponent: () => import('./features/feirante/banca/pix-da-banca').then((m) => m.PixDaBanca),
      },
      {
        path: 'minha-banca/boxes',
        title: 'Posição dos meus boxes',
        loadComponent: () => import('./features/feirante/banca/posicao-dos-boxes').then((m) => m.PosicaoDosBoxes),
      },
      {
        path: 'reservas',
        title: 'Reservas',
        loadComponent: () => import('./features/feirante/reservas/reservas').then((m) => m.Reservas),
      },
      {
        path: 'reservas/:id',
        title: 'Reserva',
        loadComponent: () => import('./features/feirante/reservas/reserva').then((m) => m.Reserva),
      },
      {
        path: 'produtos',
        title: 'Meus produtos',
        loadComponent: () => import('./features/feirante/produtos/meus-produtos').then((m) => m.MeusProdutos),
      },
      {
        path: 'produtos/novo',
        title: 'Novo produto',
        loadComponent: () => import('./features/feirante/produtos/produto').then((m) => m.Produto),
      },
      {
        path: 'produtos/:id',
        title: 'Produto',
        loadComponent: () => import('./features/feirante/produtos/produto').then((m) => m.Produto),
      },
    ],
  },
  {
    path: 'diretoria/entrar',
    title: 'Entrada da Diretoria',
    loadComponent: () => import('./features/admin/entrar/entrar-diretoria').then((m) => m.EntrarDiretoria),
  },
  {
    path: 'diretoria/cartazes',
    title: 'Cartazes das bancas',
    canActivate: [diretoriaGuard, trocaDeSenhaGuard],
    loadComponent: () => import('./features/admin/cartazes/cartazes-diretoria').then((m) => m.CartazesDiretoria),
  },
  {
    path: 'diretoria',
    canActivate: [diretoriaGuard],
    canActivateChild: [trocaDeSenhaGuard],
    loadComponent: () => import('./features/admin/diretoria-layout').then((m) => m.DiretoriaLayout),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'associados' },
      {
        path: 'associados',
        title: 'Associados',
        loadComponent: () =>
          import('./features/admin/associados/lista-associados').then((m) => m.ListaAssociados),
      },
      {
        path: 'associados/novo',
        title: 'Novo associado',
        loadComponent: () =>
          import('./features/admin/associados/novo-associado').then((m) => m.NovoAssociado),
      },
      {
        path: 'associados/pin-gerado',
        title: 'PIN gerado',
        canActivate: [pinGeradoGuard],
        loadComponent: () => import('./features/admin/associados/pin-gerado').then((m) => m.PinGerado),
      },
      {
        path: 'associados/:id',
        title: 'Associado',
        loadComponent: () =>
          import('./features/admin/associados/detalhe-associado').then((m) => m.DetalheAssociado),
      },
      {
        path: 'setores',
        title: 'Setores e boxes',
        loadComponent: () =>
          import('./features/admin/estrutura/setores-e-boxes').then((m) => m.SetoresEBoxes),
      },
      {
        path: 'feira',
        title: 'Dias de feira',
        loadComponent: () => import('./features/admin/feira/dias-de-feira').then((m) => m.DiasDeFeira),
      },
      {
        path: 'lugares',
        title: 'Lugares e mudanças',
        loadComponent: () => import('./features/admin/feira/lugares').then((m) => m.Lugares),
      },
      {
        path: 'cobranca',
        title: 'Cobranças',
        loadComponent: () => import('./features/admin/cobranca/cobrancas').then((m) => m.Cobrancas),
      },
      {
        path: 'cobranca/configuracao',
        title: 'Configuração de cobrança',
        loadComponent: () =>
          import('./features/admin/cobranca/configuracao-cobranca').then((m) => m.ConfiguracaoCobrancaTela),
      },
      {
        path: 'cobranca/resumo',
        title: 'Resumo do mês',
        loadComponent: () => import('./features/admin/cobranca/resumo-do-mes').then((m) => m.ResumoDoMesTela),
      },
      {
        path: 'comunicados',
        title: 'Comunicados da Diretoria',
        loadComponent: () =>
          import('./features/admin/comunicados/comunicados-diretoria').then((m) => m.ComunicadosDiretoria),
      },
      {
        path: 'categorias',
        title: 'Categorias',
        loadComponent: () => import('./features/admin/categorias/categorias').then((m) => m.Categorias),
      },
      {
        path: 'minha-conta',
        title: 'Minha conta',
        loadComponent: () => import('./features/admin/minha-conta/trocar-senha').then((m) => m.TrocarSenha),
      },
      {
        path: 'contas',
        title: 'Contas da Diretoria',
        loadComponent: () => import('./features/admin/contas/contas').then((m) => m.Contas),
      },
      {
        path: 'contas/nova',
        title: 'Nova conta da Diretoria',
        loadComponent: () => import('./features/admin/contas/nova-conta').then((m) => m.NovaConta),
      },
      {
        path: 'contas/senha-gerada',
        title: 'Senha gerada',
        canActivate: [senhaGeradaGuard],
        loadComponent: () => import('./features/admin/contas/senha-gerada').then((m) => m.SenhaGerada),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
