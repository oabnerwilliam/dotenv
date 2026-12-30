import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import type { EnvironmentNotFoundProps } from '../utils/types';

/** O endereço pedia um ambiente que não está no board. */
export const EnvironmentNotFound = ({ onDismiss }: EnvironmentNotFoundProps) => (
  <Banner
    status="bloqueado"
    title="Ambiente não encontrado"
    actions={
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        Fechar aviso
      </Button>
    }
  >
    O endereço pode estar errado, ou o ambiente foi arquivado.
  </Banner>
);
