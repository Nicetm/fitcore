import { Icon, type IconName } from '@fitcore/brand/Icons';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';

export interface MenuOption {
  icon: IconName;
  label: string;
  onSelect: () => void;
}

/**
 * Menú de tres puntos: sus opciones se abren en una hoja como botones naranjos con ícono. Una sola opción va junto a
 * «Cerrar»; varias, de a dos por fila sobre «Cerrar».
 */
export function HeaderMenu({ title, subtitle, options }: { title: string; subtitle?: string; options: MenuOption[] }) {
  const [open, setOpen] = useState(false);
  const button = ({ icon, label, onSelect }: MenuOption) => (
    <ActionButton
      key={label}
      icon={icon}
      label={label}
      width={options.length === 1 ? 'grow' : 'block'}
      onClick={() => {
        setOpen(false);
        onSelect();
      }}
    />
  );
  return (
    <>
      <button type="button" className="icon-button header-menu-button" aria-label={title} onClick={() => setOpen(true)}>
        <Icon name="more" size="md" />
      </button>
      {open && (
        <Sheet title={title} subtitle={subtitle} onClose={() => setOpen(false)} action={options.length === 1 ? button(options[0]) : undefined}>
          {options.length > 1 && <div className="grid-2 menu-buttons">{options.map(button)}</div>}
        </Sheet>
      )}
    </>
  );
}
