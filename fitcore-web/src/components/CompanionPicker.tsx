import { formatHour, sameSlot, type WeeklySlot } from '@fitcore/shared/companionship';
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
 * Trainer y un horario por día (se repite cada semana) para un mes de acompañamiento. Solo aparecen los
 * horarios que el trainer publicó; los que ya tomó otro alumno se ven tachados y no se pueden elegir.
 */
export function CompanionPicker({ schedule, trainerId, slots, onChange }: CompanionPickerProps) {
  const trainer = schedule.trainers.find((candidate) => candidate.id === trainerId);
  const pick = (slot: WeeklySlot) => {
    const sameDay = slots.find((current) => current.day === slot.day);
    const others = slots.filter((current) => current.day !== slot.day);
    onChange(trainerId, sameDay && sameSlot(sameDay, slot) ? others : [...others, slot]);
  };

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
        <div className="slot-days">
          {WEEKDAYS.filter((day) => trainer.slots.some((slot) => slot.day === day)).map((day) => (
            <div key={day} className="slot-day">
              <span className="muted small slot-day-name">{WEEKDAY_LABELS[day]}</span>
              <div className="chips">
                {trainer.slots
                  .filter((slot) => slot.day === day)
                  .map((slot) => {
                    const on = slots.some((current) => sameSlot(current, slot));
                    return (
                      <button
                        key={slot.hour}
                        type="button"
                        className={on ? 'chip is-on' : 'chip'}
                        aria-pressed={on}
                        disabled={slot.taken}
                        title={slot.taken ? 'Lo tomó otro alumno' : undefined}
                        onClick={() => pick(slot)}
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
