import { useId } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Panel } from '../../components/ui/Panel';
import { Switch } from '../../components/ui/Switch';
import { useMember } from '../../lib/auth';
import { displayError } from '../../lib/mutations';
import { useSetDiscoverable } from './useTeamMutations';

/**
 * "Aparecer na busca": quem não tem equipe acha esta pela busca e pode pedir para entrar. Só admin
 * muda; o membro vê o valor e o motivo, e a API recusa de qualquer jeito.
 */
export function VisibilityPanel() {
  const member = useMember();
  const save = useSetDiscoverable();
  const hintId = useId();
  if (!member) return null;

  const isAdmin = member.role === 'admin';
  // Enquanto grava, a chave já mostra o valor pedido; se falhar, volta ao que a API tinha.
  const discoverable = save.isPending ? save.variables : member.team.discoverable;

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
            readOnly={!isAdmin || save.isPending}
            describedBy={hintId}
            onCheckedChange={(next) => save.mutate(next)}
          />
          <p id={hintId} className="text-[13px] leading-normal text-fg-muted">
            {isAdmin
              ? 'Pedidos que já esperam continuam valendo se você ocultar a equipe.'
              : 'Só admins mudam esta opção.'}
          </p>
          {save.error && (
            <Banner status="bloqueado" title="Não foi possível mudar a opção">
              {displayError(save.error).message}
            </Banner>
          )}
        </>
      )}
    </Panel>
  );
}
