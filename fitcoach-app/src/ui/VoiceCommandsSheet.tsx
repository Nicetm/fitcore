import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { VOICE_COMMAND_HELP, type VoiceName } from '../domain/voice';

/** Lista de órdenes de voz con el nombre del coach que eligió el usuario. */
export function VoiceCommandsSheet({ name, onClose }: { name: VoiceName; onClose: () => void }) {
  return (
    <Sheet title="Órdenes de voz" subtitle={`Prende el micrófono en el inicio o en la sesión y di «${name}» seguido de la orden.`} onClose={onClose}>
      <ul className="info-list">
        {VOICE_COMMAND_HELP.map(({ say, does }) => (
          <li key={say} className="day-exercise">
            <span className="item-text">
              «{name} {say}»
            </span>
            <span className="muted small">{does}</span>
          </li>
        ))}
      </ul>
      <div className="sheet-actions">
        <ActionButton icon="check" label="Cerrar" variant="ghost" onClick={onClose} />
      </div>
    </Sheet>
  );
}
