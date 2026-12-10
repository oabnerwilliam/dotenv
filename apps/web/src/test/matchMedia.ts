// O jsdom não tem `matchMedia`. Este de mentira só sabe responder duas perguntas, as que o app
// faz: a tela é estreita? A pessoa pediu menos movimento? O teste muda as respostas com
// `setNarrow` e `setReducedMotion`.
let narrow = false;
let reducedMotion = false;
const listeners = new Set<() => void>();

export function setNarrow(value: boolean) {
  narrow = value;
  listeners.forEach((listener) => listener());
}

export function setReducedMotion(value: boolean) {
  reducedMotion = value;
  listeners.forEach((listener) => listener());
}

export function installMatchMedia() {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      get matches() {
        if (query === '(max-width: 767.98px)') return narrow;
        if (query === '(prefers-reduced-motion: reduce)') return reducedMotion;
        return false;
      },
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }) as unknown as MediaQueryList;
}
