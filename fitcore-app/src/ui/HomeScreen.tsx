import { useState } from 'react';
import { activePlace } from '../domain/adaptation';
import { isSameDay, sessionsInWeekOf, weekDays, weekStreak } from '../domain/history';
import { repeatedPainZones } from '../domain/pain';
import { estimateMinutes, muscles, sessionLoads, type Plan, type PlannedExercise } from '../domain/routine';
import { sessionVolumeKg } from '../domain/session';
import type { Exercise, PainReport, Profile, Session, WeightUnit, Zone } from '../domain/types';
import { CoverImage, HOME_HERO_IMAGE } from './CoverImage';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { formatLongDate, formatVolume, formatWeight, greeting } from './format';
import { REASON_TEXT, ZONE_LABELS } from './labels';
import { Sheet } from './Sheet';

interface HomeScreenProps {
  /** Rutina de hoy ya adaptada al perfil y al lugar en uso. */
  plan: Plan;
  profile: Profile;
  history: Session[];
  activeSession?: Session;
  unit: WeightUnit;
  now: number;
  onStart: () => void;
  onContinue: () => void;
  onFinish: () => void;
  onSelectPlace: (placeId: string) => void;
  /** Molestia de hoy indicada desde la ficha de un ejercicio, antes de empezar. */
  onPain: (report: PainReport) => void;
  onCareZone: (zone: Zone) => void;
  onDismissPain: (zone: Zone) => void;
}

const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function HomeScreen(props: HomeScreenProps) {
  const { profile, history, unit, now, onCareZone, onDismissPain } = props;
  const weekSessions = sessionsInWeekOf(history, now);
  const weekVolume = weekSessions.reduce((total, session) => total + sessionVolumeKg(session), 0);
  const painZones = repeatedPainZones(history, [...profile.careZones, ...profile.dismissedPainAlerts]);

  return (
    <div className="screen home">
      <header className="home-header">
        <p className="eyebrow">{formatLongDate(now)}</p>
        <h1 className="title">{greeting(now)}</h1>
      </header>

      <WeekStrip history={history} now={now} />

      {painZones.map((zone) => (
        <section key={zone} className="pain-alert">
          <p>
            Te ha molestado <strong>{ZONE_LABELS[zone].toLowerCase()}</strong> en tus últimas 3 sesiones. Te recomendamos consultar con un
            profesional de la salud.
          </p>
          <div className="pain-alert-actions">
            <button type="button" className="button button-ghost" onClick={() => onDismissPain(zone)}>
              Ahora no
            </button>
            <button type="button" className="button button-primary button-grow" onClick={() => onCareZone(zone)}>
              Cuidar esta zona siempre
            </button>
          </div>
        </section>
      ))}

      <TodayCard {...props} sessionNumber={weekSessions.length + 1} />

      <div className="stats">
        <div className="stat">
          <strong className="stat-value accent">{weekStreak(history, now)}</strong>
          <span className="stat-label">semanas de racha</span>
        </div>
        <div className="stat">
          <strong className="stat-value">
            {weekSessions.length}/{profile.daysPerWeek}
          </strong>
          <span className="stat-label">sesiones semana</span>
        </div>
        <div className="stat">
          <strong className="stat-value">{formatVolume(weekVolume, unit)}</strong>
          <span className="stat-label">{unit} esta semana</span>
        </div>
      </div>
    </div>
  );
}

function WeekStrip({ history, now }: { history: Session[]; now: number }) {
  return (
    <div className="week">
      {weekDays(now).map((day, index) => {
        const trained = history.some((session) => isSameDay(day, session.startedAt));
        const today = isSameDay(day, now);
        const className = ['week-day', trained && 'is-done', today && 'is-today'].filter(Boolean).join(' ');
        return (
          <div key={day.getTime()} className={className}>
            <span className="week-initial">{WEEKDAY_INITIALS[index]}</span>
            <span className="week-number">{day.getDate()}</span>
          </div>
        );
      })}
    </div>
  );
}

