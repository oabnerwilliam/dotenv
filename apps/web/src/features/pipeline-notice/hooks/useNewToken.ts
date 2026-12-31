import { useEffect, useId } from 'react';
import type { NewTokenProps } from '../utils/types';

export const useNewToken = ({ created, boxRef }: NewTokenProps) => {
  const titleId = useId();

  useEffect(() => {
    boxRef.current?.focus();
  }, [created, boxRef]);

  return { titleId };
};
