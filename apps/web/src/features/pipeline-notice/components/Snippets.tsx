import { ChipRadioGroup } from '../../../components/ui/ChipRadioGroup';
import { useSnippets } from '../hooks/useSnippets';
import type { SnippetsProps } from '../utils/types';
import { CopyButton } from './CopyButton';

/**
 * Os trechos prontos para colar no pipeline, um por plataforma. Os nomes e o texto vêm da API
 * (o front não conhece marcas). O trecho nunca leva o token: os que usam token citam o segredo
 * `ENV_INGEST_TOKEN`, e os feitos para avisar sem token não citam segredo nenhum.
 */
export const Snippets = ({ snippets }: SnippetsProps) => {
  const { current, options, choose } = useSnippets({ snippets });
  if (!current) return null;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-normal text-fg-soft">
        Troque <span className="font-mono">NOME_DO_AMBIENTE</span> e{' '}
        <span className="font-mono">NOME_DO_SERVICO</span>. Nos trechos que usam token, cadastre-o
        no pipeline como o segredo <span className="font-mono">ENV_INGEST_TOKEN</span>: o trecho
        nunca leva o token. Os trechos para avisar sem token não precisam de segredo.
      </p>
      <ChipRadioGroup
        label="Plataforma do pipeline"
        value={current.id}
        onValueChange={choose}
        options={options}
      />
      {/* Focável de propósito: um bloco que rola precisa ser alcançado pelo teclado. */}
      <pre
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label={`Trecho para ${current.label}`}
        className="max-h-[340px] overflow-auto rounded-md border border-line bg-bg p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre text-fg"
      >
        {current.code}
      </pre>
      <CopyButton text={current.code} label="Copiar trecho" />
    </div>
  );
};
