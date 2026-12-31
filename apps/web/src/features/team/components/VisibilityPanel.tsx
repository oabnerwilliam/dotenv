import { Banner } from '../../../components/ui/Banner';
import { Panel } from '../../../components/ui/Panel';
import { Switch } from '../../../components/ui/Switch';
import { useVisibilityPanel } from '../hooks/useVisibilityPanel';

/**
 * "Aparecer na busca": quem não tem equipe acha esta pela busca e pode pedir para entrar. Só admin
 * muda; o membro vê o valor e o motivo, e a API recusa de qualquer jeito.
 */
export const VisibilityPanel = () => {
  const { member, isAdmin, discoverable, saving, failure, change, hintId } = useVisibilityPanel();
  if (!member) return null;

  return (
    <Panel title="Aparecer na busca">
      {() => (
        <>
          <p className="text-sm leading-normal text-fg-soft">
            Com a opção ligada, quem não tem equipe acha a equipe pelo nome e pode pedir para
            entrar. A busca mostra só o nome e o endereço.
          </p>
          <Switch
            label={discoverable ? 'Aparece na busca' : 'Oculta da busca'}
            checked={discoverable}
            readOnly={!isAdmin || saving}
            describedBy={hintId}
            onCheckedChange={change}
          />
          <p id={hintId} className="text-[13px] leading-normal text-fg-muted">
            {isAdmin
              ? 'Pedidos que já esperam continuam valendo se você ocultar a equipe.'
              : 'Só admins mudam esta opção.'}
          </p>
          {failure && (
            <Banner status="bloqueado" title="Não foi possível mudar a opção">
              {failure.message}
            </Banner>
          )}
        </>
      )}
    </Panel>
  );
};
