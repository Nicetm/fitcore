import { EQUIPMENT_LABELS, HOME_EQUIPMENT, ZONE_LABELS, ZONES } from '@fitcore/shared/catalog';
import { GOAL_LABELS, PLACE_LABELS, WEEKDAY_LABELS, WEEKDAY_SHORT, WEEKDAYS } from '@fitcore/shared/plan';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { capitalize } from '@fitcore/training/ui/format';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { useBack } from '@fitcore/training/ui/useBack';
import { useState } from 'react';
import { Heading } from './Heading';
import { NumberField } from './NumberField';
import { todayInChile } from '@fitcore/shared/membership';
import { HEIGHT_EXAMPLES_CM, WEIGHT_EXAMPLES_KG } from '../domain/bodyChecks';
import { ACTIVITY_LABELS, ACTIVITY_LEVELS } from '../domain/energy';
import { ageOn } from '../domain/health';
import { MIN_AGE } from '../domain/legal';
import { CARDIO_MACHINE_LABELS, CARDIO_ORDER_LABELS, DAY_FOCUS_DETAILS, DAY_FOCUS_LABELS, DAY_FOCUSES, EXPERIENCE_LABELS, TRAINING_LABELS } from '../domain/labels';
import type {
  ActivityLevel,
  CardioMachine,
  CardioOrder,
  DayFocus,
  Equipment,
  Experience,
  Goal,
  Place,
  Practice,
  Profile,
  Sex,
  TrainingDay,
  TrainingKind,
  Weekday,
  Zone,
} from '../domain/types';

const NAME_MAX = 40;
const GOALS = Object.keys(GOAL_LABELS) as Goal[];
const PLACES: Place[] = ['gimnasio', 'casa'];
const SEXES: { value: Sex; label: string }[] = [
  { value: 'mujer', label: 'Mujer' },
  { value: 'hombre', label: 'Hombre' },
];

type Step = 'datos' | 'objetivo' | 'entrenamiento' | 'experiencia' | 'cardio' | 'lugares' | 'dias' | 'equipo' | 'zonas';

const TRAINING_DETAILS: Record<TrainingKind, string> = {
  pesas: 'Ejercicios de fuerza por series',
  cardio: 'Bici, trotadora, elíptica o trote',
  ambos: 'Las dos cosas en la misma sesión',
};
/**
 * Equipo de casa en FitCoach: lo de FitCore más poleas (hay jaulas que las traen arriba y abajo) y tobilleras para la
 * polea baja. FitCore no las ofrece en casa porque su base de datos no las admite.
 */
const COACH_HOME_EQUIPMENT: Equipment[] = [...HOME_EQUIPMENT, 'cable', 'ankle-straps'];
const TRAINING_KINDS = Object.keys(TRAINING_LABELS) as TrainingKind[];
const EXPERIENCE_DETAILS: Record<Experience, string> = {
  nuevo: 'Nunca he entrenado o casi nada',
  retomando: 'Entrené antes, pero llevo meses sin hacerlo',
  'menos-1': 'Entreno seguido hace menos de un año',
  'mas-1': 'Entreno seguido hace más de un año',
};
const EXPERIENCES = Object.keys(EXPERIENCE_LABELS) as Experience[];
const CARDIO_MACHINES = Object.keys(CARDIO_MACHINE_LABELS) as CardioMachine[];
const CARDIO_ORDERS = Object.keys(CARDIO_ORDER_LABELS) as CardioOrder[];

interface Draft {
  name: string;
  lastName: string;
  nickname: string;
  sex: Sex | '';
  birthDate: string;
  weight: string;
  height: string;
  usualActivity: ActivityLevel;
  goal: Goal;
  training: TrainingKind;
  experience: Experience;
  cardioMachine: CardioMachine;
  cardioOrder: CardioOrder;
  practices: Practice[];
  homeEquipment: Equipment[];
  careZones: Zone[];
}

