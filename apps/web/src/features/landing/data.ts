// Todo o conteúdo de exemplo da landing. Nada daqui vem da API.
import { DURATION_LABEL, type EnvStatus } from '@env/shared';

/** Como o valor de uma linha aparece: na cor do status, como dado, texto, em ordem, aviso ou motivo. */
export type MockTone = 'status' | 'mono' | 'text' | 'ok' | 'warn' | 'block';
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

export type StageStep = {
  status: EnvStatus;
  /** O nome do status, nos tokens e acima do título. */
  token: string;
  title: string;
  text: string;
  rows: MockRow[];
  warn?: string;
  people?: boolean;
  action?: string;
};

const deploy = (value: string): MockRow => ({ label: 'Deploy', value, tone: 'text' });
const diverging: MockRow = { label: 'Serviços', value: '! 3/4 · batch diverge', tone: 'warn' };

export const STAGE_STEPS: [StageStep, ...StageStep[]] = [
  {
    status: 'livre',
    token: 'livre',
    title: 'Livre: pode usar.',
    text: 'Ninguém reservou, bloqueou nem está usando. O card mostra, de cara, o botão para reservar.',
    rows: [status('Livre'), ticket('—'), branch('main'), deploy('há 2 dias'), aligned],
    action: 'Reservar ambiente',
  },
  {
    status: 'reservado',
    token: 'reservado',
    title: 'Reservado: alguém marcou.',
    text: 'Quem vai testar reserva com prazo e uma nota. Ao expirar, o ambiente volta a ficar livre.',
    rows: [
      status('Reservado · há 3 h'),
      ticket('PTL-519'),
      branch('feature/PTL-519-exportar'),
      deploy('há 3 horas'),
      aligned,
    ],
    people: true,
  },
  {
    status: 'uso',
    token: 'em uso',
    title: 'Em uso: o deploy conta a história.',
    text: 'Uma branch de feature foi para o ar e o ambiente passa a em uso sozinho. Se um serviço está em outra, o card avisa qual.',
    rows: [
      status('Em uso'),
      ticket('PTL-482'),
      branch('feature/PTL-482-filtro'),
      deploy('há 1 hora'),
      diverging,
    ],
    warn: 'O batch está na feature do PTL-455, e os outros na do PTL-482.',
    people: true,
  },
  {
    status: 'bloqueado',
    token: 'bloqueado',
    title: 'Bloqueado: pausa avisada.',
    text: 'Uma migração, um deploy quebrado, uma manutenção. O motivo aparece no card para ninguém tentar usar à toa.',
    rows: [status('Bloqueado'), ticket('—'), branch('main'), deploy('há 6 dias'), aligned],
    warn: '! Migração de banco em andamento',
  },
];

export const STAGE_PEOPLE = [
  { role: 'Dev', name: 'Marina F.' },
  { role: 'QA', name: 'Rafael S.' },
];

export const SOURCES = [
  {
    name: 'GitHub',
    lines: ['ui      feature/PTL-482-filtro', 'server  feature/PTL-482-filtro', 'batch   main'],
    caption: 'Olhar o último deploy de cada serviço, um por um.',
  },
  {
    name: 'Jira',
    lines: ['PTL-482 · In homolog', 'Dev: quem abriu', 'QA: subtask de homologação'],
    caption: 'Conferir o ticket e descobrir quem está testando.',
  },
  {
    name: 'Slack',
    lines: ['alguém está usando o quasar?', '…', '…'],
    caption: 'Perguntar no canal e esperar alguém responder.',
  },
];

export const SETUP_STEPS = [
  {
    command: 'env connect github',
    title: 'Conecte o GitHub',
    text: 'Permissão somente leitura. Os repositórios do projeto viram serviços e os environments viram ambientes.',
  },
  {
    command: 'env connect jira',
    title: 'Conecte o Jira',
    text: 'Ticket, status e Dev passam a vir de lá. Se quiser, escolha os status que liberam o ambiente sozinho.',
  },
  {
    command: 'env status',
    title: 'Abra o board',
    text: 'Cada ambiente aparece na coluna do seu status, e a tela se atualiza sozinha em intervalo e ao focar a aba.',
  },
];

// Os rótulos do próprio app, para o exemplo não prometer um prazo que não existe.
export const DURATIONS = Object.values(DURATION_LABEL);
export const PICKED_DURATION = DURATION_LABEL.D1;

export const HISTORY_EVENTS: { time: string; status: EnvStatus; text: string; origin: string }[] = [
  { time: '09:14', status: 'uso', text: 'Deploy no ui · cortex', origin: 'GitHub' },
  { time: '10:02', status: 'reservado', text: 'Reserva de atlas', origin: 'Manual' },
  { time: '11:30', status: 'bloqueado', text: 'Bloqueio de vega', origin: 'Manual' },
];

export const SERVICES = [
  { name: 'ui', branch: 'feature/PTL-482', aligned: true },
  { name: 'server', branch: 'feature/PTL-482', aligned: true },
  // Serviço na branch base é neutro no app: só diverge quem está em outra feature.
  { name: 'batch', branch: 'feature/PTL-455', aligned: false },
  { name: 'menu', branch: 'feature/PTL-482', aligned: true },
];

export const FEATURES = [
  {
    mark: '4/4',
    title: 'Serviços alinhados',
    text: 'ui, server, batch e menu na mesma branch, ou o aviso de qual diverge.',
  },
  {
    mark: 'manual',
    title: 'Edição manual',
    text: 'Corrija ticket, dev ou QA. O sync respeita o que você ajustou.',
  },
  { mark: 'log', title: 'Histórico', text: 'Deploys, reservas e bloqueios, agrupados por dia.' },
];
