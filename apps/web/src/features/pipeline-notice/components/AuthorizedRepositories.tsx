import { Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Tag } from '../../../components/ui/Tag';
import { tempoRelativo } from '../../../lib/tempo';
import { useAuthorizedRepositories } from '../hooks/useAuthorizedRepositories';
import type { RepositoriesSectionProps } from '../utils/types';
import { AddRepositoryForm } from './AddRepositoryForm';
import { CopyButton } from './CopyButton';
import { RemoveRepositoryModal } from './RemoveRepositoryModal';

export const AuthorizedRepositories = ({
  identity,
  canEdit,
  roleKnown,
  headingId,
  headingRef,
}: RepositoriesSectionProps) => {
  const { removing, openRemove, closeRemove } = useAuthorizedRepositories();
  const now = new Date();

  return (
    <>
      <p className="text-sm leading-normal text-fg-soft">
        Avisos sem token: o pipeline prova de qual repositório vem. Vale o repositório inteiro, de
        qualquer branch.
      </p>
      <p className="text-sm leading-normal text-fg-soft">
        O primeiro aviso de cada repositório leva o identificador do projeto. Depois do primeiro
        aviso, quando o repositório aparece como Confirmado, o identificador pode sair do workflow,
        desde que o repositório esteja só neste projeto.
      </p>
      <dl>
        <div className="grid min-h-[52px] items-center gap-1 border-t border-line-subtle py-2 md:grid-cols-[180px_minmax(0,1fr)] md:gap-3">
          <dt className="text-[13px] text-fg-muted">Identificador do projeto</dt>
          <dd className="font-mono text-sm wrap-anywhere">{identity.projectId}</dd>
        </div>
      </dl>
      <CopyButton text={identity.projectId} label="Copiar identificador" />

      {identity.repositories.length === 0 ? (
        <p className="text-sm text-fg-muted">
          Nenhum repositório autorizado. Sem token, nenhum pipeline consegue avisar este projeto.
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col">
          {identity.repositories.map((item) => (
            <li
              key={item.id}
              className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line-subtle py-3"
            >
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <p className="font-mono text-sm font-medium wrap-anywhere">
                  <span className="sr-only">Repositório </span>
                  {item.name}
                </p>
                <p className="text-[13px] text-fg-muted">{item.providerLabel}</p>
              </div>
              <Tag>{item.confirmed ? 'Confirmado' : 'Aguardando o primeiro aviso'}</Tag>
              <span className="text-[13px] whitespace-nowrap text-fg-muted max-md:basis-full">
                {item.lastUsedAt
                  ? `usado ${tempoRelativo(new Date(item.lastUsedAt), now)}`
                  : 'ainda não usado'}
              </span>
              {canEdit && (
                <Button
                  variant="orange"
                  size="sm"
                  aria-label={`Remover ${item.name}`}
                  onClick={() => openRemove(item)}
                >
                  <Trash2 aria-hidden="true" size={16} strokeWidth={1.8} />
                  Remover
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit ? (
        <AddRepositoryForm identity={identity} />
      ) : roleKnown ? (
        <p className="text-[13px] text-fg-muted">
          Só administradores autorizam ou removem repositórios. Você pode ver a lista e o
          identificador do projeto.
        </p>
      ) : null}

      {removing && (
        <RemoveRepositoryModal
          repository={removing}
          sectionHeading={headingRef}
          onClose={closeRemove}
        />
      )}
    </>
  );
};
