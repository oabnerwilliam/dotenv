import { DataText } from './DataText';
import { NameList } from './NameList';
import { mainBranch } from '../utils/functions';
import type { DivergenceNoteProps } from '../utils/types';

/** A frase que aponta os serviços fora da branch de referência. Sem divergência, nada. */
export const DivergenceNote = ({ environment, full = false, className }: DivergenceNoteProps) => {
  const divergentes = environment.consistency?.divergentes ?? [];
  const reference = mainBranch(environment);
  const [first] = divergentes;
  if (first === undefined || !reference) return null;

  const alone = environment.services.find(({ name }) => name === first)?.branch;

  return (
    <p className={className}>
      {divergentes.length === 1 && alone ? (
        <>
          O serviço <DataText value={first} /> está em <DataText value={alone} /> e não combina com{' '}
          <DataText value={reference} />.
        </>
      ) : (
        <>
          Os serviços <NameList list={divergentes} max={full ? divergentes.length : 3} /> não
          combinam com <DataText value={reference} />.
        </>
      )}
    </p>
  );
};
