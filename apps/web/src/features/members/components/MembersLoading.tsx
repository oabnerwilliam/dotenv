import { INVITE_ROWS, MEMBER_ROWS } from '../utils/constants';
import { SkeletonPanel } from './SkeletonPanel';

/** O que a tela mostra enquanto as listas não chegam. */
export const MembersLoading = () => (
  <div role="status" aria-busy="true" className="flex flex-col gap-5">
    <span className="sr-only">Carregando membros</span>
    <SkeletonPanel titleWidth="w-40" rows={MEMBER_ROWS} avatar />
    <SkeletonPanel titleWidth="w-[180px]" rows={INVITE_ROWS} />
  </div>
);
