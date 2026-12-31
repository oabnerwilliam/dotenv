import { PageHeader } from '../../../app/layout/PageHeader';
import { useMember } from '../../../lib/auth';
import { ConnectionsSummary } from '../components/ConnectionsSummary';
import { LeaveTeamPanel } from '../components/LeaveTeamPanel';
import { MembersSummary } from '../components/MembersSummary';
import { VisibilityPanel } from '../components/VisibilityPanel';

/**
 * A página da equipe: o nome, o endereço e um resumo de Membros e Conexões, com atalhos, mais
 * a visibilidade na busca (só admin muda) e a saída da equipe.
 */
export const TeamOverviewPage = () => {
  const member = useMember();
  if (!member) return null;
  const { team } = member;

  return (
    <>
      <PageHeader path="~/equipe" title={team.name} />
      <dl className="flex flex-wrap gap-x-2 gap-y-1 text-[13px]">
        <dt className="text-fg-muted">Endereço</dt>
        <dd className="font-mono text-fg-soft">{team.slug}</dd>
      </dl>
      <div className="flex w-full max-w-[1000px] flex-col gap-5 md:grid md:grid-cols-2">
        <MembersSummary />
        <ConnectionsSummary />
        <VisibilityPanel />
        <LeaveTeamPanel />
      </div>
    </>
  );
};
