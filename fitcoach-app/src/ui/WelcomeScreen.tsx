import { Logo } from '@fitcore/brand/Logo';
import { ActionButton } from '@fitcore/training/ui/ActionButton';

/** Bienvenida de la primera vez: qué es la app y por qué conviene completar la información. */
export function WelcomeScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <div className="screen onboarding">
      <div className="cover">
        <Logo size={160} name="FitCoach" />
        <p className="brand">
          FIT<span className="accent">COACH</span>
        </p>
      </div>
      <div className="welcome-text">
        <p>
          FitCoach es tu coach personal. Te arma un plan de entrenamiento según tus datos, tu objetivo, dónde entrenas y los días que
          tienes, y te acompaña en cada sesión: qué ejercicio sigue, cuántas series, con qué peso y cuánto descansar.
        </p>
        <p>
          También lleva el seguimiento de tu salud y tus avances: el peso que levantas, el agua que tomas, las calorías que gastas y
          cómo cambian tu peso y tus medidas.
        </p>
        <p>
          Es importante que completes tu información con datos reales: con ella ajusto tus rutinas y calculo tus avances. Te tomará un
          par de minutos y te guío paso a paso.
        </p>
      </div>
      <div className="hero-actions onboarding-actions">
        <ActionButton icon="arrow-right" label="Comenzar" onClick={onContinue} />
      </div>
    </div>
  );
}
