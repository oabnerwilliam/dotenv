import type { ReactNode } from 'react';
import type { ChangeTextProps } from '../utils/types';
import { Mono } from './Mono';

/** Cada mudança de uma edição em poucas palavras. O nome do serviço só vem em `branch` e `deployedAt`. */
export const ChangeText = ({ change }: ChangeTextProps): ReactNode => {
  const { field, service, to } = change;

  switch (field) {
    case 'usage':
      return to === 'in_use' ? 'marcado em uso' : 'marcado como livre';
    case 'ticketKey':
      return to ? (
        <>
          ticket <Mono>{to}</Mono>
        </>
      ) : (
        'ticket removido'
      );
    case 'ticketTitle':
      return 'título do ticket';
    case 'ticketStatus':
      return 'status do ticket';
    case 'dev':
      return to ? `dev ${to}` : 'dev removido';
    case 'qa':
      return to ? `QA ${to}` : 'QA removido';
    case 'branch':
      return to ? (
        <>
          branch de <Mono>{service}</Mono>: <Mono>{to}</Mono>
        </>
      ) : (
        <>
          branch de <Mono>{service}</Mono> removida
        </>
      );
    case 'deployedAt':
      return (
        <>
          data do deploy de <Mono>{service}</Mono>
        </>
      );
  }
};
