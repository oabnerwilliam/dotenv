import type { RepositoriesSectionProps } from '../utils/types';
import { AuthorizedRepositories } from './AuthorizedRepositories';

/** "Repositórios autorizados": o aviso sem token, pela identidade do job. */
export const RepositoriesSection = ({
  identity,
  canEdit,
  roleKnown,
  headingId,
  headingRef,
}: RepositoriesSectionProps) => (
  <section aria-labelledby={headingId} className="flex flex-col gap-3">
    <h3
      id={headingId}
      ref={headingRef}
      tabIndex={-1}
      className="text-sm font-semibold text-fg-soft"
    >
      Repositórios autorizados
    </h3>
    {identity.available ? (
      <AuthorizedRepositories
        identity={identity}
        canEdit={canEdit}
        roleKnown={roleKnown}
        headingRef={headingRef}
        headingId={headingId}
      />
    ) : (
      <p className="text-sm leading-normal text-fg-soft">
        O aviso sem token está indisponível: o administrador do servidor precisa definir o endereço
        público da API. Enquanto isso, use o token.
      </p>
    )}
  </section>
);
