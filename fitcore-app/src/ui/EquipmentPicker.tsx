import { ALL_EQUIPMENT, HOME_EQUIPMENT } from '../domain/exercises';
import type { Equipment, PlaceKind } from '../domain/types';
import { Pills, toggleValue } from './Choices';
import { EQUIPMENT_LABELS } from './labels';

interface EquipmentPickerProps {
  kind: PlaceKind;
  equipment: Equipment[];
  onChange: (equipment: Equipment[]) => void;
}

/** Gimnasio: se desmarca lo que falta. Casa o aire libre: se marca lo que hay. */
export function EquipmentPicker({ kind, equipment, onChange }: EquipmentPickerProps) {
  const available = kind === 'gym' ? ALL_EQUIPMENT : HOME_EQUIPMENT;
  return (
    <>
      <Pills
        options={available.map((value) => ({ value, label: EQUIPMENT_LABELS[value] }))}
        selected={equipment}
        onToggle={(value) => onChange(toggleValue(equipment, value))}
      />
      <p className="muted small">
        {kind === 'gym'
          ? 'Desmarca lo que no tenga tu gimnasio.'
          : equipment.length === 0
            ? 'Sin equipo: entrenarás con tu peso corporal.'
            : 'Los ejercicios con peso corporal siempre están disponibles.'}
      </p>
    </>
  );
}
