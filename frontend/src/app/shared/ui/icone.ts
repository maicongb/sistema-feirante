import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type NomeIcone =
  | 'confere'
  | 'exclamacao'
  | 'x'
  | 'relogio'
  | 'sem-sinal'
  | 'olho'
  | 'olho-fechado'
  | 'sair'
  | 'mais'
  | 'copiar'
  | 'info'
  | 'sincronizar'
  | 'busca'
  | 'conversa'
  | 'cesta'
  | 'produto'
  | 'banca'
  | 'carteirinha';

/** Ícones SVG embutidos, decorativos (o sentido vem sempre do texto ao lado). */
@Component({
  selector: 'app-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 24 24"
      width="1.25em"
      height="1.25em"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      @switch (nome()) {
        @case ('confere') {
          <path d="M5 13l4 4L19 7" />
        }
        @case ('exclamacao') {
          <path d="M12 5v9M12 19h.01" />
        }
        @case ('x') {
          <path d="M6 6l12 12M18 6L6 18" />
        }
        @case ('relogio') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        }
        @case ('sem-sinal') {
          <path d="M2 8.5c5.5-4.5 14.5-4.5 20 0M5.5 12.5c3.5-3 9.5-3 13 0M9 16.5c1.8-1.3 4.2-1.3 6 0M3 3l18 18" />
        }
        @case ('olho') {
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        }
        @case ('olho-fechado') {
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
          <path d="M3 3l18 18" />
        }
        @case ('sair') {
          <path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9" />
        }
        @case ('mais') {
          <path d="M12 5v14M5 12h14" />
        }
        @case ('copiar') {
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15V5a1 1 0 011-1h10" />
        }
        @case ('sincronizar') {
          <path d="M20 11a8 8 0 00-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0014.5 4.5L20 16M20 20v-4h-4" />
        }
        @case ('busca') {
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        }
        @case ('conversa') {
          <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />
        }
        @case ('cesta') {
          <path d="M4 9h16l-2 11H6zM8 9l4-5 4 5" />
        }
        @case ('produto') {
          <circle cx="12" cy="14" r="7" />
          <path d="M12 7c0-2 1-3 3-4" />
        }
        @case ('banca') {
          <path d="M3 9l2-5h14l2 5zM5 9v11M19 9v11M3 20h18" />
        }
        @case ('carteirinha') {
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="9" cy="11" r="2" />
          <path d="M14 10h4M14 14h4" />
        }
        @case ('info') {
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      vertical-align: middle;
    }
  `,
})
export class Icone {
  readonly nome = input.required<NomeIcone>();
}
