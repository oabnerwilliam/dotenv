// A caixa "Detalhes" da lateral do modal: quem está no ambiente e as datas.
import { devDetectadoDiverge, type EnvironmentView, type Origin } from '@env/shared';
import { useId, type ReactNode } from 'react';
import { PersonField } from '../../components/env/PersonField';
import { Avatar } from '../../components/ui/Avatar';
import { NotInformed } from '../../components/ui/NotInformed';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { RestoreDevButton } from '../actions/components/RestoreDevButton';
import { useMembers } from '../members/useMembers';
import { InlineField } from './inline/InlineField';
import { OriginTag } from './OriginTag';

type RowProps = {
  label: string;
  /** Sem valor, o dado não foi informado e não tem origem. */
  value: ReactNode;
  /** As datas que o próprio app registra não têm origem. */
  origin?: Origin;
  /** Um segundo `dd`, abaixo do valor. */
  children?: ReactNode;
};

function Row({ label, value, origin, children }: RowProps) {
  return (
    // Com o editor aberto, o nome fica em cima e o campo ocupa a largura toda.
    <div className="group/row grid min-h-13 grid-cols-[96px_minmax(0,1fr)] content-center items-center gap-x-2.5 gap-y-1.5 border-t border-line-subtle py-1.5 first:border-t-0 has-[[data-inline-editor]]:grid-cols-1 has-[[data-inline-editor]]:py-3">
      <dt className="text-[13px] text-fg-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2.5 text-sm wrap-anywhere">
        {value ? (
          <>
            {value}
            {origin && (
              // A origem é do valor gravado: some enquanto se escreve outro.
              <span className="ml-auto group-has-[[data-inline-editor]]/row:hidden">
                <OriginTag origin={origin} />
              </span>
            )}
          </>
        ) : (
          <NotInformed />
        )}
      </dd>
      {children}
    </div>
  );
}

type DetailsPanelProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia (o "Restaurar" do Dev foi recusado). */
  onChanged: () => void;
};

/** Dev e QA aparecem sempre, preenchidos ou não; reserva e bloqueio, só quando existem. */
export function DetailsPanel({ environment, onChanged }: DetailsPanelProps) {
  const { status, dev, qa, devDetected, reservation, block, statusSince, lastDeployAt } =
    environment;
  const headingId = useId();
  const now = new Date();
  const when = (date: string) => dataHora(new Date(date), now);
  const showDetected =
    devDetected !== null &&
    devDetectadoDiverge(dev?.name ?? null, dev?.origin ?? 'manual', devDetected);
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do Dev.
  const rescue = useRescueFocus((lost) =>
    lost.getAttribute('data-restore') === 'dev'
      ? document.querySelector<HTMLElement>('[data-person="Dev"]')
      : null,
  );

  const members = useMembers();
  const memberNames = members.data?.members.map((member) => member.name) ?? [];

  const person = (name: string, avatarUrl?: string | null) => (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} src={avatarUrl ?? undefined} status={status} />
      <span className="min-w-0">{name}</span>
    </span>
  );

  return (
    <section aria-labelledby={headingId} className="rounded-md border border-line bg-surface">
      <h3 id={headingId} className="border-b border-line px-4 py-3 text-sm font-semibold">
        Detalhes
      </h3>
      <dl className="px-4" {...rescue}>
        {(
          [
            { role: 'Dev', kind: 'dev', who: dev },
            { role: 'QA', kind: 'qa', who: qa },
          ] as const
        ).map(({ role, kind, who }) => (
          <Row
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
                  display={who ? person(who.name) : null}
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
          </Row>
        ))}
        {/* Reserva e bloqueio só são feitos por pessoas, aqui no app. */}
        {reservation && (
          <>
            <Row
              label="Reservado por"
              value={person(reservation.by.name, reservation.by.avatarUrl)}
              origin="manual"
            />
            <Row
              label="Expira"
              value={reservation.expiresAt ? when(reservation.expiresAt) : 'até liberar'}
              origin="manual"
            />
          </>
        )}
        {block && (
          <>
            <Row
              label="Bloqueado por"
              value={person(block.by.name, block.by.avatarUrl)}
              origin="manual"
            />
            <Row label="Previsão" value={block.forecast && when(block.forecast)} origin="manual" />
          </>
        )}
        <Row label="Desde" value={when(statusSince)} />
        <Row
          label="Último deploy"
          value={
            lastDeployAt && (
              <time dateTime={lastDeployAt} title={when(lastDeployAt)}>
                {tempoRelativo(new Date(lastDeployAt), now)}
              </time>
            )
          }
        />
      </dl>
    </section>
  );
}
