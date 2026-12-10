import { PLACE_LABELS } from '@fitcore/shared/plan';
import { useState } from 'react';
import { isSameDay, sessionsInWeekOf, weekDays, weekStreak } from '../domain/history';
import { repeatedPainZones } from '../domain/pain';
import { estimateMinutes, muscles, sessionLoads, type Plan, type PlannedExercise } from '../domain/routine';
import { countSets, sessionVolumeKg } from '../domain/session';
import type { PainReport, PlanPlace, Preferences, Session, TrainingSetup, WeightUnit, Zone } from '../domain/types';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { formatLongDate, formatVolume, formatWeight, greeting } from './format';
import { Icon, MuscleIcon, type IconName } from './Icons';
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
  /** Vuelve a la sesión en curso directo en ese ejercicio. */
  onContinueAt: (exerciseIndex: number) => void;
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

      <TodayPlan {...props} sessionNumber={weekSessions.length + 1} />

      <div className="stats">
        <Stat icon="flame" value={weekStreak(history, now)} label="racha semanal" />
        <Stat icon="calendar" value={`${weekSessions.length}${setup.daysPerWeek === null ? '' : `/${setup.daysPerWeek}`}`} label="sesiones" />
        <Stat icon="dumbbell" value={formatVolume(weekVolume, unit)} label={`${unit} esta semana`} />
      </div>
    </div>
  );
}

function Stat({ icon, value, label }: { icon: IconName; value: string | number; label: string }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <strong className="stat-value">{value}</strong>
        <Icon name={icon} size={18} />
      </div>
      <span className="stat-label">{label}</span>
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
        const future = !today && day.getTime() > now;
        const className = ['week-day', trained && 'is-done', today && 'is-today', future && 'is-future'].filter(Boolean).join(' ');
        return (
          <div key={day.getTime()} className={className}>
            <span>{WEEKDAY_INITIALS[index]}</span>
            <strong className="week-number">{day.getDate()}</strong>
          </div>
        );
      })}
    </div>
  );
}

/** Rutina de hoy: tarjeta resumen, lista de ejercicios y acción principal. */
function TodayPlan(props: HomeScreenProps & { sessionNumber: number }) {
  const { plan, setup, activeSession, unit, sessionNumber, onStart, onContinue, onContinueAt, onFinish, onSelectPlace, onPain } = props;
  const [info, setInfo] = useState<PlannedExercise>();
  const [choosingPlace, setChoosingPlace] = useState(false);
  const target = setup.daysPerWeek;
  const label = target === null ? 'Hoy' : sessionNumber <= target ? `Hoy · Sesión ${sessionNumber} de ${target}` : 'Hoy · Sesión extra';
  const places = setup.plans.map(({ place }) => place);
  const canChoosePlace = activeSession === undefined && places.length > 1;
  const loads = activeSession ? sessionLoads(activeSession) : plan.exercises;
  const progress = activeSession && countSets(activeSession);
  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <>
      <section className="hero">
        <div className="hero-top">
          <div className="hero-text">
            <p className="eyebrow hero-status">
              {activeSession && <span className="live-dot" aria-hidden="true" />}
              {activeSession ? 'En curso' : label}
            </p>
            <h2 className="hero-title">{activeSession?.name ?? plan.routine.name}</h2>
          </div>
          <span className="hero-icon">
            <Icon name="dumbbell" size={44} />
          </span>
        </div>
        <div className="hero-meta">
          <span className="muted small with-icon">
            <Icon name="clock" size={16} />
            {estimateMinutes(loads)} min · {loads.length} ejercicios
          </span>
          <button type="button" className="place-button" disabled={!canChoosePlace} onClick={() => setChoosingPlace(true)}>
            {PLACE_LABELS[activeSession?.placeId ?? plan.place]}
            {canChoosePlace && <Icon name="chevron" size={14} />}
          </button>
        </div>
        <div className="chips">
          {muscles(loads).map((muscle) => (
            <span key={muscle} className="chip">
              {muscle}
            </span>
          ))}
        </div>
        {activeSession && (
          <div className="progress" aria-label={`Avance ${percent}%`}>
            <span className="progress-track">
              <i style={{ width: `${percent}%` }} />
            </span>
            <span className="muted small">{percent}%</span>
          </div>
        )}
      </section>

      <section className="exercise-section">
        <h2 className="section-title">Ejercicios del entrenamiento</h2>
        <ul className="row-list">
          {activeSession
            ? activeSession.exercises.map(({ exercise, sets }, index) => (
                <li key={exercise.id}>
                  <ExerciseRow
                    name={exercise.name}
                    muscle={exercise.muscle}
                    detail={`${sets.filter((set) => set.done).length}/${sets.length} series`}
                    onClick={() => onContinueAt(index)}
                  />
                </li>
              ))
            : plan.exercises.map((planned) => (
                <li key={planned.slotId}>
                  <ExerciseRow
                    name={planned.exercise.name}
                    muscle={planned.exercise.muscle}
                    detail={describePlanned(planned, unit)}
                    onClick={() => setInfo(planned)}
                  />
                </li>
              ))}
        </ul>
        {!activeSession &&
          plan.removedForPain.map(({ name, zone }) => (
            <p key={name} className="muted small">
              Hoy no incluimos {name}: no hay una alternativa con tu equipo que no exija {ZONE_LABELS[zone].toLowerCase()}.
            </p>
          ))}
      </section>

      <div className="hero-actions">
        {activeSession && (
          <button type="button" className="button button-ghost" onClick={onFinish}>
            Terminar
          </button>
        )}
        <button type="button" className="button button-primary button-grow with-icon" onClick={activeSession ? onContinue : onStart}>
          <Icon name="play" size={18} />
          {activeSession ? 'Continuar entrenamiento' : 'Empezar entrenamiento'}
        </button>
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
    </>
  );
}

function ExerciseRow({ name, muscle, detail, onClick }: { name: string; muscle: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="row-card" onClick={onClick}>
      <MuscleIcon muscle={muscle} />
      <span className="item-text row-main">{name}</span>
      <span className="muted small row-detail">{detail}</span>
      <Icon name="chevron" size={18} />
    </button>
  );
}

/** Ej.: "3 × 8 · 40 kg" o "3 × 30 s". */
function describePlanned({ sets, exercise, prescription }: PlannedExercise, unit: WeightUnit): string {
  const volume = `${sets} × ${exercise.measurement === 'time' ? `${prescription.value} s` : prescription.value}`;
  return exercise.measurement === 'load' ? `${volume} · ${formatWeight(prescription.weightKg, unit)}` : volume;
}
