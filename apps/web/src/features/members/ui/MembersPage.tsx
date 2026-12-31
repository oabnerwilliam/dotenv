import { PageHeader } from '../../../app/layout/PageHeader';
import { Banner } from '../../../components/ui/Banner';
import { Panel } from '../../../components/ui/Panel';
import { RetryButton } from '../../../components/ui/RetryButton';
import { ApproveRequestModal } from '../components/ApproveRequestModal';
import { CancelInviteModal } from '../components/CancelInviteModal';
import { ChangeRoleModal } from '../components/ChangeRoleModal';
import { InviteForm } from '../components/InviteForm';
import { InviteList } from '../components/InviteList';
import { JoinRequestList } from '../components/JoinRequestList';
import { MemberList } from '../components/MemberList';
import { MembersError } from '../components/MembersError';
import { MembersLoading } from '../components/MembersLoading';
import { MembersStale } from '../components/MembersStale';
import { RejectRequestModal } from '../components/RejectRequestModal';
import { RemoveMemberModal } from '../components/RemoveMemberModal';
import { useMembersPage } from '../hooks/useMembersPage';

/** Membros, pedidos de entrada e convites. Esconder as ações é só aparência: quem recusa é a API. */
export const MembersPage = () => {
  const {
    member,
    data,
    stale,
    failedToLoad,
    loading,
    retry,
    rescueRetry,
    canManage,
    requests,
    requestsFailed,
    retryingRequests,
    retryRequests,
    peopleHeading,
    invitesHeading,
    requestsHeading,
    memberActions,
    onCancelInvite,
    confirmation,
    self,
    close,
    openApprove,
    openReject,
  } = useMembersPage();

  if (!member) return null;

  return (
    <>
      <PageHeader path="~/equipe/membros" title="Membros" />
      {/* `contents`: a caixa só observa o foco, sem entrar no layout. */}
      <div {...rescueRetry} className="contents">
        {stale && <MembersStale {...retry} />}
        {failedToLoad && <MembersError {...retry} />}
      </div>
      {loading && <MembersLoading />}
      {data && (
        <>
          {canManage && requests && (
            <JoinRequestList
              requests={requests}
              headingRef={requestsHeading}
              onApprove={openApprove}
              onReject={openReject}
            />
          )}
          {canManage && requestsFailed && (
            <Banner
              status="bloqueado"
              title="Não foi possível carregar os pedidos de entrada"
              actions={<RetryButton retrying={retryingRequests} onRetry={retryRequests} />}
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
            actions={memberActions}
          />
          <InviteList
            invites={data.invites}
            headingRef={invitesHeading}
            onCancel={onCancelInvite}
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
          self={self}
          teamName={member.team.name}
          sectionHeading={peopleHeading}
          onClose={close}
        />
      )}
      {confirmation?.kind === 'role' && (
        <ChangeRoleModal
          member={confirmation.member}
          self={self}
          sectionHeading={peopleHeading}
          onClose={close}
        />
      )}
    </>
  );
};
