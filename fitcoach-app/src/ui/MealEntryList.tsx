import { Icon } from '@fitcore/brand/Icons';
import { useRef, useState, type PointerEvent } from 'react';
import { describeNutrition, moveEntry, nutritionOf, type FoodEntry } from '../domain/meals';

interface MealEntryListProps {
  entries: FoodEntry[];
  onChange: (entry: FoodEntry) => void;
  /** El alimento se soltó en la posición `target` de la lista. */
  onMove: (id: string, target: number) => void;
}

/** Arrastre en curso: qué alimento, dónde se tomó y cómo estaba la lista al tomarlo. */
interface Drag {
  id: string;
  startY: number;
  y: number;
  /** Alto y posición vertical de cada fila al empezar, en el orden de entonces. */
  rows: { id: string; top: number; height: number }[];
}

/** La posición donde caería el alimento: cuántas filas (sin contarlo) tienen su centro arriba del centro arrastrado. */
function targetIndex(drag: Drag): number {
  const dragged = drag.rows.find(({ id }) => id === drag.id);
  if (!dragged) return 0;
  const center = dragged.top + dragged.height / 2 + drag.y - drag.startY;
  return drag.rows.filter(({ id, top, height }) => id !== drag.id && top + height / 2 < center).length;
}

/** Alimentos de una comida; se ordenan arrastrando desde el ícono de la izquierda. */
export function MealEntryList({ entries, onChange, onMove }: MealEntryListProps) {
  const [drag, setDrag] = useState<Drag>();
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const target = drag ? targetIndex(drag) : 0;
  // Mientras se arrastra, la lista se ve como quedaría al soltar.
  const shown = drag ? moveEntry(entries, drag.id, target) : entries;

  /** Corrimiento de la fila arrastrada: sigue al dedo, descontando el lugar que ya ocupa en la lista reordenada. */
  const draggedOffset = (current: Drag): number => {
    const original = current.rows.find(({ id }) => id === current.id);
    if (!original) return 0;
    const firstTop = current.rows[0].top;
    const heights = new Map(current.rows.map(({ id, height }) => [id, height]));
    const newTop = firstTop + shown.slice(0, shown.findIndex(({ id }) => id === current.id)).reduce((total, { id }) => total + (heights.get(id) ?? 0), 0);
    return current.y - current.startY - (newTop - original.top);
  };

  const start = (id: string, event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const rows = entries.map((entry) => {
      const rect = rowRefs.current.get(entry.id)?.getBoundingClientRect();
      return { id: entry.id, top: rect?.top ?? 0, height: rect?.height ?? 0 };
    });
    setDrag({ id, startY: event.clientY, y: event.clientY, rows });
  };
  const moveTo = (event: PointerEvent<HTMLButtonElement>) => {
    const clientY = event.clientY;
    setDrag((current) => current && { ...current, y: clientY });
  };
  const end = () => {
    if (drag && target !== entries.findIndex(({ id }) => id === drag.id)) onMove(drag.id, target);
    setDrag(undefined);
  };

  return (
    <ul className="card session-history">
      {shown.map((entry) => {
        const dragging = drag?.id === entry.id;
        return (
          <li
            key={entry.id}
            ref={(element) => {
              if (element) rowRefs.current.set(entry.id, element);
              else rowRefs.current.delete(entry.id);
            }}
            className={dragging ? 'session-history-row meal-entry is-dragging' : 'session-history-row meal-entry'}
            style={dragging && drag ? { transform: `translateY(${draggedOffset(drag)}px)` } : undefined}
          >
            <button
              type="button"
              className="icon-button drag-handle"
              aria-label={`Mover ${entry.food.name}`}
              onPointerDown={(event) => start(entry.id, event)}
              onPointerMove={moveTo}
              onPointerUp={end}
              onPointerCancel={() => setDrag(undefined)}
            >
              <Icon name="grip" size="md" />
            </button>
            <span className="row-main row-stack">
              <span className="item-text">{entry.food.name}</span>
              <span className="muted small">
                {entry.amount.toLocaleString('es-CL')} {entry.food.unit} · {describeNutrition(nutritionOf(entry.food, entry.amount))}
              </span>
            </span>
            <button type="button" className="text-button" aria-label={`Cambiar ${entry.food.name}`} onClick={() => onChange(entry)}>
              Cambiar
            </button>
          </li>
        );
      })}
    </ul>
  );
}
