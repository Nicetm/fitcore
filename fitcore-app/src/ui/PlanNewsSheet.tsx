import { PLACE_LABELS } from '@fitcore/shared/plan';
import type { PlanNews } from '../account/setup';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';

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
      title="Novedades en tu plan"
      subtitle={`Tu coach actualizó tu plan.${sessionKept ? ' Tu sesión de hoy sigue igual; los cambios rigen desde la próxima.' : ''}`}
      onClose={onClose}
    >
      {news.map(({ place, changes }) => (
        <section key={place}>
          <p className="section-title sheet-label">Plan {PLACE_LABELS[place].toLowerCase()}</p>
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
        <ActionButton icon="check" label="Entendido" onClick={onClose} />
      </div>
    </Sheet>
  );
}
