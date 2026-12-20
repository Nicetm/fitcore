import { App } from '@capacitor/app';
import { useEffect, useRef } from 'react';

type Handler = () => void;

/** Pila de acciones «atrás»: la última pantalla u hoja abierta responde primero. */
const stack: { current: Handler }[] = [];

/** Botón atrás de Android: cierra lo último abierto; en la pantalla principal minimiza la app. */
export function installBackButton(): () => void {
  const listener = App.addListener('backButton', () => {
    const top = stack.at(-1);
    if (top) top.current();
    else void App.minimizeApp();
  });
  return () => void listener.then((handle) => handle.remove());
}

export function useBack(handler: Handler, active = true): void {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    if (!active) return;
    stack.push(ref);
    return () => {
      stack.splice(stack.indexOf(ref), 1);
    };
  }, [active]);
}
