import { Inject, Injectable } from '@nestjs/common';
import { AppError } from './app-error';
import { CLOCK, type Clock } from './clock';

type Window = { startedAt: number; windowMs: number; count: number };

/**
 * Limite de requisições **por conta** (fase 4, história 01c), para a busca por nome e para o
 * fluxo de entrada em equipes. O `RateLimitGuard` global conta por IP e para a API toda; este
 * conta por conta e por assunto (`bucket`), e quem usa decide o limite.
 *
 * A contagem fica na memória do processo: com mais de uma instância da API, cada uma conta a sua,
 * e o limite real é o limite multiplicado pelo número de instâncias. Produção roda uma só (ver
 * `docs/operacao/`); com mais, a contagem passa para o banco.
 */
@Injectable()
export class AccountThrottle {
  private readonly windows = new Map<string, Window>();
  private lastSweepAt = 0;

  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  /** Quantas contas estão sendo contadas agora (para o teste). */
  get size(): number {
    return this.windows.size;
  }

  /** Conta uma requisição. Passou do limite na janela: `RATE_LIMITED`. */
  consume(bucket: string, accountId: string, limit: number, windowMs = 60_000): void {
    const now = this.clock.now().getTime();
    this.sweep(now);

    const key = `${bucket}:${accountId}`;
    const current = this.windows.get(key);
    if (!current || now - current.startedAt >= current.windowMs) {
      this.windows.set(key, { startedAt: now, windowMs, count: 1 });
      return;
    }
    if (current.count >= limit) {
      throw new AppError('RATE_LIMITED', 'Muitas requisições. Aguarde um instante e tente de novo.');
    }
    current.count += 1;
  }

  // Apaga as janelas vencidas, no máximo uma vez por segundo: sem isso, cada conta que passou por
  // aqui ficaria na memória para sempre.
  private sweep(now: number): void {
    if (now - this.lastSweepAt < 1000) return;
    this.lastSweepAt = now;
    for (const [key, window] of this.windows) {
      if (now - window.startedAt >= window.windowMs) this.windows.delete(key);
    }
  }
}
