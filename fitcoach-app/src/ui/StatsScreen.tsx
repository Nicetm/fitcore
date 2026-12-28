import type { Training } from '@fitcore/training/ui/useTraining';
import { WeekStats } from '@fitcore/training/ui/WeekStats';
import type { BodyCheck } from '../domain/bodyChecks';
import type { Profile } from '../domain/types';
import { BodyCheckCard } from './BodyCheckCard';
import { SessionHistory } from './SessionHistory';

interface StatsScreenProps {
  training: Training;
  profile: Profile;
  checks: BodyCheck[];
  onSaveCheck: (check: BodyCheck) => void;
}

/** Cómo va la semana de entrenamiento, el control de peso y medidas y cada sesión; lo de comer y el agua está en Salud. */
export function StatsScreen({ training, profile, checks, onSaveCheck }: StatsScreenProps) {
  return (
    <div className="screen home">
      <h1 className="title">Estadísticas</h1>
      <section className="exercise-section">
        <h2 className="section-title">Tu entrenamiento esta semana</h2>
        <WeekStats history={training.history} now={training.now} weeklyTarget={training.weeklyTarget ?? null} unit={training.unit} />
        <BodyCheckCard checks={checks} now={training.now} weightKg={profile.weightKg} sex={profile.sex} onSave={onSaveCheck} />
      </section>
      <section className="exercise-section">
        <h2 className="section-title">Tu progreso</h2>
        <SessionHistory history={training.history} checks={checks} unit={training.unit} />
      </section>
    </div>
  );
}
