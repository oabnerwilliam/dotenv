// Página só de desenvolvimento (`/dev/componentes`): todos os primitivos e seus estados.
// Não vai para o build de produção; o `scripts/check-bundle.mjs` confere isso.
import { envStatusSchema, STATUS_LABEL, type EnvironmentView } from '@env/shared';
import { ArrowUp, Lock, RefreshCw, Settings } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { EnvName } from '../../components/env/EnvName';
import { Avatar } from '../../components/ui/Avatar';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { ChipRadioGroup } from '../../components/ui/ChipRadioGroup';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { LargeModal } from '../../components/ui/LargeModal';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { Skeleton } from '../../components/ui/Skeleton';
import { Switch } from '../../components/ui/Switch';
import { Tag } from '../../components/ui/Tag';
import { EnvCard } from '../../features/board/EnvCard';
import { EnvSection } from '../../features/environment/EnvSection';
import { StatusBadge } from '../../features/environment/StatusBadge';
import { TERMO_EQUIPE } from '../../lib/termos';

const STATUSES = envStatusSchema.options;
const ENV_NAMES = { livre: 'Vega', reservado: 'Hydra', uso: 'Lyra', bloqueado: 'Atlas' };

const REASONS = [
  { value: 'migracao', label: 'Migração de banco' },
  { value: 'deploy', label: 'Deploy quebrado' },
  { value: 'infra', label: 'Manutenção de infra' },
  { value: 'outro', label: 'Outro' },
];
const PURPOSES = [
  { value: 'homologacao', label: 'Homologação' },
  { value: 'demonstracao', label: 'Demonstração' },
  { value: 'investigacao', label: 'Investigação' },
];
const BRANCHES = [
  { value: 'main', label: 'main' },
  { value: 'checkout', label: 'feat/AC-1234-checkout' },
];
const DEADLINES = [
  { value: '4h', label: '4 horas' },
  { value: '1d', label: '1 dia' },
  { value: '3d', label: '3 dias' },
  { value: 'livre', label: 'Até liberar' },
];

const icon = { 'aria-hidden': true, size: 16, strokeWidth: 1.8 } as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="border-b border-line pb-2 text-sm font-semibold text-fg-soft">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div
      role={label ? 'group' : undefined}
      aria-label={label}
      className="flex flex-wrap items-center gap-3"
    >
      {children}
    </div>
  );
}

function Buttons() {
  return (
    <Section title="Botões">
      <Row label="Botões padrão">
        <Button variant="accent" prompt>
          Salvar alterações
        </Button>
        <Button variant="blue" prompt>
          Reservar
        </Button>
        <Button variant="red" prompt>
          Usar
        </Button>
        <Button variant="green" prompt>
          Liberar
        </Button>
        <Button variant="orange">
          <Lock {...icon} />
          Bloquear
        </Button>
        <Button variant="ghost">Cancelar</Button>
      </Row>
      <Row label="Botões pequenos">
        <Button variant="accent" size="sm">
          Editar
        </Button>
        <Button variant="green" size="sm" prompt>
          Liberar
        </Button>
        <Button variant="orange" size="sm">
          Tentar de novo
        </Button>
        <Button variant="ghost" size="sm">
          Descartar
        </Button>
      </Row>
      <Row label="Botões desativados">
        <Button variant="accent" prompt disabled>
          Salvar alterações
        </Button>
        <Button variant="blue" prompt disabled>
          Reservar
        </Button>
        <Button variant="orange" disabled>
          <Lock {...icon} />
          Bloquear
        </Button>
        <Button variant="ghost" disabled>
          Cancelar
        </Button>
      </Row>
      <Row label="Botões de ícone">
        <IconButton label="Sincronizar agora">
          <RefreshCw {...icon} size={18} />
        </IconButton>
        <IconButton label="Configurações" disabled>
          <Settings {...icon} size={18} />
        </IconButton>
        {/* Desativado sem perder o foco: o clique é ignorado por quem usa o botão. */}
        <IconButton label="Subir" aria-disabled>
          <ArrowUp {...icon} size={18} />
        </IconButton>
      </Row>
    </Section>
  );
}

function Fields() {
  return (
    <Section title="Campos">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Field label="Nome do ambiente" hint="Como aparece no board" placeholder="Vega" />
        <Field multiline label="Descrição" hint="Aparece no card do ambiente" />
        <Field
          label="Ticket"
          mono
          defaultValue="AC1234"
          hint="Chave do ticket no gerenciador de tarefas"
          error="Use o formato AC-1234"
        />
        <Field label="Expressão do ticket" mono defaultValue="[A-Z]+-\d+" />
        <Field label={`Endereço da ${TERMO_EQUIPE}`} disabled defaultValue="acme" />
        <Field multiline label="Observação" disabled defaultValue="Campo desativado" />
      </div>
    </Section>
  );
}