function TodayCard(props: HomeScreenProps & { sessionNumber: number }) {
  const { plan, profile, activeSession, unit, sessionNumber, onStart, onContinue, onFinish, onSelectPlace, onPain } = props;
  const [info, setInfo] = useState<PlannedExercise>();
  const [choosingPlace, setChoosingPlace] = useState(false);
  const target = profile.daysPerWeek;
  const label = sessionNumber <= target ? `Hoy · Sesión ${sessionNumber} de ${target}` : 'Hoy · Sesión extra';
  const place = profile.places.find(({ id }) => id === (activeSession?.placeId ?? profile.activePlaceId)) ?? activePlace(profile);
  const loads = activeSession ? sessionLoads(activeSession) : plan.exercises;

  return (
    <section className="hero">
      <CoverImage src={HOME_HERO_IMAGE} className="cover" />
      <div className="hero-content">
        <p className="eyebrow accent">{activeSession ? 'En curso' : label}</p>
        <h2 className="hero-title">{activeSession?.name ?? plan.workout.name}</h2>
        <div className="hero-meta">
          <span className="muted small">
            {estimateMinutes(loads)} min · {loads.length} ejercicios
          </span>
          <button
            type="button"
            className="place-button"
            disabled={activeSession !== undefined || profile.places.length < 2}
            onClick={() => setChoosingPlace(true)}
          >
            {place.name}
            {!activeSession && profile.places.length > 1 && ' ▾'}
          </button>
        </div>
        <div className="chips">
          {muscles(loads).map((muscle) => (
            <span key={muscle} className="chip">
              {muscle}
            </span>
          ))}
        </div>
        <ul className="hero-exercises">
          {activeSession
            ? activeSession.exercises.map(({ exercise, sets }) => (
                <li key={exercise.id} className="hero-exercise">
                  <span>{exercise.name}</span>
                  <span className="muted">
                    {sets.filter((set) => set.done).length}/{sets.length} series
                  </span>
                </li>
              ))
            : plan.exercises.map((planned) => (
                <li key={planned.exercise.id}>
                  <button type="button" className="hero-exercise" onClick={() => setInfo(planned)}>
                    <span>{planned.exercise.name}</span>
                    <span className="muted">{describePlanned(planned, unit)} ›</span>
                  </button>
                </li>
              ))}
        </ul>
        {!activeSession && plan.omitted.length > 0 && (
          <p className="muted small">
            Hoy no incluimos {[...new Set(plan.omitted.map(({ exercise }) => exercise.muscle.toLowerCase()))].join(', ')}:{' '}
            {REASON_TEXT[plan.omitted[0].reason](omittedZones(plan.omitted[0].exercise, profile.careZones))}.
          </p>
        )}
        {activeSession ? (
          <div className="hero-actions">
            <button type="button" className="button button-ghost" onClick={onFinish}>
              Terminar
            </button>
            <button type="button" className="button button-primary button-grow" onClick={onContinue}>
              Continuar entrenamiento
            </button>
          </div>
        ) : (
          <div className="hero-actions">
            <button type="button" className="button button-primary button-grow" onClick={onStart}>
              Empezar entrenamiento
            </button>
          </div>
        )}
      </div>

      {info && (
        <ExerciseInfoSheet
          planned={info}
          careZones={profile.careZones}
          unit={unit}
          onClose={() => setInfo(undefined)}
          onPain={(report) => {
            onPain(report);
            setInfo(undefined);
          }}
        />
      )}

      {choosingPlace && (
        <Sheet title="¿Dónde entrenas hoy?" subtitle="La rutina se arma con el equipo de ese lugar. Edita los lugares en Perfil." onClose={() => setChoosingPlace(false)}>
          <div className="menu-list">
            {profile.places.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                className={candidate.id === profile.activePlaceId ? 'menu-item is-on' : 'menu-item'}
                onClick={() => {
                  onSelectPlace(candidate.id);
                  setChoosingPlace(false);
                }}
              >
                <strong>{candidate.name}</strong>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}

function omittedZones(exercise: Exercise, careZones: Zone[]): string {
  return exercise.stresses
    .filter((zone) => careZones.includes(zone))
    .map((zone) => ZONE_LABELS[zone].toLowerCase())
    .join(', ');
}

/** Ej.: "3 × 8 · 40 kg" o "3 × 30 s". */
function describePlanned({ sets, exercise, prescription }: PlannedExercise, unit: WeightUnit): string {
  const volume = `${sets} × ${exercise.measurement === 'time' ? `${prescription.value} s` : prescription.value}`;
  return exercise.measurement === 'load' ? `${volume} · ${formatWeight(prescription.weightKg, unit)}` : volume;
}
