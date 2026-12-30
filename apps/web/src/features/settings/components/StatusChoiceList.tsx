import { Controller } from 'react-hook-form';
import { ChipCheckboxGroup } from '../../../components/ui/ChipCheckboxGroup';
import type { StatusChoiceListProps } from '../utils/types';

export const StatusChoiceList = ({ control, options, error, onChange }: StatusChoiceListProps) => (
  <Controller
    control={control}
    name="releaseStatuses"
    rules={{ onChange }}
    render={({ field }) => (
      <ChipCheckboxGroup
        label="Status que liberam"
        mono
        options={options}
        value={field.value}
        onValueChange={field.onChange}
        describedBy={error ? 'release-statuses-error' : undefined}
      />
    )}
  />
);
