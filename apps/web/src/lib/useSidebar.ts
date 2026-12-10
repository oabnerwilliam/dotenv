// A escolha e a largura do menu lateral: estado global do navegador (Zustand), guardado no `localStorage`.
import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { useIsNarrow } from './useIsNarrow';

type Choice = 'expanded' | 'collapsed';

/** A largura do menu aberto: o mínimo é o padrão (o token `--spacing-sidebar`). */
export const SIDEBAR_MIN = 244;
export const SIDEBAR_MAX = 360;
/** O conteúdo nunca fica menor que isto, em px. */
export const CONTENT_MIN = 480;

/** O máximo que o menu pode ter numa janela de `viewport` px, sem espremer o conteúdo. */
export function sidebarMaxFor(viewport: number): number {
  return Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, viewport - CONTENT_MIN));
}

/** Um inteiro entre o mínimo e o máximo que a janela comporta. */
export function clampSidebarWidth(width: number, viewport: number): number {
  return Math.round(Math.min(sidebarMaxFor(viewport), Math.max(SIDEBAR_MIN, width)));
}

type Saved = { choice: Choice | null; width: number | null };

type SidebarState = Saved & {
  choose: (choice: Choice) => void;
  setWidth: (width: number | null) => void;
};

// O armazenamento pode estar bloqueado ou cheio (janela anônima, política do navegador), e o
// Zustand não trata o erro. Sem ele, a escolha só vale até a página ser recarregada.
const safeStorage: PersistStorage<Saved> = {
  getItem: (name) => {
    try {
      return JSON.parse(window.localStorage.getItem(name) ?? 'null');
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, JSON.stringify(value));
    } catch {
      // Ver o comentário acima.
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ver o comentário acima.
    }
  },
};

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      // `null`: a pessoa ainda não escolheu.
      choice: null,
      // `null`: a pessoa ainda não mexeu na largura.
      width: null,
      choose: (choice) => set({ choice }),
      setWidth: (width) => set({ width }),
    }),
    {
      name: 'env.sidebar',
      storage: safeStorage,
      partialize: ({ choice, width }) => ({ choice, width }),
      // O que vem do armazenamento pode ter sido editado: só entra um valor conhecido.
      merge: (saved, current) => {
        const { choice, width } = (saved ?? {}) as Partial<Record<keyof Saved, unknown>>;
        return {
          ...current,
          choice: choice === 'expanded' || choice === 'collapsed' ? choice : current.choice,
          width:
            typeof width === 'number' &&
            Number.isInteger(width) &&
            width >= SIDEBAR_MIN &&
            width <= SIDEBAR_MAX
              ? width
              : current.width,
        };
      },
    },
  ),
);

/** Sem escolha salva, o menu começa aberto na tela larga e fechado na estreita. */
export function useSidebar(): {
  collapsed: boolean;
  toggle(): void;
  /** A largura salva, ou o padrão. */
  width: number;
  /** `null` volta ao padrão. */
  setWidth(width: number | null): void;
} {
  const choice = useSidebarStore((state) => state.choice);
  const choose = useSidebarStore((state) => state.choose);
  const width = useSidebarStore((state) => state.width);
  const setWidth = useSidebarStore((state) => state.setWidth);
  const narrow = useIsNarrow();
  const collapsed = choice === null ? narrow : choice === 'collapsed';

  return {
    collapsed,
    toggle: () => choose(collapsed ? 'expanded' : 'collapsed'),
    width: width ?? SIDEBAR_MIN,
    setWidth,
  };
}
