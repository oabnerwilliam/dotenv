import { Skeleton } from '../../../components/ui/Skeleton';

/** O que as telas da casca mostram enquanto a lista de projetos não chega. */
export const ProjectsLoading = () => (
  <>
    <h1 className="sr-only">Projeto</h1>
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <span className="sr-only">Carregando projetos</span>
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-3.5 w-40 max-w-[60%]" />
        <Skeleton className="h-[34px] w-[220px] max-w-[80%]" />
      </div>
      <div className="flex min-h-[560px] w-full items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface-2 p-5 md:p-8">
        <div className="flex w-full max-w-[520px] flex-col items-start gap-4">
          <Skeleton className="h-10 w-[70%]" />
          <Skeleton className="h-[34px] w-[55%]" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-[80%]" />
        </div>
      </div>
    </div>
  </>
);
