/**
 * Esc com o foco num combobox de lista (ou aviso) aberta fecha só ela, e num campo editado no
 * lugar desfaz só o campo (cada um cuida disso): o modal por baixo continua aberto. Para o
 * `onEscapeKeyDown` do Radix, que ouve o Esc no documento antes do campo.
 */
export function keepOpenForPopup(event: KeyboardEvent): void {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const popup =
    target.getAttribute('role') === 'combobox' &&
    (target.getAttribute('aria-expanded') === 'true' ||
      target.getAttribute('data-popup-open') === 'true');
  if (popup || target.closest('[data-inline-editor]')) {
    event.preventDefault();
  }
}
