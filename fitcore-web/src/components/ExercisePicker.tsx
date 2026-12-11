import type { Exercise, Zone } from '@fitcore/shared/catalog';
import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';

/** Minúsculas y sin tildes, para que «biceps» encuentre «Bíceps». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

interface ExercisePickerProps {
  exercises: Exercise[];
  careZones: Zone[];
  onPick: (exercise: Exercise) => void;
}

/**
 * Agregar un ejercicio al plan: al tocar se despliega el catálogo agrupado por músculo,
 * y al escribir se filtra por nombre, grupo o músculo que trabaja.
 */
export function ExercisePicker({ exercises, careZones, onPick }: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  const index = useMemo(() => exercises.map((exercise) => ({ exercise, text: normalize(`${exercise.name} ${exercise.muscle} ${exercise.works.join(' ')}`) })), [exercises]);

  const groups = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const byMuscle = new Map<string, Exercise[]>();
    for (const { exercise, text } of index) {
      if (words.every((word) => text.includes(word))) byMuscle.set(exercise.muscle, [...(byMuscle.get(exercise.muscle) ?? []), exercise]);
    }
    return [...byMuscle].sort(([a], [b]) => a.localeCompare(b, 'es'));
  }, [index, query]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  const pick = (exercise: Exercise) => {
    onPick(exercise);
    setQuery('');
    setOpen(false);
  };

  const first = groups[0]?.[1][0];

  return (
    <div className="exercise-picker" ref={container}>
      <label className="picker-input">
        <Icon name="plus" />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && first) {
              event.preventDefault();
              pick(first);
            }
            if (event.key === 'Escape') setOpen(false);
          }}
          placeholder="Agregar ejercicio: elige de la lista o escribe para buscar"
          aria-label="Agregar ejercicio"
          aria-expanded={open}
        />
      </label>
      {open && (
        <div className="picker-results" role="listbox">
          {groups.length === 0 && <p className="muted small picker-empty">Ningún ejercicio coincide.</p>}
          {groups.map(([muscle, items]) => (
            <section key={muscle}>
              <h4 className="picker-group">
                {muscle} <span className="muted">{items.length}</span>
              </h4>
              {items.map((exercise) => {
                const media = exerciseMediaUrl(exercise.id);
                const demanding = exercise.stresses.some((zone) => careZones.includes(zone));
                return (
                  <button key={exercise.id} type="button" role="option" aria-selected={false} className="picker-option" onClick={() => pick(exercise)}>
                    {media ? <img className="picker-thumb" src={media} alt="" loading="lazy" /> : <span className="picker-thumb" aria-hidden="true" />}
                    <span>
                      <strong className={demanding ? 'accent' : undefined}>{exercise.name}</strong>
                      <span className="muted small block">
                        {exercise.works.join(', ')}
                        {demanding && ' · exige una zona a cuidar'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
