import type { BoardRefresh, CodeRefresh, RefreshStep } from '@env/shared';
import { Injectable, Logger } from '@nestjs/common';
import { withTimeout } from '../common/with-timeout';
import { DeployReaderService } from '../deploy-reader/deploy-reader.service';
import { MergeReleaseService } from '../merge-release/merge-release.service';
import { ProjectsService } from '../projects/projects.service';
import { TicketSyncService } from '../tickets/ticket-sync.service';

// Quanto a resposta espera pelo conjunto: menos que os 100 s em que o navegador desiste.
const DEADLINE_MS = 90_000;

interface Step {
  name: RefreshStep;
  run: () => Promise<{ released: string[]; failed: boolean }>;
}

// A conferência pedida pelo admin (fase 2, história 28): as mesmas leituras dos agendadores, agora,
// uma depois da outra e sem uma derrubar a outra. A regra do merge vem antes dos deploys (decisão da
// história). O log traz só ids e o tipo do erro.
@Injectable()
export class RefreshService {
  private readonly logger = new Logger(RefreshService.name);

  /** Prazo da resposta. Os testes o encurtam. */
  deadlineMs = DEADLINE_MS;

  constructor(
    private readonly projects: ProjectsService,
    private readonly merge: MergeReleaseService,
    private readonly deploys: DeployReaderService,
    private readonly tickets: TicketSyncService,
  ) {}

  /** "Atualizar o board" (admin; a rota confere). */
  async refreshBoard(teamId: string, slug: string): Promise<BoardRefresh> {
    const { id } = await this.projects.findOwned(teamId, slug);
    return this.run(id, [
      this.mergeStep(teamId, id),
      this.deploysStep(teamId, slug),
      { name: 'tickets', run: () => this.tickets.refreshWithReleases(teamId, slug) },
    ]);
  }

  /** "Atualizar agora" da aba Código: a regra do merge e os deploys. */
  async refreshCode(teamId: string, slug: string): Promise<CodeRefresh> {
    const { id } = await this.projects.findOwned(teamId, slug);
    const outcome = await this.run(id, [
      this.mergeStep(teamId, id),
      this.deploysStep(teamId, slug),
    ]);
    return { ...(await this.deploys.view(teamId, id)), ...outcome };
  }

  private mergeStep(teamId: string, projectId: string): Step {
    return { name: 'merge', run: () => this.merge.releaseNow(teamId, projectId) };
  }

  private deploysStep(teamId: string, slug: string): Step {
    return {
      name: 'deploys',
      run: async () => {
        const reading = await this.deploys.refresh(teamId, slug);
        const failed = reading.services.some((service) => service.status === 'error');
        return { released: [], failed };
      },
    };
  }

  // Passado o prazo, a resposta sai com o que falta em `failed` e a fila continua: o que ela ainda
  // liberar fica no Histórico.
  private async run(projectId: string, steps: Step[]): Promise<BoardRefresh> {
    const released: string[] = [];
    const failed = new Set<RefreshStep>();
    const pending = new Set(steps.map((step) => step.name));
    const queue = (async () => {
      for (const { name, run } of steps) {
        try {
          const outcome = await run();
          released.push(...outcome.released);
          if (outcome.failed) failed.add(name);
        } catch (caught) {
          failed.add(name);
          this.logger.warn(
            `Falha ao conferir (${name}) o projeto ${projectId}: ${(caught as Error).name}.`,
          );
        }
        pending.delete(name);
      }
    })();
    // A fila não rejeita: só o prazo cai aqui.
    await withTimeout(queue, this.deadlineMs).catch(() => undefined);
    return {
      released: [...released],
      failed: steps.map((step) => step.name).filter((name) => failed.has(name) || pending.has(name)),
    };
  }
}
