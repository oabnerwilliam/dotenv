import type { Origin } from '@env/shared';
import type { InlineEdits, SaveOutcome } from './types';

/** Quanto o aviso de link copiado fica na tela. */
export const FEEDBACK_MS = 4000;

export const COPY_LINK_LABEL = 'Copiar link do ambiente';

export const ORIGIN_LABELS: Record<Origin, string> = {
  manual: 'Manual',
  code: 'Código',
  tracker: 'Tarefas',
  pipeline: 'Pipeline',
};

export const HEADER_CELL = 'h-9 px-1.5 py-1.5 text-left font-normal first:pl-3 last:pr-2.5';

export const CELL = 'px-1.5 py-2.5 align-middle text-[13px] wrap-anywhere first:pl-3 last:pr-2.5';

/** Abaixo de 1024px, o texto da situação fica só para o leitor de tela. */
export const STATE_TEXT = 'sr-only lg:not-sr-only';

export const BRANCH_HINT = 'Sem mudar a data, o deploy vale agora. Apagar a branch limpa a data.';

export const USAGE_OPTIONS = [
  { value: 'free', label: 'Livre', status: 'livre' },
  { value: 'in_use', label: 'Em uso', status: 'uso' },
] as const;

export const VALUE_CLASS =
  'relative inline-flex min-h-11 min-w-11 max-w-full cursor-pointer items-center gap-2.5 rounded-sm border border-transparent py-1 text-left wrap-anywhere hover:border-line-strong hover:bg-surface-hover-2';

// A margem negativa alinha o texto com o que não se edita; o `cn` não troca uma classe por outra.
export const SPACING = { normal: '-ml-[9px] px-2', compact: '-my-2 -ml-[7px] px-1.5' };

// Sem cursor para revelar o que é clicável, o valor é sublinhado.
export const HINT_CLASS =
  'decoration-fg-muted decoration-dashed decoration-1 underline-offset-5 max-md:underline [@media(hover:none)]:underline';

// Um campo de data com partes em branco tem valor vazio, e salvar isso apagaria a data gravada.
export const INCOMPLETE = 'Complete a data e a hora.';

export const SAVE_FAILED = 'Não foi possível salvar. Confira sua conexão e tente de novo.';

export const NO_BRANCH = 'Este serviço está sem branch. Informe a branch antes da data.';

export const SAVED: SaveOutcome = { status: 'saved' };

/** Onde não há campo editável, não há o que salvar antes de agir. */
export const NOTHING_OPEN_SETTLE: InlineEdits['settle'] = async (seen) => seen;

export const noop = () => {};
