import type { IngestTokenCreated, PipelineNoticeView } from '@env/shared';
import { KeyRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Panel } from '../../components/ui/Panel';
import { useMember } from '../../lib/auth';
import { displayError } from '../../lib/mutations';
import { dataHora, tempoRelativo } from '../../lib/tempo';
import { SettingsPanel } from '../settings/SettingsPanel';
import { PanelStates } from '../settings/SettingsStates';
import { CopyButton } from './CopyButton';
import { NoticeList } from './NoticeList';
import { RepositoriesSection } from './RepositoriesSection';
import { RegenerateModal } from './RegenerateModal';
import { Snippets } from './Snippets';
import { useGenerateToken, usePipelineNotice } from './usePipelineNotice';

const ROW_CLASS =
  'grid min-h-[52px] items-center gap-1 border-t border-line-subtle py-2 md:grid-cols-[120px_minmax(0,1fr)] md:gap-3';

/** O painel "Aviso do pipeline" das Configurações. */
export function PipelineNoticePanel() {
  const query = usePipelineNotice();
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    // Com os dados, cada assunto tem o próprio card: a caixa de fora deixa de ser desenhada.
    <SettingsPanel page="aviso-do-pipeline" headingRef={heading} plain={query.data !== undefined}>
      {() => (
        <>
          <PanelStates
            query={query}
            subject="os avisos do pipeline"
            skeleton="rows"
            heading={heading}
          />
          {query.data && <NoticeBody view={query.data} heading={heading} />}
        </>
      )}
    </SettingsPanel>
  );
}

function NoticeBody({
  view,
  heading,
}: {
  view: PipelineNoticeView;
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const member = useMember();
  // Sem a sessão carregada (`member` vazio), não se afirma nada sobre o papel.
  const canGenerate = member?.role === 'admin';
  const repositoriesId = useId();
  const listHeading = useRef<HTMLHeadingElement>(null);
  const repositoriesHeading = useRef<HTMLHeadingElement>(null);
  // O valor do token novo, só enquanto esta tela estiver aberta.
  const [created, setCreated] = useState<IngestTokenCreated | null>(null);
  const [replacing, setReplacing] = useState(false);
  const first = useGenerateToken(setCreated);
  // Uma referência, e não `first.isPending`: vale já no segundo clique de um clique duplo.
  const locked = useRef(false);
  const tokenBox = useRef<HTMLDivElement>(null);
  // Depois de trocar o token o foco vai para o valor novo; se ele não existir, para o título.
  const focusTarget: RefObject<HTMLElement | null> = {
    get current() {
      return tokenBox.current ?? heading.current;
    },
  };

  function generateFirst() {
    if (locked.current) return;
    locked.current = true;
    // Só um erro libera a trava: com o token criado, o botão é trocado por "Gerar de novo".
    first.mutate(
      { replace: false },
      {
        onError: () => {
          locked.current = false;
        },
      },
    );
  }

  return (
    <>
      <Panel title="Deploys recentes" headingRef={listHeading}>
        {(headingId) => <NoticeList headingId={headingId} headingRef={listHeading} />}
      </Panel>

      <Panel title="Como o pipeline se identifica">
        {() => (
          <>
            <p className="text-sm leading-normal text-fg-soft">
              O pipeline da empresa chama o endereço abaixo no fim de cada deploy para avisar qual
              branch de qual serviço foi para qual ambiente. O aviso é a forma mais direta: diz o
              ambiente explicitamente. O .env só o recebe: não altera nada no pipeline.
            </p>

            <dl>
              <div className={ROW_CLASS}>
                <dt className="text-[13px] text-fg-muted">Endereço</dt>
                <dd className="font-mono text-sm wrap-anywhere">{view.endpoint}</dd>
              </div>
            </dl>

            <div className="flex flex-col gap-3">
              <h3 className="text-sm font-semibold text-fg-soft">Token</h3>
              {created && <NewToken created={created} boxRef={tokenBox} />}
              <p className="text-sm">
                <TokenState token={view.token} />
              </p>
              {canGenerate ? (
                <>
                  {view.token.exists ? (
                    <div>
                      <Button variant="orange" size="sm" onClick={() => setReplacing(true)}>
                        <KeyRound aria-hidden="true" size={16} strokeWidth={1.8} />
                        Gerar de novo
                      </Button>
                    </div>
                  ) : (
                    <div>
                      <Button
                        variant="accent"
                        size="sm"
                        prompt
                        disabled={first.isPending}
                        onClick={generateFirst}
                      >
                        Gerar token
                      </Button>
                    </div>
                  )}
                  {first.isError && (
                    <Banner status="bloqueado" title="Não foi possível gerar o token">
                      {displayError(first.error).message}
                    </Banner>
                  )}
                </>
              ) : member ? (
                <p className="text-[13px] text-fg-muted">
                  Só administradores geram o token. Você pode ver o endereço, os deploys e os
                  trechos.
                </p>
              ) : null}
            </div>

            <RepositoriesSection
              identity={view.identity}
              canEdit={canGenerate}
              roleKnown={Boolean(member)}
              headingId={repositoriesId}
              headingRef={repositoriesHeading}
            />
          </>
        )}
      </Panel>

      {view.snippets.length > 0 && (
        <Panel title="Como configurar o pipeline">
          {() => <Snippets snippets={view.snippets} />}
        </Panel>
      )}

      {replacing && (
        <RegenerateModal
          onGenerated={setCreated}
          sectionHeading={focusTarget}
          onClose={() => setReplacing(false)}
        />
      )}
    </>
  );
}

function TokenState({ token }: { token: PipelineNoticeView['token'] }) {
  const now = new Date();
  if (!token.exists) {
    return (
      <span className="text-[13px] text-fg-muted">
        Nenhum token gerado. O pipeline ainda não consegue avisar.
      </span>
    );
  }
  const created = token.createdAt ? new Date(token.createdAt) : null;
  const used = token.lastUsedAt ? new Date(token.lastUsedAt) : null;
  return (
    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="font-mono">{token.prefix}…</span>
      <span className="text-[13px] text-fg-muted">
        {created && <>gerado em {dataHora(created, now)} · </>}
        {used ? <>usado {tempoRelativo(used, now)}</> : 'ainda não usado'}
      </span>
    </span>
  );
}

/** O token recém-gerado, inteiro e uma vez. Recebe o foco ao aparecer. */
function NewToken({
  created,
  boxRef,
}: {
  created: IngestTokenCreated;
  boxRef: RefObject<HTMLDivElement | null>;
}) {
  const titleId = useId();

  useEffect(() => {
    boxRef.current?.focus();
  }, [created, boxRef]);

  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      data-status="livre"
      className="flex flex-col gap-2.5 rounded-md border border-(--status)/40 bg-(--status)/7 p-4 outline-offset-2"
    >
      <p id={titleId} className="text-[14.5px] font-semibold">
        Token gerado. Copie agora.
      </p>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <code className="min-w-0 flex-[1_1_280px] rounded-sm border border-line-strong bg-bg p-3 font-mono text-[13px] wrap-anywhere">
          {created.token}
        </code>
        <CopyButton text={created.token} label="Copiar token" className="flex flex-col gap-1" />
      </div>
      <p className="text-[13px] leading-normal text-fg-muted">
        Este valor não será mostrado de novo. Se perder, gere outro: o anterior deixa de valer na
        hora.
      </p>
    </div>
  );
}
