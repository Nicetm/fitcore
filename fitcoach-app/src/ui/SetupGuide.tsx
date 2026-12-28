import { Icon } from '@fitcore/brand/Icons';
import { Logo } from '@fitcore/brand/Logo';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { SETUP_STEPS, type SetupStep } from '../domain/guide';
import { Heading } from './Heading';

interface StepText {
  title: string;
  detail: string;
  /** Lo que dice la guía cuando le toca a este paso. */
  intro: string;
  action: string;
}

const STEP_TEXT: Record<SetupStep, StepText> = {
  datos: {
    title: 'Tus datos',
    detail: 'Nombre, apellido, cómo quieres que te llame, sexo, fecha de nacimiento, peso, altura y cómo es tu día más común.',
    intro: 'Antes de empezar, configuremos tus datos.',
    action: 'Configurar mis datos',
  },
  medidas: {
    title: 'Tus medidas',
    detail: 'Tu peso y tus medidas de hoy, para ver cómo cambias.',
    intro: 'Ahora registremos tus medidas.',
    action: 'Registrar mis medidas',
  },
  plan: {
    title: 'Tu rutina',
    detail: 'Tu objetivo, dónde entrenas y qué días.',
    intro: 'Ahora armemos tu rutina.',
    action: 'Armar mi rutina',
  },
  avisos: {
    title: 'Avisos',
    detail: 'Te aviso cuándo entrenar, tomar agua y registrar tu control. En Perfil › ⋮ › Ajustes los activas o desactivas.',
    intro: 'Por último, activemos los avisos.',
    action: 'Activar avisos',
  },
};

interface SetupGuideProps {
  done: SetupStep[];
  onStart: (step: SetupStep) => void;
  /** Con todo configurado: pasa al recorrido por la app. */
  onFinish: () => void;
}

/** Guía de primer uso: lleva paso a paso por lo que hay que configurar y marca lo que ya está listo. */
export function SetupGuide({ done, onStart, onFinish }: SetupGuideProps) {
  const current = SETUP_STEPS.find((step) => !done.includes(step));
  return (
    <div className="screen onboarding">
      <div className="cover">
        <Logo size={120} name="FitCoach" />
      </div>
      {current ? (
        <Heading title={STEP_TEXT[current].intro}>
          Paso {SETUP_STEPS.indexOf(current) + 1} de {SETUP_STEPS.length}
        </Heading>
      ) : (
        <Heading title="Ya está todo listo">Ahora te muestro cómo usar la app para tu primer entrenamiento.</Heading>
      )}
      <ol className="setup-steps">
        {SETUP_STEPS.map((step) => {
          const isDone = done.includes(step);
          return (
            <li key={step} className={step === current ? 'setup-step is-current' : 'setup-step'}>
              <span className={isDone ? 'setup-step-mark is-done' : 'setup-step-mark'} aria-hidden="true">
                {isDone ? <Icon name="check" /> : SETUP_STEPS.indexOf(step) + 1}
              </span>
              <span className="row-main row-stack">
                <span className="item-text">{STEP_TEXT[step].title}</span>
                <span className="muted small">{STEP_TEXT[step].detail}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="hero-actions onboarding-actions">
        {current ? (
          <ActionButton icon="arrow-right" label={STEP_TEXT[current].action} onClick={() => onStart(current)} />
        ) : (
          <ActionButton icon="arrow-right" label="Vamos" onClick={onFinish} />
        )}
      </div>
    </div>
  );
}
