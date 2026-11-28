import { useEffect, useRef } from 'react';
import { PageHeader } from '../../app/layout/PageHeader';
import { useMember } from '../../lib/auth';
import { InviteForm } from './InviteForm';
import { InviteList } from './InviteList';
import { MemberList } from './MemberList';
import { MembersError, MembersLoading, MembersStale } from './MembersStates';
import { Panel } from './Panel';
import { useMembers } from './useMembers';

/** Membros e convites. Esconder as ações é só aparência: quem recusa é a API. */
export function MembersPage() {
  const member = useMember();
  const query = useMembers();
  const peopleHeading = useRef<HTMLHeadingElement>(null);
  const invitesHeading = useRef<HTMLHeadingElement>(null);
  const canManage = member?.role === 'admin';

  // Quem deixa de ser admin vê o formulário sumir. Se o foco estava nele, vai para a lista.
  const couldManage = useRef(canManage);
  useEffect(() => {
    const lostRole = couldManage.current && !canManage;
    couldManage.current = canManage;
    if (lostRole && document.activeElement === document.body) peopleHeading.current?.focus();
  }, [canManage]);

  if (!member) return null;

  const { data } = query;
  const retry = { retrying: query.isFetching, onRetry: () => void query.refetch() };

  return (
    <>
      <PageHeader path="~/equipe/membros" title="Membros" />
      {data && query.isError && <MembersStale {...retry} />}
      {!data && query.failedToLoad && <MembersError {...retry} />}
      {!data && !query.failedToLoad && <MembersLoading />}
      {data && (
        <>
          {canManage ? (
            <Panel title="Convidar pessoa">{() => <InviteForm />}</Panel>
          ) : (
            <p className="text-[13.5px] text-fg-muted">
              Só admins convidam pessoas, removem membros e mudam papéis.
            </p>
          )}
          <MemberList members={data.members} selfId={member.user.id} headingRef={peopleHeading} />
          <InviteList invites={data.invites} headingRef={invitesHeading} />
        </>
      )}
    </>
  );
}
