import { Icon } from '@fitcore/brand/Icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Lo que se mueve el contenido por cada píxel que se arrastra más allá del borde: se siente como un elástico. */
const RESISTANCE = 0.4;
const MAX_PULL_PX = 120;
/** Arrastrar hacia abajo desde arriba al menos esto (ya con la resistencia) recarga al soltar. */
const REFRESH_AT_PX = 70;
/** Mientras recarga, el contenido queda bajado esto para dejar a la vista el círculo de carga. */
const HOLD_PX = 56;
/** El círculo de carga se ve al menos este tiempo para que no parezca un destello. */
const MIN_REFRESH_MS = 700;

type Edge = 'top' | 'bottom';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

/**
 * Contenedor con desplazamiento propio para las pestañas. Al llegar a un borde y seguir arrastrando, el contenido
 * se estira; arriba además aparece el círculo de carga y, al soltar, recarga. Como el desplazamiento es de este
 * contenedor y no de la página, la barra de abajo (fuera de él) queda fija y no se estira.
 */
export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let startY = 0;
    let edge: Edge | undefined;
    let pulled = 0;
    let busy = false;

    const atTop = () => element.scrollTop <= 0;
    const atBottom = () => element.scrollTop + element.clientHeight >= element.scrollHeight - 1;

    const onStart = (event: TouchEvent) => {
      if (busy) return;
      startY = event.touches[0].clientY;
      edge = undefined;
      pulled = 0;
    };

    const onMove = (event: TouchEvent) => {
      if (busy) return;
      const distance = event.touches[0].clientY - startY;
      if (edge === undefined) {
        if (distance > 0 && atTop()) edge = 'top';
        else if (distance < 0 && atBottom()) edge = 'bottom';
        else return;
        // El borde se cuenta desde aquí: lo ya desplazado antes de llegar no estira.
        startY = event.touches[0].clientY;
        setDragging(true);
        return;
      }
      const beyond = edge === 'top' ? distance : -distance;
      if (beyond <= 0) {
        pulled = 0;
        setOffset(0);
        return;
      }
      event.preventDefault();
      pulled = Math.min(MAX_PULL_PX, beyond * RESISTANCE);
      setOffset(edge === 'top' ? pulled : -pulled);
    };

    const onEnd = () => {
      if (edge === undefined || busy) return;
      setDragging(false);
      if (edge === 'top' && pulled >= REFRESH_AT_PX) {
        busy = true;
        setRefreshing(true);
        setOffset(HOLD_PX);
        const minimum = new Promise((resolve) => setTimeout(resolve, MIN_REFRESH_MS));
        void Promise.all([refreshRef.current(), minimum]).finally(() => {
          busy = false;
          setRefreshing(false);
          setOffset(0);
        });
      } else {
        setOffset(0);
      }
      edge = undefined;
    };

    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  const pullProgress = Math.min(1, Math.max(0, offset) / REFRESH_AT_PX);

  return (
    <div ref={scroller} className="pull-scroller">
      <div
        className={refreshing ? 'pull-indicator is-refreshing' : 'pull-indicator'}
        style={{ opacity: refreshing ? 1 : pullProgress, transform: `translateY(${Math.max(0, offset) - HOLD_PX}px) rotate(${pullProgress * 270}deg)` }}
        role={refreshing ? 'status' : undefined}
        aria-label={refreshing ? 'Actualizando' : undefined}
      >
        <Icon name="refresh" size="md" />
      </div>
      {/* Sin desplazamiento no hay transformación: así las hojas (posición fija) se ubican respecto de la pantalla. */}
      <div className={dragging ? 'pull-content' : 'pull-content is-settling'} style={offset === 0 ? undefined : { transform: `translateY(${offset}px)` }}>
        {children}
      </div>
    </div>
  );
}
