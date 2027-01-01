import { describeWeekdays, PLACE_LABELS } from '@fitcore/shared/plan';
import { useState, type ReactNode } from 'react';
import { isSameDay, weekDays } from '../domain/history';
import { routinesPlannedOn, type DayStatus, type Upcoming } from '../domain/schedule';
import { repeatedPainZones } from '../domain/pain';
import { estimateMinutes, muscles, planFor, sessionLoads, type Plan, type PlannedExercise } from '../domain/routine';
import { activeDuration, countSets, sessionVolumeKg } from '../domain/session';
import type { MovedDay, PainReport, PlanPlace, PlanRoutine, Preferences, Session, TrainingSetup, WeightUnit, Zone } from '../domain/types';
import { ActionButton } from './ActionButton';
import { DayDetailSheet } from './DayDetailSheet';
import { ExerciseInfoSheet } from './ExerciseInfoSheet';
import { capitalize, formatClock, formatLongDate, formatPrescription, formatSetCount, formatVolume, greeting } from './format';
import { Icon } from '@fitcore/brand/Icons';
import { useHumanCoach } from './coach';
import { ExerciseThumb } from './ExerciseThumb';
import { ZONE_LABELS } from './labels';
import { NextVisit } from './NextVisit';
import { Sheet } from './Sheet';
import { WeekStats } from './WeekStats';

interface HomeScreenProps {
  /** Rutina que toca ahora según el plan del trainer, ajustada por las molestias; no hay si el día está cumplido o es de descanso. */
  plan?: Plan;
  /** Qué toca hoy según los días que asignó el trainer. */
  day: DayStatus;
  /** Días por semana: los del plan o, sin días asignados, los acordados en la evaluación. */
  weeklyTarget: number | null;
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
  /** Vuelve a la última sesión de hoy si se terminó antes de tiempo; sin esto no se ofrece. */
  onResumeFinished?: (session: Session) => void;
  onSelectPlace: (place: PlanPlace) => void;
  /** Molestia de hoy indicada desde la ficha de un ejercicio, antes de empezar. */
  onPain: (reports: PainReport[]) => void;
  onDismissPain: (zone: Zone) => void;
  /** La semana marca los días con rutina asignada y cada día abre lo que se hizo o toca ese día (FitCoach). */
  showWeekDetail?: boolean;
  /** Permite hacer hoy otra rutina del plan en lugar de la asignada (FitCoach); sin esto, el nombre no es un selector. */
  onSelectRoutine?: (routine: PlanRoutine) => void;
  /** Pasa lo de hoy a uno de los `freeDays` (FitCoach); sin esto, no se ofrece «Cambiar día». */
  onMoveDay?: (target: Date) => void;
  freeDays?: Date[];
  /** Racha, días y volumen de la semana bajo lo de hoy; FitCoach los muestra en su pestaña de estadísticas. */
  showWeekStats?: boolean;
  /** Nombre para el saludo («Buenas tardes, Juan»). */
  userName?: string;
  /** Botón extra junto al saludo (p. ej. el control por voz de FitCoach). */
  headerAction?: ReactNode;
}

const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function HomeScreen(props: HomeScreenProps) {
  const { plan, day, weeklyTarget, setup, preferences, history, activeSession, unit, now, offline, onDismissPain, showWeekStats = true, showWeekDetail = false } = props;
  const humanCoach = useHumanCoach();
  const painZones = repeatedPainZones(history, [...setup.careZones, ...preferences.dismissedPainAlerts]);
  /** Con el día cumplido o de descanso en un lugar, igual puede entrenar en el otro (p. ej. el plan de casa). */
  const shownPlace = planFor(setup, preferences.place) ? preferences.place : (setup.plans[0]?.place ?? preferences.place);
  const placeSwitch = <PlaceSwitch setup={setup} current={shownPlace} onSelect={props.onSelectPlace} />;

  return (
    <div className="screen home">
      <header className="home-header">
        <div className="home-heading">
          <p className="eyebrow">{formatLongDate(now)}</p>
          <h1 className="title">{props.userName ? `${greeting(now)}, ${props.userName}` : greeting(now)}</h1>
        </div>
        {props.headerAction}
      </header>

      <WeekStrip history={history} now={now} setup={setup} unit={unit} moved={preferences.movedDays ?? []} detailed={showWeekDetail} />

      {offline && <p className="banner">Sin conexión: usas la última versión de tu plan que se descargó.</p>}

      {painZones.map((zone) => (
        <section key={zone} className="pain-alert">
          <p>
            Te ha molestado <strong>{ZONE_LABELS[zone].toLowerCase()}</strong> en tus últimas 3 sesiones.{' '}
            {humanCoach ? 'Coméntalo con tu coach y, si sigue, consulta' : 'Si sigue, consulta'} con un profesional de la salud.
          </p>
          <div className="pain-alert-actions">
            <ActionButton icon="check" label="Entendido" onClick={() => onDismissPain(zone)} />
          </div>
        </section>
      ))}

      {plan && (activeSession || day.kind === 'routine') ? (
        <TodayPlan {...props} plan={plan} />
      ) : day.kind === 'done' ? (
        <DoneToday sessions={day.sessions} next={day.next} unit={unit} now={now} placeSwitch={placeSwitch} onResume={props.onResumeFinished} />
      ) : (
        <RestDay next={day.kind === 'rest' ? day.next : undefined} now={now} placeSwitch={placeSwitch} />
      )}

      {showWeekStats && <WeekStats history={history} now={now} weeklyTarget={weeklyTarget} unit={unit} />}
    </div>
  );
}