function Selects() {
  const [reason, setReason] = useState('migracao');
  const [branch, setBranch] = useState('main');
  const [blockReason, setBlockReason] = useState('outro');

  return (
    <Section title="Select">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Select label="Motivo" value={reason} onValueChange={setReason} options={REASONS} />
        <Select
          label="Branch base"
          mono
          value={branch}
          onValueChange={setBranch}
          options={BRANCHES}
        />
        <Select
          label="Razão do bloqueio"
          value={blockReason}
          onValueChange={setBlockReason}
          options={REASONS}
          error="Escolha um motivo mais específico"
        />
        <Select
          label="Prazo padrão"
          value="1d"
          onValueChange={() => {}}
          options={DEADLINES}
          disabled
        />
      </div>
    </Section>
  );
}

function Choices() {
  const [validate, setValidate] = useState(true);
  const [release, setRelease] = useState(false);
  const [deadline, setDeadline] = useState('1d');

  return (
    <Section title="Switch e chips">
      <div className="flex max-w-md flex-col gap-2">
        <Switch
          label="Validar consistência de branch"
          checked={validate}
          onCheckedChange={setValidate}
        />
        <Switch label="Liberar automaticamente" checked={release} onCheckedChange={setRelease} />
        <Switch label="Regra desativada" checked onCheckedChange={() => {}} disabled />
      </div>
      <ChipRadioGroup
        label="Prazo"
        value={deadline}
        onValueChange={setDeadline}
        options={DEADLINES}
      />
      <ChipRadioGroup
        label="Prazo (desativado)"
        value="3d"
        onValueChange={() => {}}
        options={DEADLINES}
        disabled
      />
    </Section>
  );
}

