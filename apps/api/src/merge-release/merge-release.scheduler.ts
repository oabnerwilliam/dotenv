import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { MergeReleaseService } from './merge-release.service';

// Quanto tempo entre uma olhada e outra para ver se algum projeto já passou do intervalo. A
// frequência da consulta de cada projeto é `RELEASE_CHECK_INTERVAL_SECONDS`.
const TICK_MS = 30_000;

// O agendador da liberação pelo PR mesclado: um temporizador dentro da própria API, sem fila
// externa, como os da leitura de deploys e de tickets. Com mais de uma instância, cada projeto é
// reservado no banco. `RELEASE_CHECK_INTERVAL_SECONDS=0` desliga.
@Injectable()
export class MergeReleaseScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MergeReleaseScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly release: MergeReleaseService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.RELEASE_CHECK_INTERVAL_SECONDS === 0) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    // Não impede a API de encerrar.
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  // Uma rodada por vez: se a anterior ainda não acabou, esta é pulada.
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.release.readDue();
    } catch (error) {
      this.logger.error(`A liberação pelo PR mesclado falhou: ${(error as Error).name}.`);
    } finally {
      this.running = false;
    }
  }
}
