import { Sheet } from '@fitcore/training/ui/Sheet';
import { MEAL_LABELS } from '../domain/meals';
import { REMINDER_LEAD_MINUTES, REMINDER_MEALS, WATER_END_HOUR, WATER_START_HOUR, type ReminderSettings } from '../domain/reminders';

interface ReminderTimesSheetProps {
  settings: ReminderSettings;
  onChange: (settings: ReminderSettings) => void;
  onClose: () => void;
}

interface TimeFieldProps {
  label: string;
  value: string;
  onChange: (time: string) => void;
}

/** Una hora «HH:MM»; si se borra el campo, no cambia la que ya estaba. */
function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <label className="field">
      <span className="eyebrow">{label}</span>
      <input className="text-field" type="time" value={value} onChange={(event) => event.target.value && onChange(event.target.value)} />
    </label>
  );
}

/** A qué hora llega el aviso de entrenamiento y el de cada comida. */
export function ReminderTimesSheet({ settings, onChange, onClose }: ReminderTimesSheetProps) {
  return (
    <Sheet
      title="Horarios de los avisos"
      subtitle={`Elige a qué hora entrenas y a qué hora comes. Te aviso ${REMINDER_LEAD_MINUTES} minutos antes. El agua se reparte entre las ${WATER_START_HOUR}:00 y las ${WATER_END_HOUR}:00.`}
      onClose={onClose}
    >
      <div className="sheet-form-fields">
        <TimeField label="Entrenamiento" value={settings.trainingTime} onChange={(trainingTime) => onChange({ ...settings, trainingTime })} />
        <div className="grid-2">
          {REMINDER_MEALS.map((meal) => (
            <TimeField
              key={meal}
              label={MEAL_LABELS[meal]}
              value={settings.mealTimes[meal]}
              onChange={(time) => onChange({ ...settings, mealTimes: { ...settings.mealTimes, [meal]: time } })}
            />
          ))}
        </div>
      </div>
    </Sheet>
  );
}
