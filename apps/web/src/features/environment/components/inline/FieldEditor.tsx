import type { FieldEditorProps } from '../../utils/types';

// O editor é desenhado por um componente, e não chamado direto: o que ele recebe lê referências,
// que só podem ser lidas em eventos, nunca durante o desenho.
export const FieldEditor = <T,>({ render, ...props }: FieldEditorProps<T>) => render(props);