interface WeekStripProps {
  history: Session[];
  now: number;
  setup: TrainingSetup;
  unit: WeightUnit;
  /** Días que se pasaron a otro: la semana marca el día al que se pasaron. */
  moved: MovedDay[];
  /** Marca los días con rutina asignada y cada día abre lo que se hizo o toca ese día. */
  detailed: boolean;
}

function WeekStrip({ history, now, setup, unit, moved, detailed }: WeekStripProps) {
  const [shownDay, setShownDay] = useState<Date>();
  return (
    <>
      <div className="week">
        {weekDays(now).map((day, index) => {
          const trained = history.some((session) => isSameDay(day, session.startedAt));
          const today = isSameDay(day, now);
          const future = !today && day.getTime() > now;
          const planned = detailed && routinesPlannedOn(setup, day, moved).length > 0;
          const className = ['week-day', trained && 'is-done', today && 'is-today', future && 'is-future', planned && 'is-planned'].filter(Boolean).join(' ');
          const content = (
            <>
              <span>{WEEKDAY_INITIALS[index]}</span>
              <strong className="week-number">{day.getDate()}</strong>
              {detailed && <i className="week-dot" aria-hidden="true" />}
            </>
          );
          return detailed ? (
            <button
              key={day.getTime()}
              type="button"
              className={className}
              aria-label={`${formatLongDate(day.getTime())}${planned ? ', día de entrenamiento' : ''}`}
              onClick={() => setShownDay(day)}
            >
              {content}
            </button>
          ) : (
            <div key={day.getTime()} className={className}>
              {content}
            </div>
          );
        })}
      </div>
      {shownDay && <DayDetailSheet day={shownDay} now={now} history={history} setup={setup} moved={moved} unit={unit} onClose={() => setShownDay(undefined)} />}
    </>
  );
}

interface PlaceSwitchProps {
  setup: TrainingSetup;
  /** Lugar del plan que se muestra. */
  current: PlanPlace;
  /** Con una sesión en curso no se cambia de lugar. */
  locked?: boolean;
  onSelect: (place: PlanPlace) => void;
}