function toDraft(profile?: Profile): Draft {
  return profile
    ? {
        name: profile.name,
        lastName: profile.lastName,
        nickname: profile.nickname,
        sex: profile.sex,
        birthDate: profile.birthDate,
        // Con coma decimal, como el resto de la app (77,5).
        weight: profile.weightKg.toLocaleString('es-CL', { useGrouping: false, maximumFractionDigits: 1 }),
        height: String(profile.heightCm),
        usualActivity: profile.usualActivity,
        goal: profile.goal,
        training: profile.training,
        experience: profile.experience,
        cardioMachine: profile.cardioMachine,
        cardioOrder: profile.cardioOrder,
        practices: profile.practices,
        homeEquipment: profile.homeEquipment,
        careZones: profile.careZones,
      }
    : {
        name: '',
        lastName: '',
        nickname: '',
        sex: '',
        birthDate: '',
        weight: '',
        height: '',
        usualActivity: 'sentado',
        goal: 'salud',
        training: 'pesas',
        experience: 'nuevo',
        cardioMachine: 'bici',
        cardioOrder: 'antes',
        practices: [],
        homeEquipment: [],
        careZones: [],
      };
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}

/**
 * Cuerpo completo ya incluye todo: elegirlo deja solo ese, y elegir otra opción lo quita. Superior, inferior y cardio
 * se combinan. Siempre queda al menos una: quitar la última no hace nada.
 */
function nextFocuses(current: DayFocus[], focus: DayFocus): DayFocus[] {
  if (focus === 'completo') return ['completo'];
  const next = toggle(
    current.filter((option) => option !== 'completo'),
    focus,
  );
  return next.length === 0 ? current : next;
}

/** Se llena una parte a la vez: los datos personales o el plan (objetivo, lugares, días, equipo y zonas). */
export type ProfileSection = 'datos' | 'plan';

const SECTION_STEPS: Record<ProfileSection, Step[]> = {
  datos: ['datos'],
  // El cardio va después de los días: también se pregunta si algún día es de cardio.
  plan: ['objetivo', 'entrenamiento', 'experiencia', 'lugares', 'dias', 'cardio', 'equipo', 'zonas'],
};

/**
 * Lo que la app necesita para armar el plan, una parte a la vez (desde la guía de primer uso o desde Perfil), partiendo
 * de lo guardado en `initial`. El aviso de salud es parte de los términos, que se aceptan antes de llegar aquí.
 */
interface OnboardingProps {
  initial?: Profile;
  section: ProfileSection;
  onDone: (profile: Profile) => void;
  onCancel?: () => void;
}

