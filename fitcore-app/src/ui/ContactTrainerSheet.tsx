import { whatsappUrl } from '@fitcore/shared/phone';
import { useState } from 'react';
import type { MyTrainer } from '../account/trainer';
import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Sheet } from '@fitcore/training/ui/Sheet';

interface ContactTrainerSheetProps {
  trainer: MyTrainer & { phone: string };
  onClose: () => void;
}

/** Mensaje al trainer: se escribe aquí y se envía desde WhatsApp. */
export function ContactTrainerSheet({ trainer, onClose }: ContactTrainerSheetProps) {
  const [message, setMessage] = useState(`Hola ${trainer.name.split(' ')[0]}, `);
  const empty = message.trim() === '';

  return (
    <Sheet title={`Escribir a ${trainer.name}`} subtitle="El mensaje se abre en WhatsApp para que lo envíes." onClose={onClose}>
      <textarea
        className="text-field"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        onFocus={(event) => event.target.setSelectionRange(event.target.value.length, event.target.value.length)}
        aria-label="Mensaje"
        autoFocus
      />
      <div className="sheet-actions">
        <ActionButton icon="message" label="Enviar por WhatsApp" href={empty ? undefined : whatsappUrl(trainer.phone, message.trim())} disabled={empty} onClick={onClose} />
      </div>
    </Sheet>
  );
}
