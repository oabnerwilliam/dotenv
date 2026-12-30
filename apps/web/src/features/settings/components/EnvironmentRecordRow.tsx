import { ENV_TYPE_LABEL } from '@env/shared';
import { Archive } from 'lucide-react';
import { EnvName } from '../../../components/env/EnvName';
import { Button } from '../../../components/ui/Button';
import { Tag } from '../../../components/ui/Tag';
import { ENVIRONMENT_COLUMNS, ROW_CLASS } from '../utils/constants';
import type { EnvironmentRecordRowProps } from '../utils/types';
import { OptionalData } from './OptionalData';
import { Values } from './Values';

export const EnvironmentRecordRow = ({
  environment,
  onEdit,
  onArchive,
}: EnvironmentRecordRowProps) => {
  const { name, type, pipelineEnvironment } = environment;

  return (
    <li data-fall="" className={`${ROW_CLASS} ${ENVIRONMENT_COLUMNS}`}>
      <div className="w-full min-w-0 text-sm wrap-anywhere">
        <EnvName name={name} size="inline" />
      </div>
      <Values
        contents="@2xl:contents"
        labelClass="@2xl:sr-only"
        items={[
          { label: 'Tipo', content: <Tag>{ENV_TYPE_LABEL[type]}</Tag> },
          { label: 'Ambiente no pipeline', content: <OptionalData value={pipelineEnvironment} /> },
        ]}
      />
      <div className="flex w-full flex-wrap gap-2 @2xl:justify-end">
        <Button
          variant="ghost"
          size="row"
          aria-label={`Editar ${name}`}
          className="flex-auto @2xl:flex-none"
          onClick={onEdit}
        >
          Editar
        </Button>
        <Button
          variant="orange"
          size="row"
          aria-label={`Arquivar ${name}`}
          className="flex-auto @2xl:flex-none"
          onClick={onArchive}
        >
          <Archive aria-hidden="true" size={16} strokeWidth={1.8} />
          Arquivar
        </Button>
      </div>
    </li>
  );
};
