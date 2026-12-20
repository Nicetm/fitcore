import type { Training } from '@fitcore/training/ui/useTraining';
import { WeekStats } from '@fitcore/training/ui/WeekStats';
import type { Profile } from '../domain/types';
import { exerciseProgress } from '@fitcore/training/domain/progress';
import { ExerciseProgressList } from './ExerciseProgressList';
import { HealthToday } from './HealthToday';

interface StatsScreenProps {
  training: Training;
  profile: Profile;
  today: string;
  waterMl: number;
}

/** Cómo va la semana de entrenamiento y la salud del día. */
export function StatsScreen({ training, profile, today, waterMl }: StatsScreenProps) {
  return (
    <div className="screen home">
      <h1 className="title">Estadísticas</h1>
      <section className="exercise-section">
        <h2 className="section-title">Esta semana</h2>
        <WeekStats history={training.history} now={training.now} weeklyTarget={training.weeklyTarget ?? null} unit={training.unit} />
      </section>
      <HealthToday profile={profile} today={today} now={training.now} history={training.history} waterMl={waterMl} />
      <section className="exercise-section">
        <h2 className="section-title">Tu progreso</h2>
        <ExerciseProgressList progress={exerciseProgress(training.history)} unit={training.unit} />
      </section>
    </div>
  );
}
