import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { DeployReaderService } from './deploy-reader.service';

// Quanto tempo entre uma olhada e outra para ver se algum serviço já passou do intervalo. A
// frequência da leitura de cada serviço é `CODE_SYNC_INTERVAL_SECONDS`; isto só decide a
// granularidade.
const TICK_MS = 30_000;

// O agendador da leitura de deploys: um temporizador dentro da própria API, sem fila externa. Com
// mais de uma instância, cada serviço é reservado no banco (`DeployReaderService`), então nenhum é
// lido duas vezes ao mesmo tempo. `CODE_SYNC_INTERVAL_SECONDS=0` desliga.
@Injectable()
export class DeployReaderScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DeployReaderScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly reader: DeployReaderService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.CODE_SYNC_INTERVAL_SECONDS === 0) return;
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
      await this.reader.readDue();
    } catch (error) {
      this.logger.error(`A leitura de deploys falhou: ${(error as Error).name}.`);
    } finally {
      this.running = false;
    }
  }
}
