import { Icon, type IconName, type IconSize } from '@fitcore/brand/Icons';
import { exerciseMediaUrl } from '@fitcore/shared/exerciseMedia';
import { useState } from 'react';

/** Ícono por grupo muscular del catálogo, hasta que haya imágenes de cada ejercicio. */
const MUSCLE_ICONS: Record<string, IconName> = {
  Pecho: 'barbell',
  Espalda: 'pullup',
  Hombros: 'press',
  Piernas: 'legs',
  'Femorales y glúteos': 'kettlebell',
  Brazos: 'curl',
  Core: 'core',
};

function MuscleIcon({ muscle, size = 'md' }: { muscle: string; size?: IconSize }) {
  return (
    <span className="thumb" aria-hidden="true">
      <Icon name={MUSCLE_ICONS[muscle] ?? 'dumbbell'} size={size} />
    </span>
  );
}

/** Miniatura del ejercicio: su animación si existe y carga; si no, el ícono de su grupo muscular. */
export function ExerciseThumb({ exerciseId, muscle, size = 'md' }: { exerciseId: string; muscle: string; size?: IconSize }) {
  const url = exerciseMediaUrl(exerciseId);
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <MuscleIcon muscle={muscle} size={size} />;
  return (
    <span className="thumb thumb-media" aria-hidden="true">
      <img src={url} alt="" onError={() => setFailed(true)} />
    </span>
  );
}
