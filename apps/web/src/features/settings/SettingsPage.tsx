import { PageHeader } from '../../app/layout/PageHeader';
import { ProjectPanel } from '../projects/ProjectPanel';
import { useProject } from '../projects/ProjectScope';
import { PipelineNoticePanel } from '../pipeline-notice/PipelineNoticePanel';
import { EnvironmentsPanel } from './EnvironmentsPanel';
import { RulesPanel } from './RulesPanel';
import { ServicesPanel } from './ServicesPanel';

export function SettingsPage() {
  const { slug } = useProject();

  return (
    <>
      <PageHeader path={`~/projetos/${slug}/configuracoes`} title="Configurações" />
      <ProjectPanel />
      <EnvironmentsPanel />
      <ServicesPanel />
      <RulesPanel />
      <PipelineNoticePanel />
    </>
  );
}
