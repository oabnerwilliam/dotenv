// A caixa "Detalhes" da lateral do modal: quem está no ambiente e as datas.
import { devDetectadoDiverge, type EnvironmentView, type Origin } from '@env/shared';
import { useId, type ReactNode } from 'react';
import { Avatar } from '../../components/ui/Avatar';
import { NotInformed } from '../../components/ui/NotInformed';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { RestoreDevButton } from '../actions/RestoreButton';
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
    <div className="grid min-h-13 grid-cols-[96px_minmax(0,1fr)] content-center items-center gap-x-2.5 gap-y-1.5 border-t border-line-subtle py-1.5 first:border-t-0">
      <dt className="text-[13px] text-fg-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2.5 text-sm wrap-anywhere">
        {value ? (
          <>
            {value}
            {origin && (
              <span className="ml-auto">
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
        {[
          { role: 'Dev', who: dev },
          { role: 'QA', who: qa },
        ].map(({ role, who }) => (
          <Row
            key={role}
            label={role}
            origin={who?.origin}
            value={
              // Focável só por código: é para onde o foco volta depois de "Restaurar".
              <span tabIndex={-1} data-person={role} className="min-w-0">
                {who ? person(who.name) : <NotInformed />}
              </span>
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
