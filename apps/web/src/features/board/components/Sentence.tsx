import { Fragment } from 'react';
import type { SentenceProps } from '../utils/types';

/** Junta como se fala: "a", "a e b", "a, b e c". */
export const Sentence = ({ items, last = ' e ', separator = ', ' }: SentenceProps) =>
  items.map((item, index) => (
    <Fragment key={index}>
      {index > 0 && (index === items.length - 1 ? last : separator)}
      {item}
    </Fragment>
  ));
