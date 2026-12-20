import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, isDevMode, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { FocoNaRota } from './core/navegacao/foco-na-rota';
import { PwaService } from './core/pwa/pwa.service';
import { authInterceptor } from './core/http/auth.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
    // Service worker só dos arquivos do app. Nenhuma resposta de /api entra no cache (ngsw-config.json).
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    // O navegador oferece a instalação uma vez e cedo: o serviço precisa estar de pé para guardar o convite.
    provideAppInitializer(() => void inject(PwaService)),
    // Troca de tela leva o foco ao título da tela nova (UX-006).
    provideAppInitializer(() => inject(FocoNaRota).iniciar()),
  ],
};
