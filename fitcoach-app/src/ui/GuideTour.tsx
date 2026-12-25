import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useEffect, useLayoutEffect, useState } from 'react';

/** Una parada del recorrido: el elemento que se destaca (selector CSS) y lo que se explica de él. */
export interface TourStop {
  selector: string;
  title: string;
  text: string;
}

interface GuideTourProps {
  stops: TourStop[];
  onDone: () => void;
}

/** Margen del recuadro alrededor del elemento destacado, en píxeles. */
const HIGHLIGHT_PADDING = 6;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

function boxOf(element: Element): Box {
  const rect = element.getBoundingClientRect();
  return {
    top: rect.top - HIGHLIGHT_PADDING,
    left: rect.left - HIGHLIGHT_PADDING,
    width: rect.width + HIGHLIGHT_PADDING * 2,
    height: rect.height + HIGHLIGHT_PADDING * 2,
  };
}

/**
 * Recorrido guiado sobre la pantalla: oscurece todo menos el elemento de cada parada y explica para qué sirve. Las
 * paradas cuyo elemento no está en pantalla (p. ej. el botón de empezar en un día de descanso) no se muestran.
 */
export function GuideTour({ stops, onDone }: GuideTourProps) {
  const [shown, setShown] = useState<TourStop[]>();
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box>();

  useLayoutEffect(() => {
    setShown(stops.filter((stop) => document.querySelector(stop.selector) !== null));
  }, [stops]);

  const stop = shown?.[index];

  useEffect(() => {
    if (!stop) return;
    const element = document.querySelector(stop.selector);
    if (!element) return;
    element.scrollIntoView({ block: 'center' });
    const measure = () => setBox(boxOf(element));
    measure();
    // El desplazamiento y el teclado mueven el elemento: el recuadro lo sigue.
    window.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
    };
  }, [stop]);

  useEffect(() => {
    if (shown && shown.length === 0) onDone();
  }, [shown, onDone]);

  if (!stop || !box) return null;
  const isLast = index === (shown?.length ?? 0) - 1;
  /** El texto va bajo el elemento si este está en la mitad de arriba de la pantalla; si no, sobre él. */
  const below = box.top + box.height / 2 < window.innerHeight / 2;
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={stop.title}>
      <div className="tour-highlight" style={box} />
      <div
        className="tour-bubble"
        style={below ? { top: box.top + box.height + HIGHLIGHT_PADDING * 2 } : { bottom: window.innerHeight - box.top + HIGHLIGHT_PADDING * 2 }}
      >
        <p className="eyebrow">
          {index + 1} de {shown?.length}
        </p>
        <strong className="item-text">{stop.title}</strong>
        <p className="small">{stop.text}</p>
        <div className="tour-actions">
          <ActionButton variant="ghost" width="grow" icon="stop" label="Saltar" onClick={onDone} />
          <ActionButton
            width="grow"
            icon={isLast ? 'check' : 'arrow-right'}
            label={isLast ? 'Entendido' : 'Siguiente'}
            onClick={isLast ? onDone : () => setIndex(index + 1)}
          />
        </div>
      </div>
    </div>
  );
}
