/**
 * Esc com o foco num combobox de lista aberta fecha só a lista (o próprio campo cuida disso): o
 * modal ou o drawer por baixo continua aberto. Para o `onEscapeKeyDown` do Radix, que ouve o Esc
 * no documento antes do campo.
 */
export function keepOpenForPopup(event: KeyboardEvent): void {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.getAttribute('role') === 'combobox' &&
    target.getAttribute('aria-expanded') === 'true'
  ) {
    event.preventDefault();
  }
}
