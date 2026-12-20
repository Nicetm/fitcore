import { HOME_EQUIPMENT } from '@fitcore/shared/catalog';
import { useState } from 'react';
import { AccountError } from '../account/account';
import { saveHomeEquipment } from '../account/homeEquipment';
import type { Equipment } from '@fitcore/training/domain/types';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { EQUIPMENT_LABELS } from '@fitcore/training/ui/labels';
import { Sheet } from '@fitcore/training/ui/Sheet';

interface HomeEquipmentSheetProps {
  initial: Equipment[];
  onSaved: (equipment: Equipment[]) => void;
  onClose: () => void;
}

/** El alumno marca lo que tiene en casa. Con eso su trainer le arma el plan de casa. */
export function HomeEquipmentSheet({ initial, onSaved, onClose }: HomeEquipmentSheetProps) {
  const [selected, setSelected] = useState<Equipment[]>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const toggle = (item: Equipment) =>
    setSelected((current) => (current.includes(item) ? current.filter((value) => value !== item) : [...current, item]));

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await saveHomeEquipment(selected);
      onSaved(selected);
    } catch (caught) {
      setError(caught instanceof AccountError ? caught.message : 'Ocurrió un error. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      title="Equipo en casa"
      subtitle="Marca lo que tienes. Tu coach lo ve al armar tu plan de casa; sin nada marcado, solo con tu peso corporal."
      onClose={onClose}
    >
      <div className="menu-list">
        {HOME_EQUIPMENT.map((item) => (
          <button
            key={item}
            type="button"
            className={selected.includes(item) ? 'menu-item is-on' : 'menu-item'}
            aria-pressed={selected.includes(item)}
            onClick={() => toggle(item)}
          >
            <span className="item-text">{EQUIPMENT_LABELS[item]}</span>
          </button>
        ))}
      </div>
      {error && <p className="account-error">{error}</p>}
      <div className="sheet-actions">
        <ActionButton icon="check" label={saving ? 'Guardando…' : 'Guardar'} disabled={saving} onClick={() => void save()} />
      </div>
    </Sheet>
  );
}
