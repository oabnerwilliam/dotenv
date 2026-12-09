/**
 * Esc com o foco num combobox de lista (ou aviso) aberta fecha só ela (o próprio campo cuida disso): o
 * modal ou o drawer por baixo continua aberto. Para o `onEscapeKeyDown` do Radix, que ouve o Esc
 * no documento antes do campo.
 */
export function keepOpenForPopup(event: KeyboardEvent): void {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.getAttribute('role') === 'combobox' &&
    (target.getAttribute('aria-expanded') === 'true' ||
      target.getAttribute('data-popup-open') === 'true')
  ) {
    event.preventDefault();
  }
}
