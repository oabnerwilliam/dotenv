import { useEffect, useState } from 'react';

/** O valor, só depois de `ms` sem mudar. Para não pedir à API a cada tecla. */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
