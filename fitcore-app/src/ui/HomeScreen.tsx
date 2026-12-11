import { PLACE_LABELS } from '@fitcore/shared/plan';
import { useState } from 'react';
import { isSameDay, nextTrainingDay, sessionsInWeekOf, weekDays, weekStreak } from '../domain/history';
import { repeatedPainZones } from '../domain/pain';
import { estimateMinutes, muscles, sessionLoads, type Plan, type PlannedExercise } from '../domain/routine';
import { activeDuration, countSets, sessionVolumeKg } from '../domain/session';
import type { PainReport, PlanPlace, Preferences, Session, TrainingSetup, WeightUnit, Zone } from '../domain/types';
import { ActionButton } from './ActionButton';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { formatClock, formatLongDate, formatPrescription, formatVolume, greeting } from './format';
import { ExerciseThumb, Icon } from './Icons';
import { ZONE_LABELS } from './labels';
import { Logo } from './Logo';
import { NextVisit } from './NextVisit';
import { Sheet } from './Sheet';
import { Stat } from './Stat';

interface HomeScreenProps {
  /** Rutina de hoy según el plan del trainer, ajustada por las molestias indicadas. */
  plan: Plan;
  setup: TrainingSetup;
  /** El plan se cargó desde la copia guardada (sin conexión). */
  offline: boolean;
  preferences: Preferences;
  history: Session[];
  activeSession?: Session;
  /** Sesión ya terminada hoy: el día queda cumplido y no se empieza otra rutina. */
  doneToday?: Session;
  unit: WeightUnit;
  now: number;
  onStart: () => void;
  onContinue: () => void;
  /** Vuelve a la sesión en curso directo en ese ejercicio. */
  onContinueAt: (exerciseIndex: number) => void;
  onFinish: () => void;
  onSelectPlace: (place: PlanPlace) => void;
  /** Molestia de hoy indicada desde la ficha de un ejercicio, antes de empezar. */
  onPain: (reports: PainReport[]) => void;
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
            <ActionButton icon="check" label="Entendido" onClick={() => onDismissPain(zone)} />
          </div>
        </section>
      ))}

      {props.doneToday ? (
        <DoneToday
          session={props.doneToday}
          nextDay={nextTrainingDay(now, weekSessions.length, setup.daysPerWeek)}
          nextRoutineName={props.plan.routine.name}
          unit={unit}
          now={now}
        />
      ) : (
        <TodayPlan {...props} sessionNumber={weekSessions.length + 1} />
      )}

      <div className="stats">
        <Stat icon="flame" value={weekStreak(history, now)} label="racha semanal" />
        <Stat icon="calendar" value={`${weekSessions.length}${setup.daysPerWeek === null ? '' : `/${setup.daysPerWeek}`}`} label="sesiones" />
        <Stat icon="dumbbell" value={formatVolume(weekVolume, unit)} label={`${unit} esta semana`} />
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
      <div className="account-heading">
        <h1 className="title">{offline ? 'Sin conexión' : 'Tu plan está en preparación'}</h1>
        <p className="muted small">
          {offline
            ? 'Conéctate a internet para descargar el plan que armó tu trainer.'
            : 'Tu trainer arma tu plan después de la evaluación. Cuando esté listo aparecerá aquí.'}
        </p>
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

interface DoneTodayProps {
  session: Session;
  nextDay: Date;
  nextRoutineName: string;
  unit: WeightUnit;
  now: number;
}

/** Día cumplido: resumen de la sesión de hoy y cuándo toca la siguiente. Una sesión por día. */
function DoneToday({ session, nextDay, nextRoutineName, unit, now }: DoneTodayProps) {
  const sets = countSets(session);
  return (
    <section className="hero">
      <div className="hero-top">
        <div className="hero-text">
          <p className="eyebrow">Hoy · {session.name}</p>
          <h2 className="hero-title">Entrenamiento listo</h2>
        </div>
        <span className="hero-icon">
          <Icon name="check" size="lg" />
        </span>
      </div>
      <div className="hero-meta">
        <span className="muted small with-icon">
          <Icon name="clock" />
          {formatClock(activeDuration(session, session.finishedAt ?? now))}
        </span>
        <span className="muted small with-icon">
          <Icon name="check" />
          {sets.done}/{sets.total} series
        </span>
        <span className="muted small with-icon">
          <Icon name="dumbbell" />
          {formatVolume(sessionVolumeKg(session), unit)} {unit}
        </span>
      </div>
      <NextVisit day={nextDay} routineName={nextRoutineName} now={now} />
    </section>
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
            <Icon name="dumbbell" size="lg" />
          </span>
        </div>
        <div className="hero-meta">
          <span className="muted small with-icon">
            <Icon name="clock" />
            {estimateMinutes(loads)} min · {loads.length} ejercicios
          </span>
          <button type="button" className="place-button" disabled={!canChoosePlace} onClick={() => setChoosingPlace(true)}>
            {PLACE_LABELS[activeSession?.placeId ?? plan.place]}
            {canChoosePlace && <Icon name="chevron" />}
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
                    exerciseId={exercise.id}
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
                    exerciseId={planned.exercise.id}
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
        <ActionButton icon="play" label={activeSession ? 'Continuar entrenamiento' : 'Empezar entrenamiento'} onClick={activeSession ? onContinue : onStart} />
        {activeSession && <ActionButton variant="ghost" icon="stop" label="Terminar sesión" onClick={onFinish} />}
      </div>

      {info && (
        <ExerciseInfoSheet
          planned={info}
          unit={unit}
          onClose={() => setInfo(undefined)}
          onPain={(reports) => {
            onPain(reports);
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

interface ExerciseRowProps {
  exerciseId: string;
  name: string;
  muscle: string;
  detail: string;
  onClick: () => void;
}

function ExerciseRow({ exerciseId, name, muscle, detail, onClick }: ExerciseRowProps) {
  return (
    <button type="button" className="row-card" onClick={onClick}>
      <ExerciseThumb exerciseId={exerciseId} muscle={muscle} />
      <span className="row-main row-stack">
        <span className="item-text">{name}</span>
        <span className="muted small row-detail">{detail}</span>
      </span>
      <Icon name="chevron" />
    </button>
  );
}

/** Ej.: «3 series · 40 kg × 8» o «3 series · 30 s», con el mismo formato que la pantalla de series. */
function describePlanned({ sets, exercise, prescription }: PlannedExercise, unit: WeightUnit): string {
  return `${sets} series · ${formatPrescription(exercise.measurement, prescription, unit)}`;
}
