import { useState } from 'react';

/**
 * Aberto ou fechado de um grupo do menu lateral. Ao entrar numa página do grupo (por um link, o
 * "Voltar" ou o endereço), ele abre; sair não o fecha, para quem o abriu à mão. Não é guardado
 * entre visitas.
 */
export function useGroupOpen(inside: boolean) {
  const [open, setOpen] = useState(inside);
  const [wasInside, setWasInside] = useState(inside);
  if (inside !== wasInside) {
    setWasInside(inside);
    if (inside) setOpen(true);
  }
  return [open, setOpen] as const;
}
