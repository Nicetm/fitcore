import { Icon } from '@fitcore/brand/Icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Lo que baja el círculo por cada píxel que se arrastra el dedo desde arriba: se siente como un elástico. */
const RESISTANCE = 0.4;
const MAX_PULL_PX = 120;
/** Arrastrar hacia abajo desde arriba al menos esto (ya con la resistencia) recarga al soltar. */
const REFRESH_AT_PX = 70;
/** Mientras recarga, el círculo queda flotando a esta altura sobre el contenido. */
const HOLD_PX = 56;
/** El círculo de carga se ve al menos este tiempo para que no parezca un destello. */
const MIN_REFRESH_MS = 700;

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

/**
 * Contenedor con desplazamiento propio para las pestañas. Arriba, al seguir arrastrando hacia abajo, baja un círculo
 * de carga flotante sobre el contenido, que no se mueve; si se suelta lo bastante abajo, recarga. Como el
 * desplazamiento es de este contenedor y no de la página, la barra de abajo queda fija.
 */
export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const scroller = useRef<HTMLDivElement>(null);
  /** Cuánto bajó el círculo de carga. */
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let startY = 0;
    let pulling = false;
    let pulled = 0;
    let busy = false;

    const onStart = (event: TouchEvent) => {
      if (busy) return;
      startY = event.touches[0].clientY;
      pulling = false;
      pulled = 0;
    };

    const onMove = (event: TouchEvent) => {
      if (busy) return;
      const distance = event.touches[0].clientY - startY;
      if (!pulling) {
        if (distance <= 0 || element.scrollTop > 0) return;
        // El arrastre se cuenta desde aquí: lo ya desplazado antes de llegar arriba no cuenta.
        pulling = true;
        startY = event.touches[0].clientY;
        setDragging(true);
        return;
      }
      pulled = distance <= 0 ? 0 : Math.min(MAX_PULL_PX, distance * RESISTANCE);
      if (pulled > 0) event.preventDefault();
      setPull(pulled);
    };

    const onEnd = () => {
      if (!pulling || busy) return;
      pulling = false;
      setDragging(false);
      if (pulled < REFRESH_AT_PX) {
        setPull(0);
        return;
      }
      busy = true;
      setRefreshing(true);
      setPull(HOLD_PX);
      const minimum = new Promise((resolve) => setTimeout(resolve, MIN_REFRESH_MS));
      void Promise.all([refreshRef.current(), minimum]).finally(() => {
        busy = false;
        setRefreshing(false);
        setPull(0);
      });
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

  const pullProgress = Math.min(1, pull / REFRESH_AT_PX);

  return (
    <div ref={scroller} className="pull-scroller">
      <div
        className={`pull-indicator${refreshing ? ' is-refreshing' : ''}${dragging ? '' : ' is-settling'}`}
        style={{ opacity: refreshing ? 1 : pullProgress, transform: `translateY(${pull - HOLD_PX}px) rotate(${pullProgress * 270}deg)` }}
        role={refreshing ? 'status' : undefined}
        aria-label={refreshing ? 'Actualizando' : undefined}
      >
        <Icon name="refresh" size="md" />
      </div>
      {children}
    </div>
  );
}
