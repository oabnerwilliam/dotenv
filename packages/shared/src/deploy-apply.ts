// Aplicar um deploy observado (aviso do pipeline ou leitura da plataforma) a um serviço de um
// ambiente (spec da fase 2, §5.4). Cada serviço guarda dois valores: o **visível** (o que a tela
// mostra, com a origem) e o **detectado** (o último deploy observado, guardado à parte).
//
// - Automático (origem `pipeline` ou `code`): cada deploy novo muda o visível.
// - Manual: o deploy só muda o detectado. Volta ao automático por "Restaurar" ou quando um deploy
//   traz a mesma branch que estava digitada. Um serviço vazio (sem branch e sem data) não tem nada
//   digitado a proteger e recebe o deploy.
import { z } from 'zod';
import type { Change, Origin } from './events';

/** As fontes de um deploy observado. */
export type DeploySource = 'pipeline' | 'code';

export interface DetectedDeploy {
  branch: string;
  deployedAt: string;
  commit: string | null;
  origin: DeploySource;
}

/** O que um serviço de um ambiente guarda sobre deploys. Datas em ISO. */
export interface DeployState {
  branch: string | null;
  deployedAt: string | null;
  origin: Origin;
  detected: DetectedDeploy | null;
}

export interface ObservedDeploy {
  branch: string;
  deployedAt: string;
  commit: string | null;
  source: DeploySource;
}

export interface DeployApplication {
  state: DeployState;
  /** As mudanças do visível (branch e data), para o histórico. Vazia se só o detectado mudou. */
  changes: Change[];
}

// Datas comparadas pelo instante, não pelo texto (`…Z` e `….000Z` são o mesmo momento).
const instant = (value: string | null): number | null => (value ? Date.parse(value) : null);
const iso = (value: string | null): string | null => (value ? new Date(value).toISOString() : null);

// O aviso pode trazer o commit abreviado; a plataforma devolve o inteiro.
const sameCommit = (a: string | null, b: string | null): boolean =>
  !!a && !!b && (a.startsWith(b) || b.startsWith(a));

// O deploy observado é mais novo que o detectado guardado? Só a hora decide; o mesmo commit é
// tratado antes (`aplicarObservacao`).
function newer(observed: ObservedDeploy, detected: DetectedDeploy | null): boolean {
  if (!detected) return true;
  return (instant(observed.deployedAt) ?? 0) > (instant(detected.deployedAt) ?? 0);
}

/**
 * Duas fontes (leitura da plataforma e aviso do pipeline) que trazem o mesmo commit na mesma branch
 * com horas a até esta distância contam como um deploy só. A leitura usa a hora do status de
 * sucesso; o aviso, a do recebimento (sem hora enviada, o minuto dele).
 */
export const SAME_DEPLOY_WINDOW_MS = 5 * 60 * 1000;

/** A maior branch que vira valor visível: a mesma que o formulário de edição aceita. */
export const APPLIED_BRANCH_MAX = 200;

// O que mudou no visível de um serviço: branch e depois data.
function visibleChanges(before: DeployState, after: DeployState, service: string): Change[] {
  const changes: Change[] = [];
  if (before.branch !== after.branch) {
    changes.push({ field: 'branch', service, from: before.branch, to: after.branch });
  }
  if (instant(before.deployedAt) !== instant(after.deployedAt)) {
    changes.push({
      field: 'deployedAt',
      service,
      from: iso(before.deployedAt),
      to: iso(after.deployedAt),
    });
  }
  return changes;
}

/** Aplica um deploy observado ao serviço `service` (o nome, para o histórico). */
export function aplicarObservacao(
  current: DeployState,
  observed: ObservedDeploy,
  service: string,
): DeployApplication {
  const unchanged = { state: current, changes: [] };
  // Uma branch maior que a edição aceita travaria o formulário: fica só na observação.
  if (observed.branch.length > APPLIED_BRANCH_MAX) return unchanged;

  // O mesmo deploy visto por duas fontes: a leitura da plataforma e o aviso do pipeline, com o
  // mesmo commit na mesma branch do detectado e horas a até `SAME_DEPLOY_WINDOW_MS` uma da outra
  // (para mais ou para menos). Não é deploy novo: a data visível não muda e não há evento. Só o
  // aviso, por ser explícito, toma o lugar da leitura como fonte; a leitura nunca toma o lugar do
  // aviso.
  //
  // Fora disso, o mesmo commit na mesma branch é um redeploy e segue a hora, como qualquer deploy:
  // da mesma fonte e posterior, ou de outra fonte e posterior à janela, é deploy novo; igual ou
  // anterior, é o deploy antigo lido de novo (`newer`, abaixo). O mesmo commit em outra branch (uma
  // release criada da develop, um fast-forward) também segue a hora.
  if (
    current.detected &&
    observed.source !== current.detected.origin &&
    observed.branch === current.detected.branch &&
    sameCommit(observed.commit, current.detected.commit) &&
    Math.abs((instant(observed.deployedAt) ?? 0) - (instant(current.detected.deployedAt) ?? 0)) <=
      SAME_DEPLOY_WINDOW_MS
  ) {
    if (observed.source !== 'pipeline') return unchanged;
    const detected: DetectedDeploy = { ...current.detected, origin: 'pipeline' };
    const followed = current.origin === 'code';
    return {
      state: { ...current, origin: followed ? 'pipeline' : current.origin, detected },
      changes: [],
    };
  }

  if (!newer(observed, current.detected)) return unchanged;

  const detected: DetectedDeploy = {
    branch: observed.branch,
    deployedAt: iso(observed.deployedAt) ?? observed.deployedAt,
    commit: observed.commit,
    origin: observed.source,
  };
  const followsSource =
    current.origin !== 'manual' ||
    (!current.branch && !current.deployedAt) ||
    current.branch === observed.branch;
  const state: DeployState = followsSource
    ? { branch: detected.branch, deployedAt: detected.deployedAt, origin: detected.origin, detected }
    : { ...current, detected };
  return { state, changes: visibleChanges(current, state, service) };
}

/** "Restaurar": o visível volta ao detectado e a origem passa para a fonte. `null` sem detectado. */
export function restaurarDetectado(current: DeployState, service: string): DeployApplication | null {
  const { detected } = current;
  if (!detected) return null;
  const state: DeployState = {
    branch: detected.branch,
    deployedAt: detected.deployedAt,
    origin: detected.origin,
    detected,
  };
  return { state, changes: visibleChanges(current, state, service) };
}

/** A tela mostra o detectado ao lado (com "Restaurar") só quando o manual difere dele. */
export function detectadoDiverge(service: {
  branch: string | null;
  deployedAt: string | null;
  origin: Origin;
  detected: { branch: string; deployedAt: string } | null;
}): boolean {
  const { detected } = service;
  if (service.origin !== 'manual' || !detected) return false;
  return (
    service.branch !== detected.branch ||
    instant(service.deployedAt) !== instant(detected.deployedAt)
  );
}

// Corpo de `POST environments/:env/services/:service/restore`: a `version` do ambiente que a pessoa
// viu.
export const restoreServiceSchema = z.object({
  version: z.number({ error: 'Informe a versão.' }).int().min(0),
});

export type RestoreServiceInput = z.infer<typeof restoreServiceSchema>;
