// Entra na lista dos campos do modal, para o "salve o que está aberto antes de seguir".
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { FieldHandle } from '../utils/types';

export const useRegisterField = (
  register: (handle: FieldHandle) => () => void,
  latest: FieldHandle,
) => {
  // Registrado uma vez só, e sempre respondendo com o que vale agora.
  const handleRef = useRef(latest);
  useLayoutEffect(() => {
    handleRef.current = latest;
  });
  useEffect(
    () =>
      register({
        isOpen: () => handleRef.current.isOpen(),
        flush: () => handleRef.current.flush(),
        focus: () => handleRef.current.focus(),
      }),
    [register],
  );

  return handleRef;
};
