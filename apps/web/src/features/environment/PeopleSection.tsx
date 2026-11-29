import type { EnvironmentView } from '@env/shared';
import { Avatar } from '../../components/ui/Avatar';
import { NotInformed } from '../../components/ui/NotInformed';
import { DrawerSection } from './DrawerSection';
import { OriginTag } from './OriginTag';

/** Dev e QA aparecem sempre, preenchidos ou não. */
export function PeopleSection({ environment }: { environment: EnvironmentView }) {
  const people = [
    { role: 'Dev', person: environment.dev },
    { role: 'QA', person: environment.qa },
  ];

  return (
    <DrawerSection title="Pessoas">
      <ul className="flex flex-col gap-4">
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
              <span className="text-[17px] wrap-anywhere">
                {person ? person.name : <NotInformed />}
              </span>
            </span>
            {person && <OriginTag origin={person.origin} />}
          </li>
        ))}
      </ul>
    </DrawerSection>
  );
}
