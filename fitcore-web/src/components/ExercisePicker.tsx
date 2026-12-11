import type { Exercise, Zone } from '@fitcore/shared/catalog';
import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { useMemo, useState } from 'react';

const MAX_RESULTS = 12;

/** Minúsculas y sin tildes, para que «biceps» encuentre «Bíceps». */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

interface ExercisePickerProps {
  exercises: Exercise[];
  careZones: Zone[];
  onPick: (exercise: Exercise) => void;
}

/** Buscador para agregar un ejercicio del catálogo: por nombre, grupo o músculo que trabaja. */
export function ExercisePicker({ exercises, careZones, onPick }: ExercisePickerProps) {
  const [query, setQuery] = useState('');

  const index = useMemo(() => exercises.map((exercise) => ({ exercise, text: normalize(`${exercise.name} ${exercise.muscle} ${exercise.works.join(' ')}`) })), [exercises]);

  const results = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return index.filter(({ text }) => words.every((word) => text.includes(word))).slice(0, MAX_RESULTS).map(({ exercise }) => exercise);
  }, [index, query]);

  const pick = (exercise: Exercise) => {
    onPick(exercise);
    setQuery('');
  };

  return (
    <div className="exercise-picker">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && results[0]) {
            event.preventDefault();
            pick(results[0]);
          }
          if (event.key === 'Escape') setQuery('');
        }}
        placeholder="+ Agregar ejercicio: busca por nombre o músculo"
        aria-label="Buscar ejercicio para agregar"
      />
      {query.trim() !== '' && (
        <ul className="picker-results" role="listbox">
          {results.length === 0 && <li className="muted small picker-empty">Ningún ejercicio coincide.</li>}
          {results.map((exercise) => {
            const media = exerciseMediaUrl(exercise.id);
            const demanding = exercise.stresses.some((zone) => careZones.includes(zone));
            return (
              <li key={exercise.id} role="option" aria-selected={false}>
                <button type="button" className="picker-option" onClick={() => pick(exercise)}>
                  {media ? <img className="picker-thumb" src={media} alt="" loading="lazy" /> : <span className="picker-thumb" aria-hidden="true" />}
                  <span>
                    <strong className={demanding ? 'accent' : undefined}>{exercise.name}</strong>
                    <span className="muted small block">
                      {exercise.muscle} · {exercise.works.join(', ')}
                      {demanding && ' · exige una zona a cuidar'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
