import type { Members } from '@env/shared';
import { useMembers } from '../../members/hooks/useMembers';
import { count, countAdmins } from '../utils/functions';
import { SummaryPanel } from './SummaryPanel';

export const MembersSummary = () => (
  <SummaryPanel
    title="Membros"
    loadingText="Carregando membros"
    query={useMembers()}
    link={{ to: '/equipe/membros', label: 'Ver membros' }}
  >
    {({ members, invites }: Members) => (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-fg">
          {count(members.length, 'pessoa', 'pessoas')} ·{' '}
          {count(countAdmins(members), 'admin', 'admins')}
        </p>
        <p className="text-[13.5px] text-fg-muted">
          {invites.length === 0
            ? 'Nenhum convite pendente'
            : count(invites.length, 'convite pendente', 'convites pendentes')}
        </p>
      </div>
    )}
  </SummaryPanel>
);