function Identity() {
  return (
    <>
      <Section title="Tag">
        <Row>
          {['Interno', 'Externo', 'Base', 'Código', 'Tarefas', 'Pipeline', 'Manual'].map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </Row>
      </Section>

      <Section title="Nome do ambiente">
        <Row label="Sem status">
          <EnvName name="Vega" size="lg" />
          <EnvName name="Vega" size="md" />
          <EnvName name="Vega" size="sm" />
          <EnvName name="Vega" size="inline" />
        </Row>
        {STATUSES.map((status) => (
          <Row key={status} label={STATUS_LABEL[status]}>
            <span data-status={status} className="w-24 text-sm font-semibold text-(--status)">
              {STATUS_LABEL[status]}
            </span>
            <EnvName name={ENV_NAMES[status]} size="lg" status={status} />
            <EnvName name={ENV_NAMES[status]} size="md" status={status} />
            <EnvName name={ENV_NAMES[status]} size="sm" status={status} />
            <EnvName name={ENV_NAMES[status]} size="inline" status={status} />
          </Row>
        ))}
      </Section>

      <Section title="Avatar">
        {([32, 44] as const).map((size) => (
          <Row key={size}>
            <Avatar name="Marina Teste Lima" size={size} />
            <span className="text-sm text-fg-muted">Sem status</span>
            {STATUSES.map((status) => (
              <span key={status} className="flex items-center gap-2">
                <Avatar name="Bruno Exemplo" status={status} size={size} />
                <span className="text-sm text-fg-muted">{STATUS_LABEL[status]}</span>
              </span>
            ))}
          </Row>
        ))}
      </Section>
    </>
  );
}

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

/** Os serviços fictícios de um card, na ordem; `null` é serviço sem branch. */
const cardServices = (branches: (string | null)[]): EnvironmentView['services'] =>
  ['ui', 'server', 'batch'].map((name, order) => ({
    serviceId: name,
    name,
    baseBranch: 'main',
    order,
    branch: branches[order] ?? null,
    deployedAt: branches[order] ? hoursAgo(5) : null,
    origin: 'manual',
    detected: null,
  }));

const FREE_CARD: EnvironmentView = {
  id: 'vitrine-livre',
  slug: 'vega',
  name: 'Vega',
  type: 'internal',
  pipelineEnvironment: null,
  version: 1,
  status: 'livre',
  statusSince: hoursAgo(48),
  usage: 'free',
  ticket: null,
  dev: null,
  devDetected: null,
  qa: null,
  services: cardServices(['main', 'main', 'main']),
  mainServiceId: 'ui',
  lastDeployAt: hoursAgo(5),
  consistency: { total: 3, alinhados: 3, divergentes: [] },
  ticketNotice: null,
  reservation: null,
  reservedDeployAt: null,
  block: null,
};

// Reservado e bloqueado só aparecem aqui até as histórias que criam reservas e bloqueios.
const CARDS: EnvironmentView[] = [
  FREE_CARD,
  {
    ...FREE_CARD,
    id: 'vitrine-reservado',
    slug: 'lyra',
    name: 'Lyra',
    status: 'reservado',
    statusSince: hoursAgo(3),
    ticket: { key: 'AC-1301', title: 'Ajuste de filtros', status: null, origin: 'manual' },
    dev: { name: 'Marina Teste Lima', origin: 'manual' },
  },
  {
    ...FREE_CARD,
    id: 'vitrine-uso',
    slug: 'hydra',
    name: 'Hydra',
    type: 'external',
    status: 'uso',
    usage: 'in_use',
    ticket: { key: 'AC-88', title: 'Pagamento recorrente', status: null, origin: 'manual' },
    dev: { name: 'Bruno Exemplo', origin: 'manual' },
    qa: { name: 'Marina Teste Lima', origin: 'manual' },
    services: cardServices(['feat/AC-88-recorrencia', 'feat/AC-88-recorrencia', 'main']),
    consistency: { total: 3, alinhados: 2, divergentes: ['batch'] },
  },
  {
    ...FREE_CARD,
    id: 'vitrine-bloqueado',
    slug: 'atlas',
    name: 'Atlas',
    type: 'base',
    status: 'bloqueado',
    services: cardServices([null, null, null]),
    mainServiceId: null,
    lastDeployAt: null,
    consistency: null,
    block: {
      id: 'vitrine-bloqueio',
      by: { userId: 'vitrine', name: 'Bruno Exemplo', avatarUrl: null },
      reason: 'db_migration',
      description: 'Migração de banco em andamento.',
      forecast: null,
      createdAt: hoursAgo(1),
    },
  },
];

function EnvCards() {
  return (
    <Section title="Cards do ambiente">
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
        {CARDS.map((env) => (
          <EnvCard key={env.id} env={env} />
        ))}
      </div>
    </Section>
  );
}

function Feedback() {
  return (
    <>
      <Section title="Banner">
        {STATUSES.map((status) => (
          <Banner
            key={status}
            status={status}
            title={`Faixa de alerta: ${STATUS_LABEL[status]}`}
            actions={
              status === 'bloqueado' && (
                <>
                  <Button variant="orange" size="sm">
                    <RefreshCw {...icon} />
                    Atualizar
                  </Button>
                  <Button variant="ghost" size="sm">
                    Ver detalhes
                  </Button>
                </>
              )
            }
          >
            Mostrando os últimos dados do projeto Atlas.
          </Banner>
        ))}
      </Section>

      <Section title="Esqueleto">
        <div className="flex max-w-xs flex-col gap-3.5 rounded-md border border-line bg-surface p-4">
          <div className="flex justify-between">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-[22px] w-14" />
          </div>
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="h-3.5 w-7/10" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      </Section>

      <Section title="Estado vazio">
        <EmptyState
          command="env list --project=atlas"
          title="Nenhum ambiente ainda"
          actions={
            <>
              <Button variant="accent" prompt>
                Criar ambiente
              </Button>
              <Button variant="ghost">Ver configurações</Button>
            </>
          }
          hint="Você pode renomear os ambientes depois."
        >
          Crie o primeiro ambiente do projeto Atlas para acompanhar quem está usando.
        </EmptyState>
      </Section>
    </>
  );
}

function ReserveModal() {
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState('homologacao');
  const [deadline, setDeadline] = useState('1d');

  return (
    <>
      <Button variant="accent" prompt onClick={() => setOpen(true)}>
        Abrir modal
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={
          <>
            Reservar <EnvName name="Vega" size="md" />
          </>
        }
        footer={
          <>
            <Button variant="accent" prompt className="flex-1" onClick={() => setOpen(false)}>
              Confirmar reserva
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-fg-soft">
          <EnvName name="Vega" size="sm" />
          <Tag>Interno</Tag>
          <span data-status="livre">
            Status: <span className="text-(--status)">{STATUS_LABEL.livre}</span>
          </span>
        </div>
        <Field
          label="Ticket (opcional)"
          placeholder="AC-1234"
          hint="Sem ticket, o ambiente fica reservado só no seu nome"
        />
        <Select
          label="Motivo da reserva"
          value={purpose}
          onValueChange={setPurpose}
          options={PURPOSES}
        />
        <ChipRadioGroup
          label="Prazo"
          value={deadline}
          onValueChange={setDeadline}
          options={DEADLINES}
        />
        <Field multiline label="Nota (opcional)" placeholder="Ex.: validando o novo relatório" />
      </Modal>
    </>
  );
}

function EnvLargeModal() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button variant="accent" prompt onClick={() => setOpen(true)}>
        Abrir modal largo
      </Button>
      <AnimatePresence>
        {open && (
          <LargeModal
            key="modal"
            open
            onOpenChange={setOpen}
            label="Ambiente Lyra"
            status="uso"
            closeRef={closeRef}
            header={
              <p className="text-[13.5px] text-fg-muted">
                <span className="font-mono">atlas</span> <span aria-hidden="true">›</span> Board
              </p>
            }
            footer={
              <>
                <Button variant="accent" prompt className="max-md:basis-full">
                  Salvar alterações
                </Button>
                <Button variant="ghost" className="max-md:basis-full">
                  Cancelar
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-7 px-4 py-6 md:px-7">
              <div className="flex flex-wrap items-center gap-3">
                <EnvName name="Lyra" size="lg" status="uso" />
                <Tag>Interno</Tag>
                <StatusBadge status="uso" />
              </div>
              <EnvSection title="Ligado a">
                <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-2 gap-y-4 text-[15px]">
                  <dt className="text-[13px] text-fg-muted">Ticket:</dt>
                  <dd className="font-mono font-bold">AC-1234</dd>
                  <dt className="text-[13px] text-fg-muted">Branch:</dt>
                  <dd className="font-mono wrap-anywhere text-fg-soft">feat/AC-1234-checkout</dd>
                </dl>
              </EnvSection>
              <EnvSection title="Pessoas">
                <div className="flex items-center gap-3.5">
                  <Avatar name="Marina Teste Lima" status="uso" size={44} />
                  <div className="flex flex-col">
                    <span className="text-[13px] text-fg-muted">Dev</span>
                    <span className="text-[17px]">Marina Teste Lima</span>
                  </div>
                </div>
              </EnvSection>
            </div>
          </LargeModal>
        )}
      </AnimatePresence>
    </>
  );
}

// Uma palavra só, com letra larga: sem quebra, estoura os 375px mesmo na letra menor.
const LONG_TEXT = 'W'.repeat(60);

function LongGroup({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={`Texto longo: ${name}`} className="flex min-w-0 flex-col gap-2">
      {children}
    </div>
  );
}

function LongTextModal() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="ghost" className="self-start" onClick={() => setOpen(true)}>
        Abrir textos longos
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={LONG_TEXT}>
        <Field label={LONG_TEXT} hint={LONG_TEXT} error={LONG_TEXT} />
        <Banner status="bloqueado" title={LONG_TEXT}>
          {LONG_TEXT}
        </Banner>
      </Modal>
    </>
  );
}

