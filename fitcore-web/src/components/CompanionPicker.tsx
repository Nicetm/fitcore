import { canPickSlot, formatHour, MAX_COMPANION_DAYS, sameSlot, toggleSlot, type WeeklySlot } from '@fitcore/shared/companionship';
import { formatShortDate } from '@fitcore/shared/membership';
import { WEEKDAY_LABELS, WEEKDAYS } from '@fitcore/shared/plan';
import type { CompanionSchedule } from '../lib/pos';

interface CompanionPickerProps {
  schedule: CompanionSchedule;
  trainerId: string;
  slots: WeeklySlot[];
  onChange: (trainerId: string, slots: WeeklySlot[]) => void;
}

/**
 * Trainer y hasta `MAX_COMPANION_DAYS` días por semana, un horario por día, para un mes. Solo aparecen los
 * horarios que el trainer publicó; los que ya tomó otro alumno se ven tachados y no se pueden elegir.
 */
export function CompanionPicker({ schedule, trainerId, slots, onChange }: CompanionPickerProps) {
  const trainer = schedule.trainers.find((candidate) => candidate.id === trainerId);

  if (schedule.trainers.length === 0) {
    return <p className="muted small">Ningún trainer ha publicado horarios. Pídele al administrador que los revise.</p>;
  }

  return (
    <div className="pos-companion">
      <p className="muted small">
        Un mes: del {formatShortDate(schedule.start)} al {formatShortDate(schedule.end)}.
      </p>
      <div className="chips">
        {schedule.trainers.map((candidate) => {
          const free = candidate.slots.filter((slot) => !slot.taken).length;
          return (
            <button
              key={candidate.id}
              type="button"
              className={candidate.id === trainerId ? 'chip is-on' : 'chip'}
              disabled={free === 0}
              title={free === 0 ? 'Sin horarios libres' : `${free} horarios libres`}
              onClick={() => onChange(candidate.id, [])}
            >
              {candidate.name}
              {free === 0 && ' · sin horarios libres'}
            </button>
          );
        })}
      </div>
      {trainer && (
        <p className="muted small">
          Hasta {MAX_COMPANION_DAYS} días por semana, un horario por día · elegidos {slots.length} de {MAX_COMPANION_DAYS}.
        </p>
      )}
      {trainer && (
        <div className="slot-days">
          {WEEKDAYS.filter((day) => trainer.slots.some((slot) => slot.day === day)).map((day) => (
            <div key={day} className="slot-day">
              <span className="muted small slot-day-name">{WEEKDAY_LABELS[day]}</span>
              <div className="chips">
                {trainer.slots
                  .filter((slot) => slot.day === day)
                  .map((slot) => {
                    const on = slots.some((current) => sameSlot(current, slot));
                    const full = !canPickSlot(slots, slot);
                    return (
                      <button
                        key={slot.hour}
                        type="button"
                        className={on ? 'chip is-on' : 'chip'}
                        aria-pressed={on}
                        disabled={slot.taken || full}
                        title={slot.taken ? 'Lo tomó otro alumno' : full ? `Ya eligió ${MAX_COMPANION_DAYS} días: quita uno para cambiar` : undefined}
                        onClick={() => onChange(trainerId, toggleSlot(slots, slot))}
                      >
                        {slot.taken ? <s>{formatHour(slot.hour)}</s> : formatHour(slot.hour)}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
