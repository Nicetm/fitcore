import { Logo } from '@fitcore/brand/Logo';
import { EQUIPMENT_LABELS, HOME_EQUIPMENT, ZONE_LABELS, ZONES } from '@fitcore/shared/catalog';
import { GOAL_LABELS, PLACE_LABELS, WEEKDAY_SHORT, WEEKDAYS } from '@fitcore/shared/plan';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useBack } from '@fitcore/training/ui/useBack';
import { useState, type ReactNode } from 'react';
import type { Equipment, Goal, Place, Practice, Profile, Sex, Weekday, Zone } from '../domain/types';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];
const PLACES: Place[] = ['gimnasio', 'casa'];
const SEXES: { value: Sex; label: string }[] = [
  { value: 'mujer', label: 'Mujer' },
  { value: 'hombre', label: 'Hombre' },
];

type Step = 'datos' | 'objetivo' | 'lugares' | 'dias' | 'equipo' | 'zonas' | 'aviso';
const STEPS: Step[] = ['datos', 'objetivo', 'lugares', 'dias', 'equipo', 'zonas', 'aviso'];

interface Draft {
  name: string;
  sex: Sex | '';
  birthDate: string;
  weight: string;
  height: string;
  goal: Goal;
  practices: Practice[];
  homeEquipment: Equipment[];
  careZones: Zone[];
}

function toDraft(profile?: Profile): Draft {
  return profile
    ? {
        name: profile.name,
        sex: profile.sex,
        birthDate: profile.birthDate,
        weight: String(profile.weightKg),
        height: String(profile.heightCm),
        goal: profile.goal,
        practices: profile.practices,
        homeEquipment: profile.homeEquipment,
        careZones: profile.careZones,
      }
    : { name: '', sex: '', birthDate: '', weight: '', height: '', goal: 'salud', practices: [], homeEquipment: [], careZones: [] };
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}

/** Desde Perfil se edita una parte: los datos personales o el plan (objetivo, lugares, días, equipo y zonas). */
export type ProfileSection = 'datos' | 'plan';

const SECTION_STEPS: Record<ProfileSection, Step[]> = {
  datos: ['datos'],
  plan: ['objetivo', 'lugares', 'dias', 'equipo', 'zonas'],
};

/**
 * Lo que pregunta el primer ingreso para que la app arme el plan. Desde Perfil (`initial` y `section`) se
 * recorre solo esa parte con lo guardado; el aviso de salud ya aceptado no se repite.
 */
interface OnboardingProps {
  initial?: Profile;
  section?: ProfileSection;
  onDone: (profile: Profile) => void;
  onCancel?: () => void;
}

