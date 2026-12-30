import { useId } from 'react';
import { Controller } from 'react-hook-form';
import { Switch } from '../../../components/ui/Switch';
import { HINT_CLASS } from '../utils/constants';
import type { AutomationSwitchProps } from '../utils/types';

export const AutomationSwitch = ({
  control,
  onChange,
  name,
  label,
  hint,
}: AutomationSwitchProps) => {
  const hintId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Controller
        control={control}
        name={name}
        rules={{ onChange }}
        render={({ field }) => (
          <Switch
            label={label}
            checked={field.value}
            onCheckedChange={field.onChange}
            onBlur={field.onBlur}
            ref={field.ref}
            describedBy={hint ? hintId : undefined}
          />
        )}
      />
      {hint && (
        <p id={hintId} className={HINT_CLASS}>
          {hint}
        </p>
      )}
    </div>
  );
};
