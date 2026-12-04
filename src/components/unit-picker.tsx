import { OptionPicker } from '@/components/option-picker';
import { weightUnits, type WeightUnit } from '@/core/tracker';

const unitLabels: Record<WeightUnit, string> = {
  lb: 'Pounds (lb)',
  kg: 'Kilograms (kg)',
};

export const unitNames: Record<WeightUnit, string> = {
  lb: 'Pounds',
  kg: 'Kilograms',
};

type Props = {
  value?: WeightUnit;
  onChange: (unit: WeightUnit) => void;
  // Just "lb" and "kg", to sit at the end of a list row.
  compact?: boolean;
};

export function UnitPicker({ value, onChange, compact }: Props) {
  return (
    <OptionPicker
      options={weightUnits}
      labels={compact ? weightUnitsByName : unitLabels}
      accessibilityLabels={compact ? unitNames : undefined}
      accessibilityLabel="Weight unit"
      value={value}
      onChange={onChange}
      compact={compact}
    />
  );
}

const weightUnitsByName: Record<WeightUnit, string> = { lb: 'lb', kg: 'kg' };
