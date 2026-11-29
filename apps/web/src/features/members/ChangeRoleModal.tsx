import type { Member } from '@env/shared';
import type { RefObject } from 'react';
import { TERMO_EQUIPE } from '../../lib/termos';
import { ConfirmModal, Facts, Question, Warning } from '../../components/ui/ConfirmModal';
import { nextRole, roleActionLabel } from './roles';
import { useChangeRole } from './useMemberMutations';
import { useModalClose } from '../../components/ui/useModalClose';

type ChangeRoleModalProps = {
  /** A pessoa como estava na abertura: o papel novo é o contrário do que ela tinha. */
  member: Member;
  /** A própria pessoa está se rebaixando. */
  self: boolean;
  sectionHeading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
};

export function ChangeRoleModal({ member, self, sectionHeading, onClose }: ChangeRoleModalProps) {
  const close = useModalClose(onClose);
  // O botão continua na linha com o rótulo novo, a não ser que a pessoa perca as próprias ações.
  const change = useChangeRole(member.id, self, () => close.succeed(self));
  const role = nextRole(member.role);
  const label = roleActionLabel(member.role);

  return (
    <ConfirmModal
      title={label}
      action={{ label, variant: 'accent', run: (options) => change.mutate(role, options) }}
      request={change}
      sendingText="Mudando o papel…"
      errorTitle="Não foi possível mudar o papel"
      close={close}
      sectionHeading={sectionHeading}
    >
      {self ? (
        <>
          <Question>
            Mudar <strong>o seu próprio papel</strong> ({member.email}) para membro?
          </Question>
          <Warning>
            Você perde agora as ações de admin e não consegue desfazer sozinho. Outro admin precisa
            tornar você admin de novo.
          </Warning>
        </>
      ) : (
        <>
          <Question>
            Tornar <strong>{member.name}</strong> ({member.email}){' '}
            {role === 'admin' ? 'admin' : 'membro'} da {TERMO_EQUIPE}?
          </Question>
          <Facts
            items={
              role === 'admin'
                ? ['Admins convidam pessoas, cancelam convites, removem membros e mudam papéis.']
                : [
                    'A pessoa deixa de convidar, cancelar convites, remover membros e mudar papéis.',
                    'Ela continua com acesso aos projetos.',
                  ]
            }
          />
        </>
      )}
    </ConfirmModal>
  );
}
