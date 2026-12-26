import { Icon } from '@fitcore/brand/Icons';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useState } from 'react';

export interface MenuOption {
  label: string;
  onSelect: () => void;
}

/** Menú de tres puntos junto al título de una pantalla: sus opciones se abren en una hoja, una por fila. */
export function HeaderMenu({ title, options }: { title: string; options: MenuOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="icon-button header-menu-button" aria-label={title} onClick={() => setOpen(true)}>
        <Icon name="more" size="lg" />
      </button>
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <div className="menu-list">
            {options.map(({ label, onSelect }) => (
              <button
                key={label}
                type="button"
                className="menu-item"
                onClick={() => {
                  setOpen(false);
                  onSelect();
                }}
              >
                <strong>{label}</strong>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}
