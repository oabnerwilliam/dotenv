import { devDetectadoDiverge, type EnvironmentView } from '@env/shared';
import { Avatar } from '../../components/ui/Avatar';
import { NotInformed } from '../../components/ui/NotInformed';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { RestoreDevButton } from '../actions/RestoreButton';
import { DrawerSection } from './DrawerSection';
import { OriginTag } from './OriginTag';

type PeopleSectionProps = {
  environment: EnvironmentView;
  /** O ambiente mudou enquanto a pessoa decidia (o "Restaurar" do Dev foi recusado). */
  onChanged: () => void;
};

/** Dev e QA aparecem sempre, preenchidos ou não. */
export function PeopleSection({ environment, onChanged }: PeopleSectionProps) {
  const people = [
    { role: 'Dev', person: environment.dev },
    { role: 'QA', person: environment.qa },
  ];
  const { devDetected } = environment;
  const showDetected =
    devDetected !== null &&
    devDetectadoDiverge(
      environment.dev?.name ?? null,
      environment.dev?.origin ?? 'manual',
      devDetected,
    );
  // "Restaurar" deu certo e o botão sumiu com o foco nele: o foco vai ao nome do Dev.
  const rescue = useRescueFocus((lost) =>
    lost.getAttribute('data-restore') === 'dev'
      ? document.querySelector<HTMLElement>('[data-person="Dev"]')
      : null,
  );

  return (
    <DrawerSection title="Pessoas">
      <ul className="flex flex-col gap-4" {...rescue}>
        {people.map(({ role, person }) => (
          <li key={role} className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
            {person ? (
              <Avatar name={person.name} status={environment.status} size={44} />
            ) : (
              <span
                aria-hidden="true"
                className="size-11 shrink-0 rounded-sm border border-dashed border-line-strong"
              />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] text-fg-muted">{role}</span>
              <span
                // Focável só por código: é para onde o foco volta depois de "Restaurar".
                tabIndex={-1}
                data-person={role}
                className="text-[17px] wrap-anywhere"
              >
                {person ? person.name : <NotInformed />}
              </span>
            </span>
            {person && <OriginTag origin={person.origin} />}
            {role === 'Dev' && showDetected && (
              <div className="flex basis-full flex-col items-start gap-1 border-l-2 border-line-strong pt-1 pl-2">
                <span className="text-xs text-fg-muted">Responsável do ticket</span>
                <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className="wrap-anywhere">{devDetected}</span>
                  <OriginTag origin="tracker" />
                </div>
                <RestoreDevButton environment={environment} onChanged={onChanged} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </DrawerSection>
  );
}
