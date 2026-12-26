// O Dev que vem do responsável do ticket no gerenciador (fase 2, história 20). Regras puras que a
// consulta periódica e o "Restaurar" compartilham. O detectado é guardado à parte do Dev visível,
// como nos deploys; só o Dev em origem `tracker` o acompanha.
import { z } from 'zod';
import type { Change, Origin } from './events';

export interface DevState {
  name: string | null;
  origin: Origin;
  /** O responsável do ticket na última leitura; `null` sem ticket ligado ou sem responsável. */
  detected: string | null;
}

export interface DevApplication {
  state: DevState;
  changes: Change[];
}

function result(before: DevState, state: DevState): DevApplication {
  const changes: Change[] =
    before.name !== state.name ? [{ field: 'dev', from: before.name, to: state.name }] : [];
  return { state, changes };
}

/**
 * O que a consulta do ticket faz com o responsável (`assignee`, `null` se não há). O detectado
 * sempre o acompanha. O Dev visível o acompanha quando a origem é `tracker`, ou quando está vazio
 * (origem `manual`) e o responsável mudou desde o último detectado: quem apagou o Dev à mão não o
 * vê voltar sozinho. Dev manual preenchido nunca é tocado.
 *
 * `segue` é a opção "Dev acompanha o responsável do ticket" do projeto (história 26). Desligada, o
 * nome nunca muda: o Dev que vinha do ticket e passou a diferir vira `manual`, para a tela oferecer
 * "Restaurar".
 */
export function aplicarResponsavel(
  current: DevState,
  assignee: string | null,
  segue = true,
): DevApplication {
  if (!segue) {
    const drifted = current.origin === 'tracker' && current.name !== assignee;
    const origin = drifted ? 'manual' : current.origin;
    return result(current, { ...current, origin, detected: assignee });
  }
  const follows =
    current.origin === 'tracker' ||
    (current.origin === 'manual' && current.name === null && assignee !== current.detected);
  if (!follows) return result(current, { ...current, detected: assignee });
  return result(current, {
    name: assignee,
    // Sem responsável não há o que seguir: o Dev vazio volta a ser manual.
    origin: assignee ? 'tracker' : 'manual',
    detected: assignee,
  });
}

/** A tela mostra o detectado ao lado (com "Restaurar") só quando o Dev é manual e difere dele. */
export function devDetectadoDiverge(
  name: string | null,
  origin: Origin,
  detected: string | null,
): boolean {
  return origin === 'manual' && detected !== null && name !== detected;
}

/** "Restaurar": o Dev volta ao detectado e à origem tarefas. `null` se não há o que restaurar. */
export function restaurarDev(current: DevState): DevApplication | null {
  if (!devDetectadoDiverge(current.name, current.origin, current.detected)) return null;
  return result(current, { ...current, name: current.detected, origin: 'tracker' });
}

// Corpo de `POST environments/:env/dev/restore`: a `version` do ambiente que a pessoa viu.
export const restoreDevSchema = z.object({
  version: z.number({ error: 'Informe a versão.' }).int().min(0),
});

export type RestoreDevInput = z.infer<typeof restoreDevSchema>;
