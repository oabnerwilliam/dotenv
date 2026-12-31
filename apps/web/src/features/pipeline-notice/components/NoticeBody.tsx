import { KeyRound } from 'lucide-react';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { Panel } from '../../../components/ui/Panel';
import { useNoticeBody } from '../hooks/useNoticeBody';
import { ROW_CLASS } from '../utils/constants';
import type { NoticeBodyProps } from '../utils/types';
import { NewToken } from './NewToken';
import { NoticeList } from './NoticeList';
import { RegenerateModal } from './RegenerateModal';
import { RepositoriesSection } from './RepositoriesSection';
import { Snippets } from './Snippets';
import { TokenState } from './TokenState';

export const NoticeBody = ({ view, heading }: NoticeBodyProps) => {
  const {
    canGenerate,
    roleKnown,
    repositoriesId,
    listHeading,
    repositoriesHeading,
    tokenBox,
    focusTarget,
    created,
    setCreated,
    generating,
    generateFailure,
    generateFirst,
    replacing,
    openReplace,
    closeReplace,
  } = useNoticeBody({ heading });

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
                      <Button variant="orange" size="sm" onClick={openReplace}>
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
                        disabled={generating}
                        onClick={generateFirst}
                      >
                        Gerar token
                      </Button>
                    </div>
                  )}
                  {generateFailure !== null && (
                    <Banner status="bloqueado" title="Não foi possível gerar o token">
                      {generateFailure}
                    </Banner>
                  )}
                </>
              ) : roleKnown ? (
                <p className="text-[13px] text-fg-muted">
                  Só administradores geram o token. Você pode ver o endereço, os deploys e os
                  trechos.
                </p>
              ) : null}
            </div>

            <RepositoriesSection
              identity={view.identity}
              canEdit={canGenerate}
              roleKnown={roleKnown}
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
          onClose={closeReplace}
        />
      )}
    </>
  );
};
