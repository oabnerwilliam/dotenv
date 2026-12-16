import type { JoinRequest, Member, PendingInvite } from '@env/shared';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '../../app/layout/PageHeader';
import { Banner } from '../../components/ui/Banner';
import { RetryButton } from '../../components/ui/RetryButton';
import { useMember } from '../../lib/auth';
import { useRescueFocus } from '../../lib/useRescueFocus';
import { useJoinRequests } from '../join/useJoinRequests';
import { ApproveRequestModal } from './ApproveRequestModal';
import { CancelInviteModal } from './CancelInviteModal';
import { ChangeRoleModal } from './ChangeRoleModal';
import { InviteForm } from './InviteForm';
import { InviteList } from './InviteList';
import { JoinRequestList } from './JoinRequestList';
import { MemberList } from './MemberList';
import { MembersError, MembersLoading, MembersStale } from './MembersStates';
import { Panel } from '../../components/ui/Panel';
import { RejectRequestModal } from './RejectRequestModal';
import { RemoveMemberModal } from './RemoveMemberModal';
import { useMembers } from './useMembers';

/** A confirmação aberta, com o alvo como estava no momento do clique. */
type Confirmation =
  | { kind: 'cancel'; invite: PendingInvite }
  | { kind: 'remove' | 'role'; member: Member }
  | { kind: 'approve' | 'reject'; request: JoinRequest };

/** Membros, pedidos de entrada e convites. Esconder as ações é só aparência: quem recusa é a API. */
export function MembersPage() {
  const member = useMember();
  const query = useMembers();
  const requests = useJoinRequests();
  const peopleHeading = useRef<HTMLHeadingElement>(null);
  const invitesHeading = useRef<HTMLHeadingElement>(null);
  const requestsHeading = useRef<HTMLHeadingElement>(null);
  // O estado fica na página: o modal continua aberto mesmo quando a linha de origem some.
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const close = () => setConfirmation(null);
  const canManage = member?.role === 'admin';
  // Quem deixa de ser admin perde o modal, e ele não volta se o papel voltar.
  if (!canManage && confirmation) close();

  // Quem deixa de ser admin vê o formulário sumir. Se o foco estava nele, vai para a lista.
  const couldManage = useRef(canManage);
  useEffect(() => {
    const lostRole = couldManage.current && !canManage;
    couldManage.current = canManage;
    if (lostRole && document.activeElement === document.body) peopleHeading.current?.focus();
  }, [canManage]);

  // A nova tentativa deu certo e a faixa sumiu com o foco nela: ele vai para a lista.
  const rescueRetry = useRescueFocus(() => peopleHeading.current);

  if (!member) return null;

  const { data } = query;
  const retry = { retrying: query.isFetching, onRetry: () => void query.refetch() };
  const isSelf = (target: Member) => target.userId === member.user.id;

  return (
    <>
      <PageHeader path="~/equipe/membros" title="Membros" />
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {data && query.isError && <MembersStale {...retry} />}
        {!data && query.failedToLoad && <MembersError {...retry} />}
      </div>
      {!data && !query.failedToLoad && <MembersLoading />}
      {data && (
        <>
          {canManage && requests.data && (
            <JoinRequestList
              requests={requests.data}
              headingRef={requestsHeading}
              onApprove={(request) => setConfirmation({ kind: 'approve', request })}
              onReject={(request) => setConfirmation({ kind: 'reject', request })}
            />
          )}
          {canManage && !requests.data && requests.failedToLoad && (
            <Banner
              status="bloqueado"
              title="Não foi possível carregar os pedidos de entrada"
              actions={
                <RetryButton
                  retrying={requests.isFetching}
                  onRetry={() => void requests.refetch()}
                />
              }
            >
              Confira a conexão e tente de novo.
            </Banner>
          )}
          {canManage ? (
            <Panel title="Convidar pessoa">{() => <InviteForm />}</Panel>
          ) : (
            <p className="text-[13.5px] text-fg-muted">
              Só admins convidam pessoas, removem membros e mudam papéis.
            </p>
          )}
          <MemberList
            members={data.members}
            selfId={member.user.id}
            headingRef={peopleHeading}
            actions={
              canManage
                ? {
                    onChangeRole: (target) => setConfirmation({ kind: 'role', member: target }),
                    onRemove: (target) => setConfirmation({ kind: 'remove', member: target }),
                  }
                : undefined
            }
          />
          <InviteList
            invites={data.invites}
            headingRef={invitesHeading}
            onCancel={
              canManage ? (invite) => setConfirmation({ kind: 'cancel', invite }) : undefined
            }
          />
        </>
      )}
      {confirmation?.kind === 'approve' && (
        <ApproveRequestModal
          request={confirmation.request}
          sectionHeading={requestsHeading}
          onClose={close}
        />
      )}
      {confirmation?.kind === 'reject' && (
        <RejectRequestModal
          request={confirmation.request}
          sectionHeading={requestsHeading}
          onClose={close}
        />
      )}
      {confirmation?.kind === 'cancel' && (
        <CancelInviteModal
          invite={confirmation.invite}
          sectionHeading={invitesHeading}
          onClose={close}
        />
      )}
      {confirmation?.kind === 'remove' && (
        <RemoveMemberModal
          member={confirmation.member}
          self={isSelf(confirmation.member)}
          teamName={member.team.name}
          sectionHeading={peopleHeading}
          onClose={close}
        />
      )}
      {confirmation?.kind === 'role' && (
        <ChangeRoleModal
          member={confirmation.member}
          self={isSelf(confirmation.member)}
          sectionHeading={peopleHeading}
          onClose={close}
        />
      )}
    </>
  );
}
