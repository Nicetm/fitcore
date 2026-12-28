import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';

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

/** Estilo de la burbuja: su posición y dónde va la flecha que apunta al elemento. */
type BubbleStyle = CSSProperties & { '--arrow-x': string };

/** Margen de la burbuja a cada lado de la pantalla (el `--space-4` de los estilos) y de su flecha a las esquinas. */
const BUBBLE_MARGIN = 16;
const ARROW_INSET = 28;

/** El recuadro alrededor del elemento, sin salirse de la pantalla por los lados. */
function boxOf(element: Element): Box {
  const rect = element.getBoundingClientRect();
  const left = Math.max(HIGHLIGHT_PADDING, rect.left - HIGHLIGHT_PADDING);
  const right = Math.min(window.innerWidth - HIGHLIGHT_PADDING, rect.right + HIGHLIGHT_PADDING);
  return {
    top: rect.top - HIGHLIGHT_PADDING,
    left,
    width: right - left,
    height: rect.height + HIGHLIGHT_PADDING * 2,
  };
}

/** Dónde va la flecha dentro de la burbuja: bajo el centro del elemento, sin llegar a las esquinas redondeadas. */
function arrowX(box: Box): number {
  const bubbleWidth = window.innerWidth - BUBBLE_MARGIN * 2;
  const center = box.left + box.width / 2 - BUBBLE_MARGIN;
  return Math.min(bubbleWidth - ARROW_INSET, Math.max(ARROW_INSET, center));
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
  const bubbleStyle: BubbleStyle = {
    '--arrow-x': `${arrowX(box)}px`,
    ...(below ? { top: box.top + box.height + HIGHLIGHT_PADDING * 2 } : { bottom: window.innerHeight - box.top + HIGHLIGHT_PADDING * 2 }),
  };
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={stop.title}>
      <div className="tour-highlight" style={box} />
      <div
        className={below ? 'tour-bubble is-below' : 'tour-bubble is-above'}
        style={bubbleStyle}
      >
        <p className="eyebrow tour-step">
          {index + 1} de {shown?.length}
        </p>
        <strong className="item-text tour-title">{stop.title}</strong>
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
