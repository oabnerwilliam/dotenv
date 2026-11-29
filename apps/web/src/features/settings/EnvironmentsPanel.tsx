import { useRef } from 'react';
import { Panel } from '../../components/ui/Panel';
import { PanelStates } from './SettingsStates';
import { useEnvironments } from './useEnvironments';

export function EnvironmentsPanel() {
  const query = useEnvironments();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <Panel title="Ambientes" headingRef={heading}>
      {() => <PanelStates query={query} subject="os ambientes" skeleton="rows" heading={heading} />}
    </Panel>
  );
}
