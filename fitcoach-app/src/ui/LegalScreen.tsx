import { Icon } from '@fitcore/brand/Icons';
import { Logo } from '@fitcore/brand/Logo';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useState, type ReactNode } from 'react';
import { COMPANY_NAME, MIN_AGE, PRIVACY, TERMS } from '../domain/legal';
import { Heading } from './Heading';
import { LegalSheet } from './LegalSheet';

type Reading = 'terms' | 'privacy';

/** Aceptación de los términos y del uso de datos: se pide al entrar por primera vez y cada vez que cambian. */
export function LegalScreen({ onAccept }: { onAccept: () => void }) {
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [reading, setReading] = useState<Reading>();
  return (
    <div className="screen onboarding">
      <div className="cover">
        <Logo size={120} name="FitCoach" />
      </div>
      <Heading title="Antes de empezar">
        FitCoach te entrega recomendaciones de entrenamiento y estimaciones orientativas a partir de tus datos. Para tu salud, la última palabra la
        tiene un profesional de la salud.
      </Heading>
      <div className="legal-checks">
        <Check on={terms} onToggle={() => setTerms(!terms)}>
          Acepto los <LinkButton onClick={() => setReading('terms')}>Términos y condiciones</LinkButton>, y declaro que tengo {MIN_AGE} años o más y que
          entreno bajo mi propia responsabilidad.
        </Check>
        <Check on={privacy} onToggle={() => setPrivacy(!privacy)}>
          Autorizo a {COMPANY_NAME} a usar mis datos personales y de salud solo para armar mi plan y calcular mi progreso, según la{' '}
          <LinkButton onClick={() => setReading('privacy')}>Política de privacidad</LinkButton>.
        </Check>
      </div>
      <div className="hero-actions onboarding-actions">
        <ActionButton icon="check" label="Aceptar y continuar" disabled={!terms || !privacy} onClick={onAccept} />
      </div>
      {reading === 'terms' && <LegalSheet title="Términos y condiciones" sections={TERMS} onClose={() => setReading(undefined)} />}
      {reading === 'privacy' && <LegalSheet title="Política de privacidad" sections={PRIVACY} onClose={() => setReading(undefined)} />}
    </div>
  );
}

function Check({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <div className="legal-check">
      <button type="button" className={on ? 'legal-box is-on' : 'legal-box'} role="checkbox" aria-checked={on} aria-label="Aceptar" onClick={onToggle}>
        {on && <Icon name="check" />}
      </button>
      <p className="small">{children}</p>
    </div>
  );
}

/** Enlace dentro del texto: abre el documento sin marcar la casilla. */
function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="legal-link" onClick={onClick}>
      {children}
    </button>
  );
}
