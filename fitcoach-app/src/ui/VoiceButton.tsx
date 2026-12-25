import { Icon } from '@fitcore/brand/Icons';

/** Interruptor del control por voz en la cabecera de la sesión: naranjo mientras escucha. */
export function VoiceButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={on ? 'icon-button voice-button is-on' : 'icon-button voice-button'}
      aria-label={on ? 'Apagar control por voz' : 'Encender control por voz'}
      aria-pressed={on}
      onClick={onToggle}
    >
      <Icon name="mic" size="md" />
    </button>
  );
}
