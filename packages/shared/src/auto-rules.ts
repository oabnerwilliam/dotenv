// Regras das automações da fase 2 (história 12): quando um deploy marca o ambiente "em uso" e
// quando o ambiente é liberado sozinho. Só decidem; quem grava é a API. Em toda dúvida a resposta
// é "não": automação nunca age no escuro.
import type { Origin } from './events';
import type { EnvStatus } from './status';

/** O estado de um PR/MR como a plataforma de código o conta, visto da branch de origem. */
export interface PullRequestState {
  state: 'open' | 'closed' | 'merged';
  /** A branch para a qual o PR foi aberto. */
  baseBranch: string;
  /** Quando foi mesclado (ISO); nulo se não foi. */
  mergedAt: string | null;
}

/**
 * Um deploy observado passa o ambiente a "em uso"? Só se ele está **livre** (nem reservado, nem
 * bloqueado, nem já em uso), o deploy é **depois** de o ambiente ficar livre (um deploy antigo lido
 * de novo não volta a marcar o que alguém acabou de liberar) **e** a branch deployada não é uma das
 * bases do serviço: deploy da base é o ambiente voltando ao neutro, não alguém usando. Conta a
 * branch do deploy, não o estado do ambiente; comparação por texto exato, como na consistência.
 */
export function deployMarcaEmUso(
  environment: { usage: 'free' | 'in_use'; status: EnvStatus; usageSince: string },
  deploy: { deployedAt: string; branch: string; baseBranches: readonly string[] },
): boolean {
  if (environment.usage !== 'free' || environment.status !== 'livre') return false;
  if (deploy.baseBranches.includes(deploy.branch)) return false;
  const deployedAt = Date.parse(deploy.deployedAt);
  const since = Date.parse(environment.usageSince);
  return !Number.isNaN(deployedAt) && !Number.isNaN(since) && deployedAt > since;
}

/**
 * O status do ticket dispara a liberação? Nome exato (sem trocar maiúsculas), escolhido pelo admin
 * **e** presente na lista atual da plataforma. `available` nulo é a lista que não veio: dúvida, não
 * libera.
 */
export function statusLibera(
  ticketStatus: string | null,
  chosen: readonly string[],
  available: readonly string[] | null,
): boolean {
  if (!ticketStatus || !available) return false;
  return chosen.includes(ticketStatus) && available.includes(ticketStatus);
}

/**
 * Os status escolhidos que a plataforma não tem mais (renomeados ou removidos). A regra os mostra
 * como aviso e eles não disparam. Sem a lista, não se afirma nada.
 */
export function statusNaoEncontrados(
  chosen: readonly string[],
  available: readonly string[] | null,
): string[] {
  if (!available) return [];
  return chosen.filter((name) => !available.includes(name));
}

/**
 * O ambiente tem tudo mesclado? Recebe, para cada serviço dele que está numa branch fora da base,
 * as bases do serviço e o PR dessa branch. Libera só se há ao menos um serviço e todos têm PR
 * **mesclado** numa das bases do serviço, **depois** de `since` (quando o ambiente ficou em uso):
 * um PR mesclado antes é de outra rodada, e quem reimplanta uma branch já mesclada para testar não
 * deve ver o ambiente liberado sozinho.
 */
export function mergeLibera(
  services: readonly { baseBranches: readonly string[]; pr: PullRequestState | null }[],
  since: string,
): boolean {
  const start = Date.parse(since);
  return (
    services.length > 0 &&
    !Number.isNaN(start) &&
    services.every(({ baseBranches, pr }) => {
      if (pr?.state !== 'merged' || !baseBranches.includes(pr.baseBranch)) return false;
      const merged = pr.mergedAt ? Date.parse(pr.mergedAt) : Number.NaN;
      return !Number.isNaN(merged) && merged > start;
    })
  );
}

/**
 * A branch de um serviço cujo PR a liberação deve conferir (ADR 0017). A visível, se está fora da
 * base. Se a visível é a base e veio de um deploy, a lembrada: a última branch fora da base que um
 * deploy colocou ali. A base digitada à mão vale como está. Nulo: não há o que perguntar.
 */
export function branchDoPr(
  service: { branch: string | null; origin: Origin; featureBranch: string | null },
  baseBranches: readonly string[],
): string | null {
  const { branch, origin, featureBranch } = service;
  if (!branch) return null;
  if (!baseBranches.includes(branch)) return branch;
  if (origin === 'manual' || !featureBranch || baseBranches.includes(featureBranch)) return null;
  return featureBranch;
}
