import { Download } from 'lucide-react';
import { Banner } from '../../../components/ui/Banner';
import { Button } from '../../../components/ui/Button';
import { AddButton } from '../components/AddButton';
import { EmptyList } from '../components/EmptyList';
import { ImportServicesModal } from '../components/ImportServicesModal';
import { PanelStates } from '../components/PanelStates';
import { RemoveServiceModal } from '../components/RemoveServiceModal';
import { ServiceModal } from '../components/ServiceModal';
import { ServiceRecordRow } from '../components/ServiceRecordRow';
import { SettingsPanel } from '../components/SettingsPanel';
import { useServicesPanel } from '../hooks/useServicesPanel';
import { SERVICE_COLUMNS } from '../utils/constants';

export const ServicesPanel = () => {
  const {
    query,
    data,
    rows,
    heading,
    rescueRow,
    hasCodeConnection,
    addBlocked,
    ordering,
    movedText,
    orderFailure,
    move,
    open,
    close,
    openCreate,
    openImport,
    openEdit,
    openRemove,
  } = useServicesPanel();

  return (
    <>
      <SettingsPanel page="servicos" headingRef={heading}>
        {(headingId) => (
          <>
            <PanelStates query={query} subject="os serviços" skeleton="rows" heading={heading} />
            {data && (
              <>
                <div {...rescueRow} className="@container empty:hidden">
                  {data.length > 0 && (
                    <>
                      <div
                        aria-hidden="true"
                        className={`hidden min-h-8 items-center gap-3 text-xs text-fg-muted ${SERVICE_COLUMNS}`}
                      >
                        <span>Ordem</span>
                        <span>Serviço</span>
                        <span>Repositório</span>
                        <span>Branch base</span>
                      </div>
                      <ol aria-labelledby={headingId}>
                        {rows.map(({ service, missing }, index) => (
                          <ServiceRecordRow
                            key={service.id}
                            service={service}
                            missing={missing}
                            position={index + 1}
                            first={index === 0}
                            last={index === rows.length - 1}
                            sending={ordering}
                            onMove={(step) => move(index, step)}
                            onEdit={() => openEdit(service)}
                            onRemove={() => openRemove(service)}
                          />
                        ))}
                      </ol>
                    </>
                  )}
                </div>
                {data.length === 0 && <EmptyList>Nenhum serviço cadastrado.</EmptyList>}
                {/* Existe antes de ter texto, para o leitor de tela anunciar. */}
                <p role="status" className="text-[13.5px] wrap-anywhere text-fg-muted empty:-mt-4">
                  {ordering && 'Salvando a ordem…'}
                  {movedText}
                </p>
                {orderFailure && (
                  <Banner status="bloqueado" title="Não foi possível mudar a ordem">
                    {orderFailure}
                  </Banner>
                )}
                <AddButton label="Novo serviço" blocked={addBlocked} onClick={openCreate} />
                {hasCodeConnection && (
                  <Button variant="ghost" className="w-full" onClick={openImport}>
                    <Download aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
                    Importar da plataforma
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </SettingsPanel>
      {open?.kind === 'import' && <ImportServicesModal sectionHeading={heading} onClose={close} />}
      {(open?.kind === 'create' || open?.kind === 'edit') && (
        <ServiceModal
          service={open.kind === 'edit' ? open.service : undefined}
          sectionHeading={heading}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <RemoveServiceModal service={open.service} sectionHeading={heading} onClose={close} />
      )}
    </>
  );
};
