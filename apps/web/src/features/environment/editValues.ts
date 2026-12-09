// Os valores do formulário de edição: o que a pessoa vê e digita, antes de o schema aparar os
// textos e trocar o vazio por `null`.
import type { editEnvironmentSchema, EnvironmentView } from '@env/shared';
import type { z } from 'zod';

export type EditValues = z.input<typeof editEnvironmentSchema>;

/**
 * O ambiente como o formulário abre: texto vazio onde não há valor, e a `version` da abertura
 * junto (é ela que a API confere ao salvar). Os serviços seguem a ordem do projeto; a data fica
 * em ISO UTC, e o campo de data converte para o horário local.
 */
export function toEditValues(environment: EnvironmentView): EditValues {
  return {
    version: environment.version,
    usage: environment.usage,
    ticket: {
      key: environment.ticket?.key ?? '',
      title: environment.ticket?.title ?? '',
      status: environment.ticket?.status ?? '',
      // Segue o gerenciador: a tela mostra o ticket ligado, sem campos para digitar.
      linked: environment.ticket?.origin === 'tracker' && !!environment.ticket.key,
    },
    devName: environment.dev?.name ?? '',
    qaName: environment.qa?.name ?? '',
    services: [...environment.services]
      .sort((a, b) => a.order - b.order)
      .map((service) => ({
        serviceId: service.serviceId,
        branch: service.branch ?? '',
        deployedAt: service.deployedAt,
      })),
  };
}
