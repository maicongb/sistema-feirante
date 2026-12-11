import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { diretoriaGuard, feiranteGuard, trocaDePinGuard } from './core/auth/guards';
import { FluxoAssociado } from './features/admin/associados/fluxo-associado';

/** A tela de PIN gerado só abre com um PIN na memória: recarregar a página não o mostra de novo. */
const pinGeradoGuard: CanActivateFn = () =>
  inject(FluxoAssociado).pinGerado() ? true : inject(Router).createUrlTree(['/diretoria/associados']);

/** Três áreas carregadas sob demanda. A vitrine pública chega na S3. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'entrar' },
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
  {
    path: 'carteirinha',
    title: 'Carteirinha',
    canActivate: [feiranteGuard],
    loadComponent: () => import('./features/feirante/carteirinha/carteirinha').then((m) => m.Carteirinha),
  },
  {
    path: 'diretoria/entrar',
    title: 'Entrada da Diretoria',
    loadComponent: () => import('./features/admin/entrar/entrar-diretoria').then((m) => m.EntrarDiretoria),
  },
  {
    path: 'diretoria',
    canActivate: [diretoriaGuard],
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
    ],
  },
  { path: '**', redirectTo: 'entrar' },
];
