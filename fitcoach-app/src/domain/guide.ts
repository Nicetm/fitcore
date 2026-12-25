/**
 * Guía de primer uso, que se recorre una sola vez: bienvenida, configurar datos, medidas, rutina y avisos; luego un recorrido por
 * el inicio y otro por la primera sesión.
 */
export type GuideStep = 'bienvenida' | 'datos' | 'medidas' | 'plan' | 'avisos' | 'listo' | 'inicio' | 'sesion';

export type SetupStep = 'datos' | 'medidas' | 'plan' | 'avisos';

/** Lo que se configura antes de entrar a la app, en este orden. */
export const SETUP_STEPS: SetupStep[] = ['datos', 'medidas', 'plan', 'avisos'];
