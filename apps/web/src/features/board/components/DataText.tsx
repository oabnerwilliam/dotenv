import type { DataTextProps } from '../utils/types';

/** Nome de serviço, de branch ou chave de ticket: dado em mono, como foi gravado. */
export const DataText = ({ value }: DataTextProps) => <span className="font-mono">{value}</span>;
