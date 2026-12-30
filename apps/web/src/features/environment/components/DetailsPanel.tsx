// A caixa "Detalhes" da lateral do modal: quem está no ambiente e as datas.
import { PersonField } from '../../../components/env/PersonField';
import { RestoreDevButton } from '../../actions/components/RestoreDevButton';
import { useDetailsPanel } from '../hooks/useDetailsPanel';
import type { EnvironmentSectionProps } from '../utils/types';
import { DetailsRow } from './DetailsRow';
import { InlineField } from './inline/InlineField';
import { OriginTag } from './OriginTag';
import { PersonValue } from './PersonValue';

/** Dev e QA aparecem sempre, preenchidos ou não; reserva e bloqueio, só quando existem. */
export const DetailsPanel = ({ environment, onChanged }: EnvironmentSectionProps) => {
  const { status, devDetected, reservation, block, lastDeployAt } = environment;
  const {
    headingId,
    rescue,
    people,
    memberNames,
    showDetected,
    expires,
    forecast,
    since,
    lastDeployTitle,
    lastDeployAgo,
  } = useDetailsPanel(environment);

  return (
    <section aria-labelledby={headingId} className="rounded-md border border-line bg-surface">
      <h3 id={headingId} className="border-b border-line px-4 py-3 text-sm font-semibold">
        Detalhes
      </h3>
      <dl className="px-4" {...rescue}>
        {people.map(({ role, kind, who }) => (
          <DetailsRow
            key={role}
            label={role}
            origin={who?.origin}
            value={
              // Focável só por código: é para onde o foco volta depois de "Restaurar".
              <div tabIndex={-1} data-person={role} className="flex min-w-0 grow">
                <InlineField<string>
                  key={environment.id}
                  field={{ kind }}
                  label={role}
                  value={who?.name ?? ''}
                  display={who ? <PersonValue name={who.name} status={status} /> : null}
                  emptyLabel={`Adicionar ${role}`}
                  describe={(name) => name}
                  editor={({ draft, seen, setDraft, pick, sending, invalid, describedBy }) => (
                    <PersonField
                      label={role}
                      hideLabel
                      name={kind}
                      value={draft}
                      unfilteredValue={seen}
                      onChange={setDraft}
                      onPick={pick}
                      suggestions={memberNames}
                      readOnly={sending}
                      invalid={invalid}
                      describedBy={describedBy}
                    />
                  )}
                />
              </div>
            }
          >
            {role === 'Dev' && showDetected && (
              <dd className="col-span-full flex flex-col items-start gap-1 border-l-2 border-line-strong pt-1 pl-2">
                <span className="text-xs text-fg-muted">Responsável do ticket</span>
                <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className="wrap-anywhere">{devDetected}</span>
                  <OriginTag origin="tracker" />
                </div>
                <RestoreDevButton environment={environment} onChanged={onChanged} />
              </dd>
            )}
          </DetailsRow>
        ))}
        {/* Reserva e bloqueio só são feitos por pessoas, aqui no app. */}
        {reservation && (
          <>
            <DetailsRow
              label="Reservado por"
              value={
                <PersonValue
                  name={reservation.by.name}
                  avatarUrl={reservation.by.avatarUrl}
                  status={status}
                />
              }
              origin="manual"
            />
            <DetailsRow label="Expira" value={expires} origin="manual" />
          </>
        )}
        {block && (
          <>
            <DetailsRow
              label="Bloqueado por"
              value={
                <PersonValue name={block.by.name} avatarUrl={block.by.avatarUrl} status={status} />
              }
              origin="manual"
            />
            <DetailsRow label="Previsão" value={forecast} origin="manual" />
          </>
        )}
        <DetailsRow label="Desde" value={since} />
        <DetailsRow
          label="Último deploy"
          value={
            lastDeployAt && (
              <time dateTime={lastDeployAt} title={lastDeployTitle}>
                {lastDeployAgo}
              </time>
            )
          }
        />
      </dl>
    </section>
  );
};
