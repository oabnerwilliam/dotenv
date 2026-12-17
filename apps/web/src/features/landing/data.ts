// Todo o conteúdo de exemplo da landing. Nada daqui vem da API.
import type { EnvStatus } from '@env/shared';

/** Como o valor de uma linha aparece: na cor do status, como dado, em ordem, aviso ou motivo. */
export type MockTone = 'status' | 'mono' | 'ok' | 'warn' | 'block';
export type MockRow = { label: string; value: string; tone: MockTone };
export type MockCard = { name: string; type: 'Interno' | 'Externo'; rows: MockRow[] };
export type MockColumn = {
  status: EnvStatus;
  title: string;
  /** O que vem depois da contagem no resumo acima das colunas. */
  token: string;
  cards: MockCard[];
};

const status = (value: string): MockRow => ({ label: 'Status', value, tone: 'status' });
const ticket = (value: string): MockRow => ({ label: 'Ticket', value, tone: 'mono' });
const branch = (value: string): MockRow => ({ label: 'Branch', value, tone: 'mono' });
const aligned: MockRow = { label: 'Serviços', value: '✓ 4/4 alinhados', tone: 'ok' };

export const HERO_COLUMNS: MockColumn[] = [
  {
    status: 'livre',
    title: 'livres',
    token: 'livre',
    cards: [
      {
        name: 'quasar',
        type: 'Interno',
        rows: [status('Livre'), ticket('—'), branch('main'), aligned],
      },
    ],
  },
  {
    status: 'reservado',
    title: 'reservados',
    token: 'reservado',
    cards: [
      {
        name: 'atlas',
        type: 'Externo',
        rows: [
          status('Reservado · há 3 h'),
          ticket('PTL-519'),
          branch('feature/PTL-519-exportar'),
          aligned,
        ],
      },
    ],
  },
  {
    status: 'uso',
    title: 'em uso',
    token: 'em uso',
    cards: [
      {
        name: 'cortex',
        type: 'Interno',
        rows: [status('Em uso'), ticket('PTL-482'), branch('feature/PTL-482-filtro'), aligned],
      },
      {
        name: 'orion',
        type: 'Interno',
        rows: [
          status('Em uso'),
          ticket('PTL-455'),
          branch('feature/PTL-455-login'),
          { label: 'Serviços', value: '! 3/4 · batch diverge', tone: 'warn' },
        ],
      },
    ],
  },
  {
    status: 'bloqueado',
    title: 'bloqueados',
    token: 'bloqueado',
    cards: [
      {
        name: 'vega',
        type: 'Interno',
        rows: [
          status('Bloqueado'),
          { label: 'Motivo', value: '! Migração de banco em andamento', tone: 'block' },
        ],
      },
    ],
  },
];

export const NAV_SECTIONS = [
  { href: '#hoje', label: 'Por quê' },
  { href: '#palco', label: 'Estados' },
  { href: '#como', label: 'Como funciona' },
  { href: '#recursos', label: 'Recursos' },
];
