// O movimento do app, num lugar só: quem anima espalha um destes num `m.div` (de `motion/react-m`,
// dentro de um `LazyMotion`). Os números estão no `DESIGN.md`. Quem usa trata o movimento
// reduzido (`usePrefersReducedMotion`): a regra de CSS não alcança animação em JavaScript.

/** Chega desacelerando. */
const ENTER = { duration: 0.25, ease: [0.33, 1, 0.68, 1] } as const;
/** Vai embora acelerando, e mais depressa do que chegou. */
const EXIT = { duration: 0.18, ease: [0.4, 0, 1, 1] } as const;

/** A página que chega: sobe um pouco. Não há saída, porque a anterior some na hora. */
export const pageMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: ENTER },
};

/** A caixa de um modal: sobe ao entrar e desce ao sair. */
export const panelMotion = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0, transition: ENTER },
  exit: { opacity: 0, y: 24, transition: EXIT },
};

/** O fundo escurecido atrás dele. */
export const scrimMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: ENTER },
  exit: { opacity: 0, transition: EXIT },
};
