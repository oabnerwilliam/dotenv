import type { EventData, Origin } from '@env/shared';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

export interface NewEvent {
  /** O projeto e o ambiente já conferidos como sendo da equipe de quem age. */
  projectId: string;
  environmentId: string;
  /** `null` quando ninguém agiu, como numa reserva que venceu. */
  actorId: string | null;
  /** O tipo e os dados dele. */
  data: EventData;
  occurredAt: Date;
  /** De onde veio: uma pessoa (`manual`, o padrão) ou uma integração, como um deploy observado. */
  origin?: Origin;
  /** Para o que pode ser percebido mais de uma vez: a mesma chave só é gravada uma vez. */
  dedupeKey?: string;
}

// O único lugar que grava no histórico.
@Injectable()
export class EventsService {
  /**
   * Grava um evento na transação de quem chama: ou a ação e o registro dela valem juntos, ou
   * nenhum dos dois. Repetir uma `dedupeKey` não grava nada e não é erro.
   */
  async record(tx: Prisma.TransactionClient, event: NewEvent): Promise<void> {
    const { data, ...columns } = event;
    // O tipo tem coluna própria; o resto vai para o JSON.
    const { type, ...details } = data;

    // `skipDuplicates` vira `ON CONFLICT DO NOTHING`. Um `create` lançaria erro, e no Postgres
    // um erro invalida a transação inteira, mesmo que o código o capture.
    await tx.event.createMany({
      data: [{ ...columns, type, data: details }],
      skipDuplicates: true,
    });
  }
}
