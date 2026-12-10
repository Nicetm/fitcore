import { PLACE_LABELS } from '@fitcore/shared/plan';
import type { PlanNews } from '../account/setup';
import { Sheet } from './Sheet';

interface PlanNewsSheetProps {
  news: PlanNews[];
  /** La sesión en curso ya tiene series hechas: no se toca y los cambios rigen desde la siguiente. */
  sessionKept: boolean;
  onClose: () => void;
}

/** Cambios que hizo el trainer en el plan desde la última vez que se descargó. */
export function PlanNewsSheet({ news, sessionKept, onClose }: PlanNewsSheetProps) {
  return (
    <Sheet
      eyebrow="Tu trainer actualizó tu plan"
      title="Novedades en tu plan"
      subtitle={sessionKept ? 'Tu sesión de hoy sigue igual. Los cambios rigen desde la próxima.' : undefined}
      onClose={onClose}
    >
      {news.map(({ place, changes }) => (
        <section key={place}>
          <p className="eyebrow sheet-label">Plan {PLACE_LABELS[place].toLowerCase()}</p>
          <ul className="news-list">
            {changes.map((change) => (
              <li key={change} className="news-item">
                {change}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="sheet-actions">
        <button type="button" className="button button-primary button-block" onClick={onClose}>
          Entendido
        </button>
      </div>
    </Sheet>
  );
}
