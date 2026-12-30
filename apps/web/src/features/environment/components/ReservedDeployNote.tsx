// O aviso de deploy em ambiente reservado, no modal, com as duas respostas: "Está em uso" (a ação
// "Usar") e "Foi engano" (dispensa o aviso até o próximo deploy). Quem pode é quem pode usar.
import { canUse, RESERVED_DEPLOY_NOTICE } from '@env/shared';
import { TriangleAlert } from 'lucide-react';
import { useMember } from '../../../lib/auth';
import { UseButton } from '../../actions/components/UseButton';
import { memberMay } from '../utils/functions';
import type { EnvironmentSectionProps } from '../utils/types';
import { DismissDeployButton } from './DismissDeployButton';
import { Note } from './Note';

export const ReservedDeployNote = ({ environment, onChanged }: EnvironmentSectionProps) => {
  const member = useMember();
  const mayAnswer = memberMay(canUse, environment, member);

  return (
    <Note icon={TriangleAlert} title="Deploy em ambiente reservado">
      <p>{RESERVED_DEPLOY_NOTICE}</p>
      {mayAnswer && (
        <div className="mt-3 flex flex-wrap gap-3">
          <UseButton environment={environment} onChanged={onChanged} className="max-md:basis-full">
            Está em uso
          </UseButton>
          <DismissDeployButton environment={environment} onChanged={onChanged} />
        </div>
      )}
    </Note>
  );
};