export function Onboarding({ initial, section, onDone, onCancel }: OnboardingProps) {
  const sectionSteps = SECTION_STEPS[section];
  const [step, setStep] = useState<Step>(sectionSteps[0]);
  const [draft, setDraft] = useState(() => toDraft(initial));
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const age = draft.birthDate === '' ? undefined : ageOn(draft.birthDate, todayInChile(new Date()));
  const oldEnough = age !== undefined && age >= MIN_AGE;
  const trainsAtHome = draft.practices.some((practice) => practice.place === 'casa');
  const liftsWeights = draft.training !== 'cardio';
  const hasCardioDay = draft.practices.some((practice) => practice.days.some(({ focuses }) => focuses.includes('cardio')));
  const [explaining, setExplaining] = useState<DayFocus>();
  // El equipo de casa es para las pesas; el cardio se pregunta solo si lo hace (junto a las pesas o en un día de cardio).
  const steps = sectionSteps.filter(
    (current) =>
      (current !== 'equipo' || (trainsAtHome && liftsWeights)) &&
      (current !== 'experiencia' || liftsWeights) &&
      (current !== 'cardio' || draft.training !== 'pesas' || hasCardioDay),
  );
  const index = steps.indexOf(step);

  const weight = Number(draft.weight.replace(',', '.'));
  const height = Number(draft.height);
  const canContinue: Record<Step, boolean> = {
    datos: draft.name.trim() !== '' && draft.lastName.trim() !== '' && draft.sex !== '' && oldEnough && weight >= 30 && weight <= 300 && height >= 100 && height <= 250,
    objetivo: true,
    entrenamiento: true,
    experiencia: true,
    cardio: true,
    lugares: draft.practices.length > 0,
    dias: draft.practices.every((practice) => practice.days.length > 0),
    equipo: true,
    zonas: true,
  };

  const togglePlace = (place: Place) =>
    set({
      practices: draft.practices.some((practice) => practice.place === place)
        ? draft.practices.filter((practice) => practice.place !== place)
        : [...draft.practices, { place, days: [] }],
    });

  const updateDays = (place: Place, update: (days: TrainingDay[]) => TrainingDay[]) =>
    set({ practices: draft.practices.map((practice) => (practice.place === place ? { ...practice, days: update(practice.days) } : practice)) });

  /** Cada día nuevo parte en cuerpo completo. */
  const toggleDay = (place: Place, day: Weekday) =>
    updateDays(place, (days) =>
      days.some((trainingDay) => trainingDay.day === day)
        ? days.filter((trainingDay) => trainingDay.day !== day)
        : [...days, { day, focuses: ['completo' as const] }].sort((a, b) => a.day - b.day),
    );

  const toggleFocus = (place: Place, day: Weekday, focus: DayFocus) =>
    updateDays(place, (days) =>
      days.map((trainingDay) => (trainingDay.day === day ? { ...trainingDay, focuses: nextFocuses(trainingDay.focuses, focus) } : trainingDay)),
    );

  const finish = () =>
    onDone({
      name: draft.name.trim(),
      lastName: draft.lastName.trim(),
      nickname: draft.nickname.trim(),
      sex: draft.sex as Sex,
      birthDate: draft.birthDate,
      weightKg: weight,
      heightCm: height,
      usualActivity: draft.usualActivity,
      goal: draft.goal,
      training: draft.training,
      experience: draft.experience,
      cardioMachine: draft.cardioMachine,
      cardioOrder: draft.cardioOrder,
      practices: draft.practices,
      homeEquipment: trainsAtHome && liftsWeights ? draft.homeEquipment : [],
      careZones: draft.careZones,
      acceptedHealthNoticeAt: initial?.acceptedHealthNoticeAt ?? Date.now(),
    });

  const isLast = index === steps.length - 1;
  const canGoBack = index > 0 || onCancel !== undefined;
  const next = () => (isLast ? finish() : setStep(steps[index + 1]));
  const back = () => (index === 0 ? onCancel?.() : setStep(steps[index - 1]));
  useBack(back, canGoBack);

  return (
    <div className="screen onboarding">
      {steps.length > 1 && (
        <div className="row-stack">
          <p className="eyebrow">
            Paso {index + 1} de {steps.length}
          </p>
          <div className="segments" aria-hidden="true">
            {steps.map((current, position) => (
              <span key={current} className="segment">
                <i style={{ width: position <= index ? '100%' : '0%' }} />
              </span>
            ))}
          </div>
        </div>
      )}

      {step === 'datos' && (
        <>
          <Heading title={initial ? 'Tus datos' : 'Hola, soy tu coach'}>
            Con estos datos te armo el plan y calculo lo que gastas.
          </Heading>
          {/* Los campos y sus textos van en una tarjeta: sueltos sobre la foto de fondo no se leen. */}
          <div className="card settings-card">
            <div className="grid-2">
              <label className="field">
                <span className="eyebrow">Nombre</span>
                <input className="text-field" value={draft.name} maxLength={NAME_MAX} onChange={(event) => set({ name: event.target.value })} autoComplete="given-name" />
              </label>
              <label className="field">
                <span className="eyebrow">Apellido</span>
                <input className="text-field" value={draft.lastName} maxLength={NAME_MAX} onChange={(event) => set({ lastName: event.target.value })} autoComplete="family-name" />
              </label>
            </div>
            <label className="field">
              <span className="eyebrow">Apodo (opcional)</span>
              <input
                className="text-field"
                value={draft.nickname}
                maxLength={NAME_MAX}
                placeholder="Cómo quieres que te llame"
                onChange={(event) => set({ nickname: event.target.value })}
                autoComplete="nickname"
              />
              <span className="muted small">Así te saludo y te nombro al entrenar. Si lo dejas vacío, uso tu nombre.</span>
            </label>
            <div className="field">
              <span className="eyebrow">Sexo</span>
              <div className="pills">
                {SEXES.map(({ value, label }) => (
                  <button key={value} type="button" className={draft.sex === value ? 'pill is-on' : 'pill'} aria-pressed={draft.sex === value} onClick={() => set({ sex: value })}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="eyebrow">Fecha de nacimiento</span>
              <input className="text-field" type="date" value={draft.birthDate} onChange={(event) => set({ birthDate: event.target.value })} />
            </label>
            {age !== undefined && !oldEnough && <p className="banner">FitCoach es para personas de {MIN_AGE} años o más.</p>}
            <div className="grid-2">
              {/* Ejemplos del sexo elegido; antes de elegirlo, los de un hombre. */}
              <NumberField
                label="Peso (kg)"
                value={draft.weight}
                example={WEIGHT_EXAMPLES_KG[draft.sex || 'hombre']}
                min={30}
                max={300}
                step={0.5}
                onChange={(weight) => set({ weight })}
              />
              <NumberField
                label="Altura (cm)"
                value={draft.height}
                example={HEIGHT_EXAMPLES_CM[draft.sex || 'hombre']}
                min={100}
                max={250}
                step={1}
                decimal={false}
                onChange={(height) => set({ height })}
              />
            </div>
            <div className="field">
              <span className="eyebrow">Tu día más común</span>
              <div className="pills">
                {ACTIVITY_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={draft.usualActivity === level ? 'pill is-on' : 'pill'}
                    aria-pressed={draft.usualActivity === level}
                    onClick={() => set({ usualActivity: level })}
                  >
                    {ACTIVITY_LABELS[level].label}
                  </button>
                ))}
              </div>
              <span className="muted small">
                {ACTIVITY_LABELS[draft.usualActivity].detail} Con esto calculo lo que gastas cada día; si un día es distinto, lo cambias en Salud.
              </span>
            </div>
          </div>
        </>
      )}

      {step === 'objetivo' && (
        <>
          <Heading title="¿Cuál es tu objetivo?">Con esto decido cuántas series y cuántos minutos de cardio te tocan.</Heading>
          <div className="menu-list">
            {GOALS.map((goal) => (
              <button key={goal} type="button" className={draft.goal === goal ? 'menu-item is-on' : 'menu-item'} aria-pressed={draft.goal === goal} onClick={() => set({ goal })}>
                <strong>{GOAL_LABELS[goal]}</strong>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'entrenamiento' && (
        <>
          <Heading title="¿Qué entrenas?">Lo que haces en cada sesión.</Heading>
          <div className="menu-list">
            {TRAINING_KINDS.map((kind) => (
              <button key={kind} type="button" className={draft.training === kind ? 'menu-item is-on' : 'menu-item'} aria-pressed={draft.training === kind} onClick={() => set({ training: kind })}>
                <strong>{TRAINING_LABELS[kind]}</strong>
                <span className="muted small">{TRAINING_DETAILS[kind]}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {step === 'experiencia' && (
        <>
          <Heading title="¿Cuánta experiencia tienes con las pesas?">Con esto ajusto el peso con que partes, las series y qué ejercicios te propongo.</Heading>
          <div className="menu-list">
            {EXPERIENCES.map((experience) => (
              <button
                key={experience}
                type="button"
                className={draft.experience === experience ? 'menu-item is-on' : 'menu-item'}
                aria-pressed={draft.experience === experience}
                onClick={() => set({ experience })}
              >
                <strong>{EXPERIENCE_LABELS[experience]}</strong>
                <span className="muted small">{EXPERIENCE_DETAILS[experience]}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {step === 'cardio' && (
        <>
          <Heading title="Tu cardio">¿Con qué lo haces{draft.training === 'ambos' ? ' y cuándo' : ''}?</Heading>
          <div className="pills">
            {CARDIO_MACHINES.map((machine) => (
              <button
                key={machine}
                type="button"
                className={draft.cardioMachine === machine ? 'pill is-on' : 'pill'}
                aria-pressed={draft.cardioMachine === machine}
                onClick={() => set({ cardioMachine: machine })}
              >
                {CARDIO_MACHINE_LABELS[machine]}
              </button>
            ))}
          </div>
          {draft.training === 'ambos' && (
            <div className="menu-list">
              {CARDIO_ORDERS.map((order) => (
                <button key={order} type="button" className={draft.cardioOrder === order ? 'menu-item is-on' : 'menu-item'} aria-pressed={draft.cardioOrder === order} onClick={() => set({ cardioOrder: order })}>
                  <strong>{CARDIO_ORDER_LABELS[order]}</strong>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {step === 'lugares' && (
        <>
          <Heading title="¿Dónde entrenas?">Elige uno o los dos. Te armo un plan para cada lugar.</Heading>
          <div className="menu-list">
            {PLACES.map((place) => {
              const on = draft.practices.some((practice) => practice.place === place);
              return (
                <button key={place} type="button" className={on ? 'menu-item is-on' : 'menu-item'} aria-pressed={on} onClick={() => togglePlace(place)}>
                  <strong>{PLACE_LABELS[place]}</strong>
                  <span className="muted small">{place === 'gimnasio' ? 'Con máquinas, poleas y pesas' : 'Con tu equipo o tu peso corporal'}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {step === 'dias' && (
        <>
          <Heading title="¿Qué días?">
            {liftsWeights ? 'Marca los días y elige qué trabajas en cada uno.' : 'Cada día que marques tendrá su rutina.'}
          </Heading>
          {draft.practices.map((practice) => (
            <section key={practice.place} className="card field">
              <span className="item-text">{PLACE_LABELS[practice.place]}</span>
              <div className="pills">
                {WEEKDAYS.map((day) => {
                  const on = practice.days.some((trainingDay) => trainingDay.day === day);
                  return (
                    <button key={day} type="button" className={on ? 'pill is-on' : 'pill'} aria-pressed={on} onClick={() => toggleDay(practice.place, day)}>
                      {WEEKDAY_SHORT[day]}
                    </button>
                  );
                })}
              </div>
              {/* Quien hace solo cardio lo hace todos los días: no hay nada que elegir por día. */}
              {liftsWeights &&
                practice.days.map(({ day, focuses }) => (
                  <div key={day} className="field">
                    <span className="eyebrow">{capitalize(WEEKDAY_LABELS[day])}</span>
                    <div className="grid-2">
                      {DAY_FOCUSES.map((option) => {
                        const on = focuses.includes(option);
                        return (
                          <div key={option} className={on ? 'focus-option is-on' : 'focus-option'}>
                            <button type="button" className="focus-toggle" aria-pressed={on} onClick={() => toggleFocus(practice.place, day, option)}>
                              {DAY_FOCUS_LABELS[option]}
                            </button>
                            <button
                              type="button"
                              className="text-button focus-info"
                              aria-label={`Ver qué trabajas en ${DAY_FOCUS_LABELS[option]}`}
                              onClick={() => setExplaining(option)}
                            >
                              Ver
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </section>
          ))}
        </>
      )}

      {step === 'equipo' && (
        <>
          <Heading title="¿Qué equipo tienes en casa?">Marca lo que tienes. Sin nada marcado, entrenas solo con tu peso corporal.</Heading>
          <div className="pills">
            {COACH_HOME_EQUIPMENT.map((item) => (
              <button
                key={item}
                type="button"
                className={draft.homeEquipment.includes(item) ? 'pill is-on' : 'pill'}
                aria-pressed={draft.homeEquipment.includes(item)}
                onClick={() => set({ homeEquipment: toggle(draft.homeEquipment, item) })}
              >
                {EQUIPMENT_LABELS[item]}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'zonas' && (
        <>
          <Heading title="¿Alguna zona que cuidar?">Lesiones o molestias. Nunca te propondré ejercicios que las exijan. Si no tienes, sigue.</Heading>
          <div className="pills">
            {ZONES.map((zone) => (
              <button
                key={zone}
                type="button"
                className={draft.careZones.includes(zone) ? 'pill is-on' : 'pill'}
                aria-pressed={draft.careZones.includes(zone)}
                onClick={() => set({ careZones: toggle(draft.careZones, zone) })}
              >
                {ZONE_LABELS[zone]}
              </button>
            ))}
          </div>
        </>
      )}


      {explaining && (
        <Sheet title={DAY_FOCUS_LABELS[explaining]} subtitle={DAY_FOCUS_DETAILS[explaining]} onClose={() => setExplaining(undefined)} />
      )}

      <div className="onboarding-actions">
        <ActionButton
          icon={isLast ? 'check' : 'arrow-right'}
          label={isLast ? 'Guardar' : 'Continuar'}
          width="grow"
          disabled={!canContinue[step]}
          onClick={next}
        />
        {canGoBack && <ActionButton variant="ghost" icon="back" label={index === 0 ? 'Cancelar' : 'Atrás'} width="grow" onClick={back} />}
      </div>
    </div>
  );
}


