import type { Member } from '@env/shared';
import { UserMinus } from 'lucide-react';
import type { RefObject } from 'react';
import { TERMO_EQUIPE } from '../../lib/termos';
import { ConfirmModal, Facts, Question, Warning } from '../../components/ui/ConfirmModal';
import { useRemoveMember } from './useMemberMutations';
import { useModalClose } from '../../components/ui/useModalClose';

type RemoveMemberModalProps = {
  /** A pessoa como estava na abertura. */
  member: Member;
  /** A própria pessoa está saindo. */
  self: boolean;
  teamName: string;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function RemoveMemberModal({
  member,
  self,
  teamName,
  sectionHeading,
  onClose,
}: RemoveMemberModalProps) {
  const close = useModalClose(onClose);
  const remove = useRemoveMember(member.id, self, () => close.succeed(true));

  return (
    <ConfirmModal
      title={self ? 'Remover seu acesso' : 'Remover membro'}
      action={{
        label: self ? 'Remover meu acesso' : 'Remover membro',
        variant: 'orange',
        icon: <UserMinus aria-hidden="true" size={16} strokeWidth={1.8} />,
        run: (options) => remove.mutate(undefined, options),
      }}
      request={remove}
      sendingText={self ? 'Removendo seu acesso…' : 'Removendo o membro…'}
      errorTitle={
        self ? 'Não foi possível remover seu acesso' : 'Não foi possível remover o membro'
      }
      close={close}
      sectionHeading={sectionHeading}
    >
      {self ? (
        <>
          <Question>
            Remover <strong>o seu próprio acesso</strong> ({member.email}) à {TERMO_EQUIPE}{' '}
            {teamName}?
          </Question>
          <Warning>
            Você perde o acesso agora. Para voltar, um admin precisa convidar você de novo.
          </Warning>
        </>
      ) : (
        <>
          <Question>
            Remover <strong>{member.name}</strong> ({member.email}) da {TERMO_EQUIPE}?
          </Question>
          <Facts
            items={[
              'A pessoa perde o acesso na próxima ação no app.',
              'Um convite pendente para este e-mail também é cancelado.',
              'Para voltar, ela precisa de um novo convite.',
            ]}
          />
        </>
      )}
    </ConfirmModal>
  );
}
