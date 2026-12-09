import { PLACE_LABELS } from '@fitcore/shared/plan';
import { useState } from 'react';
import { isSameDay, sessionsInWeekOf, weekDays, weekStreak } from '../domain/history';
import { repeatedPainZones } from '../domain/pain';
import { estimateMinutes, muscles, sessionLoads, type Plan, type PlannedExercise } from '../domain/routine';
import { sessionVolumeKg } from '../domain/session';
import type { PainReport, PlanPlace, Preferences, Session, TrainingSetup, WeightUnit, Zone } from '../domain/types';
import { CoverImage, HOME_HERO_IMAGE } from './CoverImage';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { formatLongDate, formatVolume, formatWeight, greeting } from './format';
import { ZONE_LABELS } from './labels';
import { Logo } from './Logo';
import { Sheet } from './Sheet';

interface HomeScreenProps {
  /** Rutina de hoy según el plan del trainer, ajustada por las molestias indicadas. */
  plan: Plan;
  setup: TrainingSetup;
  /** El plan se cargó desde la copia guardada (sin conexión). */
  offline: boolean;
  preferences: Preferences;
  history: Session[];
  activeSession?: Session;
  unit: WeightUnit;
  now: number;
  onStart: () => void;
  onContinue: () => void;
  onFinish: () => void;
  onSelectPlace: (place: PlanPlace) => void;
  /** Molestia de hoy indicada desde la ficha de un ejercicio, antes de empezar. */
  onPain: (report: PainReport) => void;
  onDismissPain: (zone: Zone) => void;
}

const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function HomeScreen(props: HomeScreenProps) {
  const { setup, preferences, history, unit, now, offline, onDismissPain } = props;
  const weekSessions = sessionsInWeekOf(history, now);
  const weekVolume = weekSessions.reduce((total, session) => total + sessionVolumeKg(session), 0);
  const painZones = repeatedPainZones(history, [...setup.careZones, ...preferences.dismissedPainAlerts]);

  return (
    <div className="screen home">
      <header className="home-header">
        <p className="eyebrow">{formatLongDate(now)}</p>
        <h1 className="title">{greeting(now)}</h1>
      </header>

      <WeekStrip history={history} now={now} />

      {offline && <p className="banner">Sin conexión: usas la última versión de tu plan que se descargó.</p>}

      {painZones.map((zone) => (
        <section key={zone} className="pain-alert">
          <p>
            Te ha molestado <strong>{ZONE_LABELS[zone].toLowerCase()}</strong> en tus últimas 3 sesiones. Coméntalo con tu trainer y, si sigue, consulta
            con un profesional de la salud.
          </p>
          <div className="pain-alert-actions">
            <button type="button" className="button button-primary button-grow" onClick={() => onDismissPain(zone)}>
              Entendido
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
            {weekSessions.length}
            {setup.daysPerWeek !== null && `/${setup.daysPerWeek}`}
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

/** Aún no hay plan: el trainer lo arma en la web después de la evaluación. */
export function NoPlanScreen({ offline }: { offline: boolean }) {
  return (
    <div className="screen account">
      <div className="account-brand">
        <Logo size={72} />
      </div>
      <h1 className="title">{offline ? 'Sin conexión' : 'Tu plan está en preparación'}</h1>
      <p className="muted">
        {offline
          ? 'Conéctate a internet para descargar el plan que armó tu trainer.'
          : 'Tu trainer arma tu plan después de la evaluación. Cuando esté listo aparecerá aquí.'}
      </p>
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
  const { plan, setup, activeSession, unit, sessionNumber, onStart, onContinue, onFinish, onSelectPlace, onPain } = props;
  const [info, setInfo] = useState<PlannedExercise>();
  const [choosingPlace, setChoosingPlace] = useState(false);
  const target = setup.daysPerWeek;
  const label = target === null ? 'Hoy' : sessionNumber <= target ? `Hoy · Sesión ${sessionNumber} de ${target}` : 'Hoy · Sesión extra';
  const places = setup.plans.map(({ place }) => place);
  const canChoosePlace = activeSession === undefined && places.length > 1;
  const loads = activeSession ? sessionLoads(activeSession) : plan.exercises;

  return (
    <section className="hero">
      <CoverImage src={HOME_HERO_IMAGE} className="cover" />
      <div className="hero-content">
        <p className="eyebrow accent">{activeSession ? 'En curso' : label}</p>
        <h2 className="hero-title">{activeSession?.name ?? plan.routine.name}</h2>
        <div className="hero-meta">
          <span className="muted small">
            {estimateMinutes(loads)} min · {loads.length} ejercicios
          </span>
          <button type="button" className="place-button" disabled={!canChoosePlace} onClick={() => setChoosingPlace(true)}>
            {PLACE_LABELS[activeSession?.placeId ?? plan.place]}
            {canChoosePlace && ' ▾'}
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
                <li key={planned.slotId}>
                  <button type="button" className="hero-exercise" onClick={() => setInfo(planned)}>
                    <span>{planned.exercise.name}</span>
                    <span className="muted">{describePlanned(planned, unit)} ›</span>
                  </button>
                </li>
              ))}
        </ul>
        {!activeSession &&
          plan.removedForPain.map(({ name, zone }) => (
            <p key={name} className="muted small">
              Hoy no incluimos {name}: no hay una alternativa con tu equipo que no exija {ZONE_LABELS[zone].toLowerCase()}.
            </p>
          ))}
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
          unit={unit}
          onClose={() => setInfo(undefined)}
          onPain={(report) => {
            onPain(report);
            setInfo(undefined);
          }}
        />
      )}

      {choosingPlace && (
        <Sheet title="¿Dónde entrenas hoy?" subtitle="Tu trainer armó un plan para cada lugar." onClose={() => setChoosingPlace(false)}>
          <div className="menu-list">
            {places.map((place) => (
              <button
                key={place}
                type="button"
                className={place === plan.place ? 'menu-item is-on' : 'menu-item'}
                onClick={() => {
                  onSelectPlace(place);
                  setChoosingPlace(false);
                }}
              >
                <strong>{PLACE_LABELS[place]}</strong>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </section>
  );
}

/** Ej.: "3 × 8 · 40 kg" o "3 × 30 s". */
function describePlanned({ sets, exercise, prescription }: PlannedExercise, unit: WeightUnit): string {
  const volume = `${sets} × ${exercise.measurement === 'time' ? `${prescription.value} s` : prescription.value}`;
  return exercise.measurement === 'load' ? `${volume} · ${formatWeight(prescription.weightKg, unit)}` : volume;
}
