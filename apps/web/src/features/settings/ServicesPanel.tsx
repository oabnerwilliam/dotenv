import { useRef } from 'react';
import { Panel } from '../../components/ui/Panel';
import { PanelStates } from './SettingsStates';
import { useServices } from './useServices';

export function ServicesPanel() {
  const query = useServices();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <Panel title="Serviços" headingRef={heading}>
      {() => <PanelStates query={query} subject="os serviços" skeleton="rows" heading={heading} />}
    </Panel>
  );
}
