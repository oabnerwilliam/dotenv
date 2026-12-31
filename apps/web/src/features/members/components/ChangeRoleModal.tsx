import { ConfirmModal, Facts, Question, Warning } from '../../../components/ui/ConfirmModal';
import { TERMO_EQUIPE } from '../../../lib/termos';
import { useChangeRoleModal } from '../hooks/useChangeRoleModal';
import type { ChangeRoleModalProps } from '../utils/types';

export const ChangeRoleModal = ({
  member,
  self,
  sectionHeading,
  onClose,
}: ChangeRoleModalProps) => {
  const { close, change, role, label, run } = useChangeRoleModal({ member, self, onClose });

  return (
    <ConfirmModal
      title={label}
      action={{ label, variant: 'accent', run }}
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
};
