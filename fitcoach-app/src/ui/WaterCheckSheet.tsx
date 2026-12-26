import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';
import { GLASS_ML } from '../domain/health';
import { WATER_QUESTION } from '../domain/reminders';

interface WaterCheckSheetProps {
  waterMl: number;
  goalMl: number;
  /** Avisos por responder: con más de uno, «Sí» suma un vaso y vuelve a preguntar por el siguiente. */
  pending: number;
  onDrank: () => void;
  onClose: () => void;
}

/** Lo que se abre al tocar el aviso de agua: «Sí» suma un vaso a la meta del día. */
export function WaterCheckSheet({ waterMl, goalMl, pending, onDrank, onClose }: WaterCheckSheetProps) {
  const progress = `Llevas ${(waterMl / 1000).toLocaleString('es-CL')} de ${(goalMl / 1000).toLocaleString('es-CL')} litros.`;
  return (
    <Sheet
      title={WATER_QUESTION}
      subtitle={pending > 1 ? `${progress} Tienes ${pending} avisos sin responder.` : progress}
      onClose={onClose}
    >
      <div className="sheet-actions">
        <ActionButton width="grow" icon="check" label={`Sí, +${GLASS_ML} ml`} onClick={onDrank} />
        <ActionButton width="grow" variant="ghost" icon="clock" label="Todavía no" onClick={onClose} />
      </div>
    </Sheet>
  );
}
