import { Logo } from '@fitcore/brand/Logo';
import { EQUIPMENT_LABELS, HOME_EQUIPMENT, ZONE_LABELS, ZONES } from '@fitcore/shared/catalog';
import { GOAL_LABELS, WEEKDAY_SHORT, WEEKDAYS } from '@fitcore/shared/plan';
import { useState } from 'react';
import { PLACE_LABELS, PLACES } from '../domain/places';
import type { Equipment, Goal, Place, Practice, Profile, Sex, Weekday, Zone } from '../domain/types';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];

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

/** Lo que pregunta el primer ingreso para que la app arme la semana; desde Perfil se vuelve a recorrer con lo guardado. */
export function Onboarding({ initial, onDone, onCancel }: { initial?: Profile; onDone: (profile: Profile) => void; onCancel?: () => void }) {
  const [step, setStep] = useState<Step>('datos');
  const [draft, setDraft] = useState(() => toDraft(initial));
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const trainsAtHome = draft.practices.some((practice) => practice.place === 'casa');
  const steps = trainsAtHome ? STEPS : STEPS.filter((current) => current !== 'equipo');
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

  const next = () => (step === 'aviso' ? finish() : setStep(steps[index + 1]));
  const back = () => (index === 0 ? onCancel?.() : setStep(steps[index - 1]));

  return (
    <div className="screen">
      <div className="stack">
        <p className="eyebrow">
          Paso {index + 1} de {steps.length}
        </p>
        <div className="steps" aria-hidden="true">
          {steps.map((current, position) => (
            <i key={current} className={position <= index ? 'is-on' : undefined} />
          ))}
        </div>
      </div>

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
          <h1 className="title">{initial ? 'Tus datos' : 'Hola, soy tu coach'}</h1>
          <p className="muted">Con estos datos calculo lo que gastas y te armo la semana. Todo queda solo en este teléfono.</p>
          <label className="field">
            <span>Nombre</span>
            <input value={draft.name} onChange={(event) => set({ name: event.target.value })} autoComplete="given-name" />
          </label>
          <div className="field">
            <span>Sexo</span>
            <div className="chips">
              {(['mujer', 'hombre'] as Sex[]).map((sex) => (
                <button key={sex} type="button" className={draft.sex === sex ? 'chip is-on' : 'chip'} onClick={() => set({ sex })}>
                  {sex === 'mujer' ? 'Mujer' : 'Hombre'}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span>Fecha de nacimiento</span>
            <input type="date" value={draft.birthDate} onChange={(event) => set({ birthDate: event.target.value })} />
          </label>
          <div className="grid-2">
            <label className="field">
              <span>Peso (kg)</span>
              <input inputMode="decimal" value={draft.weight} onChange={(event) => set({ weight: event.target.value })} />
            </label>
            <label className="field">
              <span>Altura (cm)</span>
              <input inputMode="numeric" value={draft.height} onChange={(event) => set({ height: event.target.value })} />
            </label>
          </div>
        </>
      )}

      {step === 'objetivo' && (
        <>
          <h1 className="title">¿Cuál es tu objetivo?</h1>
          <div className="option-list">
            {GOALS.map((goal) => (
              <button key={goal} type="button" className={draft.goal === goal ? 'option is-on' : 'option'} onClick={() => set({ goal })}>
                <strong>{GOAL_LABELS[goal]}</strong>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'lugares' && (
        <>
          <h1 className="title">¿Dónde entrenas?</h1>
          <p className="muted">Elige uno o los dos.</p>
          <div className="option-list">
            {PLACES.map((place) => {
              const on = draft.practices.some((practice) => practice.place === place);
              return (
                <button key={place} type="button" className={on ? 'option is-on' : 'option'} aria-pressed={on} onClick={() => togglePlace(place)}>
                  <strong>{PLACE_LABELS[place]}</strong>
                </button>
              );
            })}
          </div>
        </>
      )}

      {step === 'dias' && (
        <>
          <h1 className="title">¿Qué días?</h1>
          <p className="muted">Con esto armo tu semana y te recuerdo cuando te toca.</p>
          {draft.practices.map((practice) => (
            <div key={practice.place} className="card">
              <strong>{PLACE_LABELS[practice.place]}</strong>
              <div className="chips">
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={practice.days.includes(day) ? 'chip is-on' : 'chip'}
                    aria-pressed={practice.days.includes(day)}
                    onClick={() => toggleDay(practice.place, day)}
                  >
                    {WEEKDAY_SHORT[day]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      )}

      {step === 'equipo' && (
        <>
          <h1 className="title">¿Qué equipo tienes en casa?</h1>
          <p className="muted">Marca lo que tienes. Sin nada marcado, entrenas solo con tu peso corporal.</p>
          <div className="chips">
            {HOME_EQUIPMENT.map((item) => (
              <button
                key={item}
                type="button"
                className={draft.homeEquipment.includes(item) ? 'chip is-on' : 'chip'}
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
          <h1 className="title">¿Alguna zona que cuidar?</h1>
          <p className="muted">Lesiones o molestias. Nunca te propondré ejercicios que las exijan. Si no tienes, sigue.</p>
          <div className="chips">
            {ZONES.map((zone) => (
              <button
                key={zone}
                type="button"
                className={draft.careZones.includes(zone) ? 'chip is-on' : 'chip'}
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
          <h1 className="title">Antes de empezar</h1>
          <p className="notice">
            Las calorías, metas y cargas que te muestro son estimaciones para orientarte, no consejo médico. Si sientes dolor o
            tienes una condición de salud, consulta a un profesional.
          </p>
        </>
      )}

      <div className="stack">
        <button type="button" className="button block" disabled={!canContinue[step]} onClick={next}>
          {step === 'aviso' ? (initial ? 'Guardar' : 'Empezar') : 'Continuar'}
        </button>
        {(index > 0 || onCancel) && (
          <button type="button" className="button ghost block" onClick={back}>
            {index === 0 ? 'Cancelar' : 'Atrás'}
          </button>
        )}
      </div>
    </div>
  );
}