function LongTexts() {
  const [checked, setChecked] = useState(false);
  const [choice, setChoice] = useState('longa');
  const [option, setOption] = useState('longa');

  return (
    <Section title="Textos longos">
      <LongGroup name="Banner">
        <Banner status="bloqueado" title={LONG_TEXT}>
          {LONG_TEXT}
        </Banner>
      </LongGroup>
      <LongGroup name="Field">
        <Field label={LONG_TEXT} hint={LONG_TEXT} error={LONG_TEXT} />
      </LongGroup>
      <LongGroup name="Select">
        <Select
          label="Opção longa"
          value={option}
          onValueChange={setOption}
          options={[
            { value: 'longa', label: LONG_TEXT },
            { value: 'curta', label: 'Curta' },
          ]}
        />
      </LongGroup>
      <LongGroup name="Switch">
        <Switch label={LONG_TEXT} checked={checked} onCheckedChange={setChecked} />
      </LongGroup>
      <LongGroup name="Chips">
        <ChipRadioGroup
          label={LONG_TEXT}
          value={choice}
          onValueChange={setChoice}
          options={[
            { value: 'longa', label: LONG_TEXT },
            { value: 'curta', label: 'Curta' },
          ]}
        />
      </LongGroup>
      <LongGroup name="EnvName">
        <EnvName name={LONG_TEXT} size="inline" status="uso" />
      </LongGroup>
      <LongTextModal />
    </Section>
  );
}

export function Vitrine() {
  return (
    <main className="mx-auto flex max-w-content flex-col gap-10 px-4 py-6 sm:px-6">
      <h1 className="font-mono text-2xl font-semibold">Vitrine de componentes</h1>
      <Section title="Modais">
        <Row>
          <ReserveModal />
          <EnvLargeModal />
        </Row>
      </Section>
      <Buttons />
      <Fields />
      <Selects />
      <Choices />
      <Identity />
      <Feedback />
      <EnvCards />
      <LongTexts />
    </main>
  );
}
