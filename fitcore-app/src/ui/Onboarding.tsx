import { useState, type ReactNode } from 'react';
import { defaultProfile, placesFor, type PlaceChoice } from '../domain/profile';
import { estimateMinutes, type Plan } from '../domain/routine';
import type { Equipment, Profile } from '../domain/types';
import { OptionCards } from './Choices';
import { EquipmentPicker } from './EquipmentPicker';
import { DAYS_OPTIONS, EXPERIENCE_OPTIONS, GOAL_OPTIONS, MINUTES_OPTIONS } from './labels';
import { Logo } from './Logo';
import { useBack } from './useBack';

interface OnboardingProps {
  planFor: (profile: Profile) => Plan;
  onFinish: (profile: Profile, startNow: boolean) => void;
}

type Step = 'goal' | 'experience' | 'schedule' | 'place' | 'home-equipment' | 'ready';

const QUESTION_STEPS: Step[] = ['goal', 'experience', 'schedule', 'place'];

const PLACE_OPTIONS: { value: PlaceChoice; label: string; detail: string }[] = [
  { value: 'gym', label: 'Gimnasio', detail: 'Con máquinas, poleas y pesas' },
  { value: 'home', label: 'Casa', detail: 'Marcas lo que tienes' },
  { value: 'both', label: 'Ambos', detail: 'Cambias de lugar en el inicio' },
];

/** Primer ingreso: 4 preguntas que cambian la rutina, todas se pueden saltar, y termina en la primera sesión. */
export function Onboarding({ planFor, onFinish }: OnboardingProps) {
  const [step, setStep] = useState<Step>('goal');
  const [profile, setProfile] = useState<Profile>(defaultProfile);
  const [placeChoice, setPlaceChoice] = useState<PlaceChoice>('gym');
  const [homeEquipment, setHomeEquipment] = useState<Equipment[]>([]);

  const update = (change: Partial<Profile>) => setProfile((current) => ({ ...current, ...change }));

  const applyPlaces = (choice: PlaceChoice, equipment: Equipment[]) => {
    const places = placesFor(choice, equipment);
    update({ places, activePlaceId: places[0].id });
  };

  const next = () => {
    if (step === 'place') {
      applyPlaces(placeChoice, homeEquipment);
      setStep(placeChoice === 'gym' ? 'ready' : 'home-equipment');
      return;
    }
    if (step === 'home-equipment') {
      applyPlaces(placeChoice, homeEquipment);
      setStep('ready');
      return;
    }
    setStep(QUESTION_STEPS[QUESTION_STEPS.indexOf(step) + 1]);
  };

  const back = () => {
    if (step === 'home-equipment') setStep('place');
    else if (step === 'ready') setStep(placeChoice === 'gym' ? 'place' : 'home-equipment');
    else setStep(QUESTION_STEPS[Math.max(0, QUESTION_STEPS.indexOf(step) - 1)]);
  };

  useBack(back, step !== 'goal');

  if (step === 'ready') {
    const plan = planFor(profile);
    return (
      <div className="screen onboarding">
        <button type="button" className="text-button back-button" onClick={back}>
          ‹ Atrás
        </button>
        <div className="ready-hero">
          <Logo size={72} />
          <h1 className="title">Tu primera sesión está lista</h1>
          <p className="muted small">
            {plan.workout.name} · {estimateMinutes(plan.exercises)} min · {plan.exercises.length} ejercicios
          </p>
        </div>
        <ul className="card ready-list">
          {plan.exercises.map(({ exercise }) => (
            <li key={exercise.id}>{exercise.name}</li>
          ))}
        </ul>
        <p className="muted small">Puedes cambiar todo esto cuando quieras en Perfil.</p>
        <div className="onboarding-actions">
          <button type="button" className="button button-ghost" onClick={() => onFinish(profile, false)}>
            Ir al inicio
          </button>
          <button type="button" className="button button-primary button-grow" onClick={() => onFinish(profile, true)}>
            Empezar
          </button>
        </div>
      </div>
    );
  }

  const index = step === 'home-equipment' ? QUESTION_STEPS.length - 1 : QUESTION_STEPS.indexOf(step);

  return (
    <div className="screen onboarding">
      <header className="onboarding-header">
        {index > 0 || step === 'home-equipment' ? (
          <button type="button" className="text-button" onClick={back}>
            ‹ Atrás
          </button>
        ) : (
          <span />
        )}
        <span className="muted small">
          Paso {index + 1} de {QUESTION_STEPS.length}
        </span>
        <button type="button" className="text-button muted-button" onClick={next}>
          Saltar
        </button>
      </header>
      <div className="steps" aria-hidden="true">
        {QUESTION_STEPS.map((current, position) => (
          <i key={current} className={position <= index ? 'is-on' : undefined} />
        ))}
      </div>

      {step === 'goal' && (
        <Question title="¿Cuál es tu objetivo?" hint="Define repeticiones y descansos.">
          <OptionCards options={GOAL_OPTIONS} value={profile.goal} onChange={(goal) => update({ goal })} />
        </Question>
      )}

      {step === 'experience' && (
        <Question title="¿Cuánta experiencia tienes con pesas?" hint="Define las cargas iniciales y qué ejercicios te proponemos.">
          <OptionCards options={EXPERIENCE_OPTIONS} value={profile.experience} onChange={(experience) => update({ experience })} />
        </Question>
      )}

      {step === 'schedule' && (
        <Question title="¿Cuántos días y cuánto tiempo?" hint="Define el tipo de rutina y cuántos ejercicios hace cada sesión.">
          <p className="eyebrow">Días por semana</p>
          <OptionCards
            columns={3}
            options={DAYS_OPTIONS.map((days) => ({ value: days, label: `${days} días` }))}
            value={profile.daysPerWeek}
            onChange={(daysPerWeek) => update({ daysPerWeek })}
          />
          <p className="eyebrow">Tiempo por sesión</p>
          <OptionCards
            columns={4}
            options={MINUTES_OPTIONS}
            value={profile.minutes}
            onChange={(minutes) => update({ minutes })}
          />
        </Question>
      )}

      {step === 'place' && (
        <Question title="¿Dónde entrenas?" hint="Solo te proponemos ejercicios que puedes hacer ahí.">
          <OptionCards options={PLACE_OPTIONS} value={placeChoice} onChange={setPlaceChoice} />
        </Question>
      )}

      {step === 'home-equipment' && (
        <Question title="¿Qué tienes en casa?" hint="Marca todo lo que tengas.">
          <EquipmentPicker kind="home" equipment={homeEquipment} onChange={setHomeEquipment} />
        </Question>
      )}

      <button type="button" className="button button-primary button-block onboarding-next" onClick={next}>
        Continuar
      </button>
    </div>
  );
}

function Question({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="question">
      <h1 className="title">{title}</h1>
      <p className="muted small">{hint}</p>
      <div className="question-body">{children}</div>
    </section>
  );
}
