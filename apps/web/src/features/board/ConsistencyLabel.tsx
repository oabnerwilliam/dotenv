// O resumo e a frase de consistência de branches, no card e no drawer. A conta vem pronta da API
// (`analisarBranches`); aqui só se escolhem as palavras.
import type { EnvironmentView } from '@env/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';

type Consistency = NonNullable<EnvironmentView['consistency']>;

/** Junta como se fala: "a", "a e b", "a, b e c". */
function sentence(items: ReactNode[]) {
  return items.map((item, index) => (
    <Fragment key={index}>
      {index > 0 && (index === items.length - 1 ? ' e ' : ', ')}
      {item}
    </Fragment>
  ));
}

/** Nome de serviço ou de branch: dado em mono, como foi gravado. */
const data = (value: string) => <span className="font-mono">{value}</span>;

/** Até `max` nomes; se houver mais, os primeiros `max` e "mais n". */
function names(list: string[], max: number) {
  const shown = list.slice(0, max).map(data);
  const hidden = list.length - shown.length;
  return sentence(hidden > 0 ? [...shown, `mais ${hidden}`] : shown);
}

type ConsistencyLabelProps = {
  consistency: Consistency;
  /** Nomeia todos os divergentes (drawer). No card, a partir de três só o primeiro aparece. */
  full?: boolean;
};

export function ConsistencyLabel({ consistency, full = false }: ConsistencyLabelProps) {
  const { total, alinhados, divergentes } = consistency;
  const diverges = divergentes.length > 0;
  const Icon = diverges ? TriangleAlert : Check;
  // No card cabem dois nomes; com três ou mais, um nome e a contagem do resto.
  const max = full ? divergentes.length : divergentes.length > 2 ? 1 : 2;

  return (
    <span
      className={`inline-flex items-start gap-1.5 text-[13px] ${diverges ? 'text-bloqueado' : 'text-livre'}`}
    >
      <Icon aria-hidden="true" size={15} strokeWidth={1.8} className="mt-0.5 shrink-0" />
      <span className="min-w-0 wrap-anywhere">
        {alinhados}/{total}
        {diverges ? (
          <>
            {' · '}
            {names(divergentes, max)} {divergentes.length === 1 ? 'diverge' : 'divergem'}
          </>
        ) : total === 1 ? (
          ' alinhado'
        ) : (
          ' alinhados'
        )}
      </span>
    </span>
  );
}

type DivergenceNoteProps = {
  environment: EnvironmentView;
  /** Nomeia todos os divergentes (drawer). No card, a partir de quatro entram três. */
  full?: boolean;
  className?: string;
};

/** A frase que aponta os serviços fora da branch de referência. Sem divergência, nada. */
export function DivergenceNote({ environment, full = false, className }: DivergenceNoteProps) {
  const { consistency, services, mainServiceId } = environment;
  const divergentes = consistency?.divergentes ?? [];
  const reference = services.find(({ serviceId }) => serviceId === mainServiceId)?.branch;
  const [first] = divergentes;
  if (first === undefined || !reference) return null;

  const alone = services.find(({ name }) => name === first)?.branch;

  return (
    <p className={className}>
      {divergentes.length === 1 && alone ? (
        <>
          O serviço {data(first)} está em {data(alone)} e não combina com {data(reference)}.
        </>
      ) : (
        <>
          Os serviços {names(divergentes, full ? divergentes.length : 3)} não combinam com{' '}
          {data(reference)}.
        </>
      )}
    </p>
  );
}
