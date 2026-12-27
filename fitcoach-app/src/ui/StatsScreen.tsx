import type { Training } from '@fitcore/training/ui/useTraining';
import { WeekStats } from '@fitcore/training/ui/WeekStats';
import type { BodyCheck } from '../domain/bodyChecks';
import type { FoodEntry } from '../domain/meals';
import type { Profile } from '../domain/types';
import { BodyCheckCard } from './BodyCheckCard';
import { HealthToday } from './HealthToday';
import { SessionHistory } from './SessionHistory';

interface StatsScreenProps {
  training: Training;
  profile: Profile;
  today: string;
  waterMl: number;
  checks: BodyCheck[];
  onSaveCheck: (check: BodyCheck) => void;
  /** Lo anotado hoy en Comidas, para el balance del día. */
  foodToday: FoodEntry[];
}

/** Cómo va la semana de entrenamiento, el control de peso y medidas, la salud del día y cada sesión. */
export function StatsScreen({ training, profile, today, waterMl, checks, onSaveCheck, foodToday }: StatsScreenProps) {
  return (
    <div className="screen home">
      <h1 className="title">Estadísticas</h1>
      <section className="exercise-section">
        <h2 className="section-title">Tu entrenamiento esta semana</h2>
        <WeekStats history={training.history} now={training.now} weeklyTarget={training.weeklyTarget ?? null} unit={training.unit} />
        <BodyCheckCard checks={checks} now={training.now} weightKg={profile.weightKg} sex={profile.sex} onSave={onSaveCheck} />
      </section>
      <HealthToday profile={profile} today={today} now={training.now} history={training.history} activeSession={training.session} waterMl={waterMl} foodEntries={foodToday} />
      <section className="exercise-section">
        <h2 className="section-title">Tu progreso</h2>
        <SessionHistory history={training.history} checks={checks} unit={training.unit} />
      </section>
    </div>
  );
}
