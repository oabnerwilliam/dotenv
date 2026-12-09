import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { TicketSyncService } from './ticket-sync.service';

// Quanto tempo entre uma olhada e outra para ver se algum projeto já passou do intervalo. A
// frequência da consulta de cada projeto é `TRACKER_SYNC_INTERVAL_SECONDS`.
const TICK_MS = 30_000;

// O agendador da consulta de tickets: um temporizador dentro da própria API, sem fila externa,
// como o da leitura de deploys. Com mais de uma instância, cada projeto é reservado no banco.
// `TRACKER_SYNC_INTERVAL_SECONDS=0` desliga.
@Injectable()
export class TicketSyncScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TicketSyncScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly sync: TicketSyncService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.TRACKER_SYNC_INTERVAL_SECONDS === 0) return;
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
      await this.sync.readDue();
    } catch (error) {
      this.logger.error(`A consulta de tickets falhou: ${(error as Error).name}.`);
    } finally {
      this.running = false;
    }
  }
}