export function Onboarding({ initial, section, onDone, onCancel }: OnboardingProps) {
  const sectionSteps = section ? SECTION_STEPS[section] : STEPS;
  const [step, setStep] = useState<Step>(sectionSteps[0]);
  const [draft, setDraft] = useState(() => toDraft(initial));
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const trainsAtHome = draft.practices.some((practice) => practice.place === 'casa');
  const steps = trainsAtHome ? sectionSteps : sectionSteps.filter((current) => current !== 'equipo');
  const index = steps.indexOf(step);

  const weight = Number(draft.weight.replace(',', '.'));
  const height = Number(draft.height);
  const canContinue: Record<Step, boolean> = {
    datos: draft.name.trim() !== '' && draft.sex !== '' && draft.birthDate !== '' && weight >= 30 && weight <= 300 && height >= 100 && height <= 250,
    objetivo: true,
    lugares: draft.practices.length > 0,
    dias: draft.practices.every((practice) => practice.days.length > 0),
    equipo: true,
    zonas: true,
    aviso: true,
  };

  const togglePlace = (place: Place) =>
    set({
      practices: draft.practices.some((practice) => practice.place === place)
        ? draft.practices.filter((practice) => practice.place !== place)
        : [...draft.practices, { place, days: [] }],
    });

  const toggleDay = (place: Place, day: Weekday) =>
    set({
      practices: draft.practices.map((practice) =>
        practice.place === place ? { ...practice, days: toggle(practice.days, day).sort((a, b) => a - b) } : practice,
      ),
    });

  const finish = () =>
    onDone({
      name: draft.name.trim(),
      sex: draft.sex as Sex,
      birthDate: draft.birthDate,
      weightKg: weight,
      heightCm: height,
      goal: draft.goal,
      practices: draft.practices,
      homeEquipment: trainsAtHome ? draft.homeEquipment : [],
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
          {!initial && (
            <div className="cover">
              <Logo size={160} name="FitCoach" />
              <p className="brand">
                FIT<span className="accent">COACH</span>
              </p>
            </div>
          )}
          <Heading title={initial ? 'Tus datos' : 'Hola, soy tu coach'}>
            Con estos datos te armo el plan y calculo lo que gastas.
          </Heading>
          <label className="field">
            <span className="eyebrow">Nombre</span>
            <input className="text-field" value={draft.name} onChange={(event) => set({ name: event.target.value })} autoComplete="given-name" />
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
          <div className="grid-2">
            <label className="field">
              <span className="eyebrow">Peso (kg)</span>
              <input className="text-field" inputMode="decimal" value={draft.weight} onChange={(event) => set({ weight: event.target.value })} />
            </label>
            <label className="field">
              <span className="eyebrow">Altura (cm)</span>
              <input className="text-field" inputMode="numeric" value={draft.height} onChange={(event) => set({ height: event.target.value })} />
            </label>
          </div>
        </>
      )}

      {step === 'objetivo' && (
        <>
          <Heading title="¿Cuál es tu objetivo?">Con esto decido cuántas series te tocan.</Heading>
          <div className="menu-list">
            {GOALS.map((goal) => (
              <button key={goal} type="button" className={draft.goal === goal ? 'menu-item is-on' : 'menu-item'} aria-pressed={draft.goal === goal} onClick={() => set({ goal })}>
                <strong>{GOAL_LABELS[goal]}</strong>
              </button>
            ))}
          </div>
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
          <Heading title="¿Qué días?">Cada día que marques tendrá su rutina.</Heading>
          {draft.practices.map((practice) => (
            <section key={practice.place} className="card field">
              <span className="item-text">{PLACE_LABELS[practice.place]}</span>
              <div className="pills">
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={practice.days.includes(day) ? 'pill is-on' : 'pill'}
                    aria-pressed={practice.days.includes(day)}
                    onClick={() => toggleDay(practice.place, day)}
                  >
                    {WEEKDAY_SHORT[day]}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}

      {step === 'equipo' && (
        <>
          <Heading title="¿Qué equipo tienes en casa?">Marca lo que tienes. Sin nada marcado, entrenas solo con tu peso corporal.</Heading>
          <div className="pills">
            {HOME_EQUIPMENT.map((item) => (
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

      {step === 'aviso' && (
        <>
          <Heading title="Antes de empezar" />
          <p className="banner">
            Las calorías, metas y cargas que te muestro son estimaciones para orientarte, no consejo médico. Si sientes dolor o tienes una
            condición de salud, consulta a un profesional.
          </p>
        </>
      )}

      <div className="hero-actions onboarding-actions">
        <ActionButton
          icon={isLast ? 'check' : 'arrow-right'}
          label={isLast ? (initial ? 'Guardar' : 'Empezar') : 'Continuar'}
          disabled={!canContinue[step]}
          onClick={next}
        />
        {canGoBack && <ActionButton variant="ghost" icon="back" label={index === 0 ? 'Cancelar' : 'Atrás'} onClick={back} />}
      </div>
    </div>
  );
}

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="row-stack onboarding-heading">
      <h1 className="title">{title}</h1>
      {children && <p className="muted small">{children}</p>}
    </header>
  );
}
