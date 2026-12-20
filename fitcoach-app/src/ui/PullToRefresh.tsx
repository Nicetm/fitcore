import { Icon } from '@fitcore/brand/Icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Lo que se mueve el círculo (o el contenido, abajo) por cada píxel arrastrado más allá del borde: como un elástico. */
const RESISTANCE = 0.4;
const MAX_PULL_PX = 120;
/** Arrastrar hacia abajo desde arriba al menos esto (ya con la resistencia) recarga al soltar. */
const REFRESH_AT_PX = 70;
/** Mientras recarga, el círculo queda flotando a esta altura sobre el contenido. */
const HOLD_PX = 56;
/** El círculo de carga se ve al menos este tiempo para que no parezca un destello. */
const MIN_REFRESH_MS = 700;

type Edge = 'top' | 'bottom';

interface PullToRefreshProps {
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

/**
 * Contenedor con desplazamiento propio para las pestañas. Arriba, al seguir arrastrando hacia abajo, baja un círculo
 * de carga flotante sobre el contenido (que no se mueve) y, al soltar, recarga. Abajo, el contenido se estira y
 * vuelve. Como el desplazamiento es de este contenedor y no de la página, la barra de abajo queda fija.
 */
export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const scroller = useRef<HTMLDivElement>(null);
  /** Cuánto bajó el círculo de carga (arrastre desde arriba); el contenido no se mueve. */
  const [pull, setPull] = useState(0);
  /** Cuánto se estiró el contenido hacia arriba (arrastre en el borde de abajo). */
  const [stretch, setStretch] = useState(0);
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
      pulled = beyond <= 0 ? 0 : Math.min(MAX_PULL_PX, beyond * RESISTANCE);
      if (pulled > 0) event.preventDefault();
      if (edge === 'top') setPull(pulled);
      else setStretch(pulled);
    };

    const onEnd = () => {
      if (edge === undefined || busy) return;
      setDragging(false);
      if (edge === 'top' && pulled >= REFRESH_AT_PX) {
        busy = true;
        setRefreshing(true);
        setPull(HOLD_PX);
        const minimum = new Promise((resolve) => setTimeout(resolve, MIN_REFRESH_MS));
        void Promise.all([refreshRef.current(), minimum]).finally(() => {
          busy = false;
          setRefreshing(false);
          setPull(0);
        });
      } else {
        setPull(0);
      }
      setStretch(0);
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

  const pullProgress = Math.min(1, pull / REFRESH_AT_PX);
  const settling = dragging ? '' : ' is-settling';

  return (
    <div ref={scroller} className="pull-scroller">
      <div
        className={`pull-indicator${refreshing ? ' is-refreshing' : ''}${settling}`}
        style={{ opacity: refreshing ? 1 : pullProgress, transform: `translateY(${pull - HOLD_PX}px) rotate(${pullProgress * 270}deg)` }}
        role={refreshing ? 'status' : undefined}
        aria-label={refreshing ? 'Actualizando' : undefined}
      >
        <Icon name="refresh" size="md" />
      </div>
      {/* Sin estirar no hay transformación: así las hojas (posición fija) se ubican respecto de la pantalla. */}
      <div className={`pull-content${settling}`} style={stretch === 0 ? undefined : { transform: `translateY(${-stretch}px)` }}>
        {children}
      </div>
    </div>
  );
}
