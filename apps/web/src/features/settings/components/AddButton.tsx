import { Plus } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../../components/ui/Button';
import type { AddButtonProps } from '../utils/types';

export const AddButton = ({ label, blocked, onClick }: AddButtonProps) => {
  const reasonId = useId();

  return (
    <>
      <Button
        variant="ghost"
        aria-disabled={blocked ? true : undefined}
        aria-describedby={blocked ? reasonId : undefined}
        className="w-full border-dashed"
        onClick={() => {
          if (!blocked) onClick();
        }}
      >
        <Plus aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" />
        {label}
      </Button>
      {blocked && (
        <p id={reasonId} className="text-[13.5px] text-fg-muted">
          {blocked}
        </p>
      )}
    </>
  );
};