/** Botón del lugar del plan y la hoja para cambiarlo; sin otro lugar con plan, solo muestra el actual. */
function PlaceSwitch({ setup, current, locked = false, onSelect }: PlaceSwitchProps) {
  const [open, setOpen] = useState(false);
  const humanCoach = useHumanCoach();
  const places = setup.plans.map(({ place }) => place);
  const canChoose = !locked && places.length > 1;
  return (
    <>
      <button type="button" className="place-button" disabled={!canChoose} onClick={() => setOpen(true)}>
        {PLACE_LABELS[current]}
        {canChoose && <Icon name="chevron" />}
      </button>
      {open && (
        <Sheet title="¿Dónde entrenas hoy?" subtitle={humanCoach ? 'Tu coach armó un plan para cada lugar.' : 'Tienes un plan para cada lugar.'} onClose={() => setOpen(false)}>
          <div className="menu-list">
            {places.map((place) => (
              <button
                key={place}
                type="button"
                className={place === current ? 'menu-item is-on' : 'menu-item'}
                onClick={() => {
                  onSelect(place);
                  setOpen(false);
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

interface DoneTodayProps {
  sessions: Session[];
  next?: Upcoming;
  unit: WeightUnit;
  now: number;
  placeSwitch: ReactNode;
  onResume?: (session: Session) => void;
}

/** Día cumplido: todas las rutinas de hoy hechas, su resumen y cuándo toca volver. */
function DoneToday({ sessions, next, unit, now, placeSwitch, onResume }: DoneTodayProps) {
  // Solo la última de hoy se puede retomar, y solo si le faltaron series.
  const last = sessions.at(-1);
  const lastSets = last && countSets(last);
  const resumable = onResume && lastSets && lastSets.done < lastSets.total ? last : undefined;
  const duration = sessions.reduce((total, session) => total + activeDuration(session, session.finishedAt ?? now), 0);
  const sets = sessions.map(countSets).reduce((total, count) => ({ done: total.done + count.done, total: total.total + count.total }), { done: 0, total: 0 });
  const volume = sessions.reduce((total, session) => total + sessionVolumeKg(session), 0);
  return (
    <section className="hero">
      <div className="hero-top">
        <div className="hero-text">
          <p className="eyebrow">Hoy · {[...new Set(sessions.map((session) => session.name))].join(' · ')}</p>
          <h2 className="hero-title">Entrenamiento listo</h2>
        </div>
        {placeSwitch}
      </div>
      <div className="hero-meta">
        <span className="muted small with-icon">
          <Icon name="clock" />
          {formatClock(duration)}
        </span>
        <span className="muted small with-icon">
          <Icon name="check" />
          {sets.done}/{sets.total} series
        </span>
        <span className="muted small with-icon">
          <Icon name="dumbbell" />
          {formatVolume(volume, unit)} {unit}
        </span>
      </div>
      {next && <NextVisit upcoming={next} now={now} />}
      {resumable && onResume && (
        <div className="hero-actions">
          <ActionButton variant="ghost" icon="play" label={`Retomar ${resumable.name}`} onClick={() => onResume(resumable)} />
        </div>
      )}
    </section>
  );
}

/** Hoy no tiene rutinas asignadas. */
function RestDay({ next, now, placeSwitch }: { next?: Upcoming; now: number; placeSwitch: ReactNode }) {
  return (
    <section className="hero">
      <div className="hero-top">
        <div className="hero-text">
          <p className="eyebrow">Hoy</p>
          <h2 className="hero-title">Día de descanso</h2>
        </div>
        {placeSwitch}
      </div>
      {next ? <NextVisit upcoming={next} now={now} /> : <p className="next-visit">Tu coach aún no asigna días a tus rutinas.</p>}
    </section>
  );
}

interface RoutinePickerProps {
  setup: TrainingSetup;
  plan: Plan;
  onSelect: (routine: PlanRoutine) => void;
}

/** El nombre de la rutina de hoy abre la lista de rutinas del plan del lugar para hacer otra. */
function RoutinePicker({ setup, plan, onSelect }: RoutinePickerProps) {
  const [open, setOpen] = useState(false);
  const routines = planFor(setup, plan.place)?.routines ?? [];
  return (
    <>
      <button type="button" className="hero-title routine-picker" onClick={() => setOpen(true)}>
        {plan.routine.name}
        <Icon name="chevron" />
      </button>
      {open && (
        <Sheet title="¿Qué rutina haces hoy?" subtitle={`Rutinas de tu plan de ${PLACE_LABELS[plan.place].toLowerCase()}.`} onClose={() => setOpen(false)}>
          <div className="menu-list">
            {routines.map((routine) => (
              <button
                key={routine.id}
                type="button"
                className={routine.id === plan.routine.id ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={routine.id === plan.routine.id}
                onClick={() => {
                  onSelect(routine);
                  setOpen(false);
                }}
              >
                <strong>{routine.name}</strong>
                <span className="muted small">
                  {muscles(routine.exercises).join(', ')} · {describeWeekdays(routine.days)}
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Dónde quedó el entrenamiento en curso, junto a «Terminar» y «Continuar»: «Quedaste en Press banca con barra, serie 2 de 3.». */
function whereYouLeft(session: Session): string {
  const current = session.exercises[session.currentExerciseIndex];
  const paused = session.pausedAt === undefined ? '' : ' Está en pausa: el tiempo no corre hasta que lo reanudes.';
  if (!current) return `Tienes un entrenamiento a medias.${paused}`;
  const nextSet = current.sets.findIndex((set) => !set.done);
  const where =
    nextSet === -1 ? `Terminaste ${current.exercise.name}.` : `Quedaste en ${current.exercise.name}, serie ${nextSet + 1} de ${current.sets.length}.`;
  return `${where}${paused}`;
}

/** Rutina de hoy: tarjeta resumen, lista de ejercicios y acción principal. */
function TodayPlan(props: HomeScreenProps & { plan: Plan }) {
  const { plan, day, setup, activeSession, unit, onStart, onContinue, onContinueAt, onFinish, onSelectPlace, onSelectRoutine, onPain, onMoveDay, freeDays = [] } = props;
  const [movingDay, setMovingDay] = useState(false);
  const [info, setInfo] = useState<PlannedExercise>();
  const [confirmingFinish, setConfirmingFinish] = useState(false);
  const label = day.kind === 'routine' && day.total !== undefined && day.total > 1 ? `Hoy · Rutina ${day.index} de ${day.total}` : 'Hoy';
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
            {!activeSession && onSelectRoutine ? (
              <RoutinePicker setup={setup} plan={plan} onSelect={onSelectRoutine} />
            ) : (
              <h2 className="hero-title">{activeSession?.name ?? plan.routine.name}</h2>
            )}
          </div>
          <PlaceSwitch setup={setup} current={activeSession?.placeId ?? plan.place} locked={activeSession !== undefined} onSelect={onSelectPlace} />
        </div>
        <div className="hero-meta">
          <span className="muted small with-icon">
            <Icon name="clock" />
            {estimateMinutes(loads)} min · {loads.length} ejercicios
          </span>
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
                    detail={`${index === activeSession.currentExerciseIndex ? 'Aquí quedaste · ' : ''}${sets.filter((set) => set.done).length}/${sets.length} series`}
                    current={index === activeSession.currentExerciseIndex}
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

      {/* Con un entrenamiento en curso, «Continuar» y «Terminar» van lado a lado: son las dos salidas de lo mismo. */}
      {activeSession && <p className="banner">{whereYouLeft(activeSession)}</p>}
      <div className={activeSession ? 'hero-actions is-split' : 'hero-actions'}>
        {activeSession ? (
          <>
            {/* Con series pendientes se confirma antes: terminar no se deshace una vez cerrado el resumen. */}
            <ActionButton
              variant="ghost"
              icon="stop"
              label="Terminar"
              width="grow"
              onClick={() => (progress && progress.done < progress.total ? setConfirmingFinish(true) : onFinish())}
            />
            <ActionButton icon="play" label="Continuar" width="grow" onClick={onContinue} />
          </>
        ) : (
          <>
            <ActionButton icon="play" label="Empezar entrenamiento" onClick={onStart} />
            {/* Solo si hoy no hizo nada todavía: con una rutina ya hecha, el día no se pasa a otro. */}
            {onMoveDay && day.kind === 'routine' && (day.index ?? 1) === 1 && (
              <ActionButton variant="ghost" icon="calendar" label="Cambiar día" onClick={() => setMovingDay(true)} />
            )}
          </>
        )}
      </div>

      {movingDay && onMoveDay && (
        <Sheet
          title="Cambiar el día"
          subtitle={
            freeDays.length > 0
              ? `Pasa ${activeSession?.name ?? plan.routine.name} a otro día sin rutina de los próximos días. Solo cambia esta vez: tu plan de las semanas siguientes sigue igual.`
              : 'No tienes días libres en los próximos días. Para cambiar tus días de entrenamiento de todas las semanas, ve a Perfil › Tu plan.'
          }
          onClose={() => setMovingDay(false)}
        >
          <div className="menu-list">
            {freeDays.map((target) => (
              <button
                key={target.getTime()}
                type="button"
                className="menu-item"
                onClick={() => {
                  onMoveDay(target);
                  setMovingDay(false);
                }}
              >
                <strong>{capitalize(formatLongDate(target.getTime()))}</strong>
              </button>
            ))}
          </div>
        </Sheet>
      )}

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
      {confirmingFinish && progress && (
        <Sheet
          title="¿Terminar el entrenamiento?"
          subtitle={`Llevas ${progress.done} de ${progress.total} series. Lo que no hiciste queda sin hacer.`}
          onClose={() => setConfirmingFinish(false)}
          closeLabel="Cancelar"
          action={
            <ActionButton
              icon="stop"
              label="Terminar igual"
              width="grow"
              onClick={() => {
                setConfirmingFinish(false);
                onFinish();
              }}
            />
          }
        />
      )}
    </>
  );
}

interface ExerciseRowProps {
  exerciseId: string;
  name: string;
  muscle: string;
  detail: string;
  /** El ejercicio en que quedó el entrenamiento en curso: va enmarcado en naranjo. */
  current?: boolean;
  onClick: () => void;
}

function ExerciseRow({ exerciseId, name, muscle, detail, current = false, onClick }: ExerciseRowProps) {
  return (
    <button type="button" className={current ? 'row-card is-current' : 'row-card'} aria-current={current ? 'step' : undefined} onClick={onClick}>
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
  return `${formatSetCount(sets)} · ${formatPrescription(exercise.measurement, prescription, unit)}`;
}
