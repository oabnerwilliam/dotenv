import { Field } from '../../../components/ui/Field';
import { NotInformed } from '../../../components/ui/NotInformed';
import { cn } from '../../../lib/cn';
import { fromLocalInput, toLocalInput } from '../../../lib/tempo';
import { RestoreButton } from '../../actions/components/RestoreButton';
import { useServiceRow } from '../hooks/useServiceRow';
import { BRANCH_HINT, CELL, STATE_TEXT } from '../utils/constants';
import type { ServiceRowProps } from '../utils/types';
import { InlineField } from './inline/InlineField';
import { OriginTag } from './OriginTag';

/** A linha de um serviço: nome, branch, deploy e, com a validação ligada, a situação. */
export const ServiceRow = (props: ServiceRowProps) => {
  const { environment, onChanged, service, checked, diverges } = props;
  const { serviceId, name, branch, deployedAt, origin, detected } = service;
  const {
    state,
    StateIcon,
    editing,
    span,
    editBranch,
    editDeploy,
    describeDate,
    deployTitle,
    deployAgo,
    showDetected,
    detectedTitle,
    detectedAgo,
  } = useServiceRow(props);

  return (
    <tr className={cn('h-[52px] border-t border-line-subtle', diverges && 'bg-bloqueado/7')}>
      <th
        scope="row"
        // Focável só por código: é para onde o foco volta depois de "Restaurar".
        tabIndex={-1}
        data-service={serviceId}
        className={cn(CELL, 'text-left font-mono font-semibold')}
      >
        {name}
      </th>
      <td
        className={cn(CELL, 'text-fg-soft')}
        colSpan={editing === 'branch' ? span : 1}
        hidden={editing === 'deployedAt'}
      >
        <div className="flex flex-col items-start gap-1">
          <InlineField<string>
            key={environment.id}
            field={{ kind: 'branch', serviceId }}
            label={`branch de ${name}`}
            value={branch ?? ''}
            compact
            onEditingChange={editBranch}
            describe={(value) => value}
            display={branch ? <span className="font-mono">{branch}</span> : null}
            emptyLabel="Adicionar branch"
            emptyContext={`de ${name}`}
            editor={({ draft, setDraft, sending, invalid, describedBy }) => (
              <Field
                label={`Branch de ${name}`}
                hint={BRANCH_HINT}
                mono
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                readOnly={sending}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
              />
            )}
          />
          {branch && editing !== 'branch' && <OriginTag origin={origin} />}
          {detected && showDetected && (
            <div className="mt-1.5 flex flex-col items-start gap-1 border-l-2 border-line-strong pt-1.5 pl-2">
              <span className="text-xs text-fg-muted">
                Detectado ·{' '}
                <time dateTime={detected.deployedAt} title={detectedTitle}>
                  {detectedAgo}
                </time>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono">{detected.branch}</span>
                <OriginTag origin={detected.origin} />
              </div>
              <RestoreButton environment={environment} service={service} onChanged={onChanged} />
            </div>
          )}
        </div>
      </td>
      <td
        className={cn(CELL, 'text-fg-muted')}
        colSpan={editing === 'deployedAt' ? span : 1}
        hidden={editing === 'branch'}
      >
        {/* Sem branch não há deploy a datar. Aberto, o editor fica mesmo que outro apague a branch. */}
        {branch || editing === 'deployedAt' ? (
          <InlineField<string | null>
            key={environment.id}
            field={{ kind: 'deployedAt', serviceId }}
            label={`data de deploy de ${name}`}
            value={deployedAt}
            compact
            onEditingChange={editDeploy}
            describe={describeDate}
            display={
              deployedAt ? (
                <time dateTime={deployedAt} title={deployTitle}>
                  {deployAgo}
                </time>
              ) : null
            }
            emptyLabel="Adicionar data"
            emptyContext={`de deploy de ${name}`}
            editor={({ draft, setDraft, sending, invalid, describedBy }) => (
              <Field
                label={`Deploy de ${name} (horário local)`}
                type="datetime-local"
                mono
                value={toLocalInput(draft)}
                onChange={(event) => setDraft(fromLocalInput(event.target.value))}
                readOnly={sending}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
              />
            )}
          />
        ) : (
          <NotInformed />
        )}
      </td>
      {checked && (
        <td className={CELL} hidden={editing !== null}>
          {branch ? (
            <span
              title={state}
              className={cn(
                'flex items-center gap-1.5',
                diverges ? 'text-bloqueado' : 'text-livre',
              )}
            >
              <StateIcon aria-hidden="true" size={15} strokeWidth={1.8} className="shrink-0" />
              <span className={STATE_TEXT}>{state}</span>
            </span>
          ) : (
            <>
              <span aria-hidden="true" className="lg:hidden">
                —
              </span>
              <span className={cn(STATE_TEXT, 'text-fg-muted')}>Sem branch</span>
            </>
          )}
        </td>
      )}
    </tr>
  );
};
