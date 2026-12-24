// As telas que ficam fora do primeiro arquivo do app: o que aparece enquanto o arquivo delas vem, e
// quando ele não vem. O caso comum de não vir é uma aba aberta durante um deploy: os nomes dos
// arquivos mudam a cada build, e os antigos deixam de existir.
import {
  Component,
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  type ComponentType,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { AuthLayout } from './AuthLayout';
import { PageEnter } from './PageEnter';

/** O arquivo de uma tela não carregou. É o único erro que a fronteira daqui segura. */
class ChunkLoadError extends Error {
  constructor(cause: unknown) {
    super('O arquivo da tela não carregou.', { cause });
  }
}

/** `React.lazy` para uma página: `load` devolve o componente dela. */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>) {
  return lazy(() =>
    load().then(
      (component) => ({ default: component }),
      (cause: unknown) => {
        throw new ChunkLoadError(cause);
      },
    ),
  );
}

/**
 * Avisado quando a tela entra. Ela chega sem a casca se redesenhar, e quem espera por algo dela (o
 * resgate do foco para o título) precisa conferir de novo.
 */
export const PageReadyContext = createContext<() => void>(() => {});

// Depois da página, para os efeitos dela já terem rodado.
function PageReady() {
  const ready = useContext(PageReadyContext);
  useEffect(() => ready(), [ready]);
  return null;
}

function PageLoading() {
  return (
    <div role="status" aria-busy="true" className="flex w-full flex-col gap-5">
      <span className="sr-only">Carregando a tela</span>
      <Skeleton className="h-[34px] w-[220px] max-w-[80%]" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function PageLoadError() {
  return (
    <div className="flex w-full max-w-content flex-col">
      <h1 className="sr-only">Falha ao carregar a tela</h1>
      <Banner
        status="bloqueado"
        title="Não foi possível carregar a tela."
        actions={
          <Button variant="orange" size="sm" onClick={() => window.location.reload()}>
            Recarregar
          </Button>
        }
      >
        Pode ter saído uma versão nova do app. Recarregue a página.
      </Banner>
    </div>
  );
}

type BoundaryProps = { resetKey: string; fallback: ReactNode; children: ReactNode };
type BoundaryState = { error: unknown; resetKey: string };

class ChunkBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  // Rotas irmãs reaproveitam esta instância: ao mudar de página, o erro da anterior sai. Remontar
  // por `key` derrubaria também o que continua entre uma página e outra.
  static getDerivedStateFromProps({ resetKey }: BoundaryProps, state: BoundaryState) {
    return resetKey === state.resetKey ? null : { error: null, resetKey };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // Um defeito da própria tela segue adiante: recarregar não o consertaria.
    if (!(error instanceof ChunkLoadError)) throw error;
    return this.props.fallback;
  }
}

type PageChunkProps = {
  children: ReactNode;
  /** Telas sem a casca do app: o carregamento e o erro vêm na moldura das telas de acesso. */
  frame?: 'auth';
};

export function PageChunk({ children, frame }: PageChunkProps) {
  const { pathname } = useLocation();
  const framed = (content: ReactNode) =>
    frame === 'auth' ? <AuthLayout>{content}</AuthLayout> : content;

  return (
    <ChunkBoundary resetKey={pathname} fallback={framed(<PageLoadError />)}>
      {/* Uma fronteira por página: a troca de rota acontece numa transição, e uma fronteira já
          revelada seguraria a tela anterior em vez de avisar que a próxima está vindo. */}
      <Suspense key={pathname} fallback={framed(<PageLoading />)}>
        {/* As telas de acesso não têm a casca, e não animam. */}
        {frame ? children : <PageEnter>{children}</PageEnter>}
        <PageReady />
      </Suspense>
    </ChunkBoundary>
  );
}
