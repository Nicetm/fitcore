import { formatHour, sameSlot, SLOT_HOURS, type WeeklySlot } from '@fitcore/shared/companionship';
import { todayInChile } from '@fitcore/shared/membership';
import { WEEKDAY_LABELS, WEEKDAY_SHORT, WEEKDAYS, type Weekday } from '@fitcore/shared/plan';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';

interface Availability {
  published: WeeklySlot[];
  /** Bloques con un alumno (pagados o reservados): no se pueden quitar. */
  taken: WeeklySlot[];
}

type SlotRow = { dia: Weekday; hora: number };

const toSlot = (row: SlotRow): WeeklySlot => ({ day: row.dia, hour: row.hora });

async function loadAvailability(trainerId: string): Promise<Availability> {
  const [published, taken] = await Promise.all([
    supabase.from('disponibilidad_trainer').select('dia, hora').eq('trainer_id', trainerId).returns<SlotRow[]>(),
    supabase.from('bloques_acompanamiento').select('dia, hora').eq('trainer_id', trainerId).gte('termino', todayInChile()).returns<SlotRow[]>(),
  ]);
  const failed = published.error ?? taken.error;
  if (failed) throw failed;
  return { published: (published.data ?? []).map(toSlot), taken: (taken.data ?? []).map(toSlot) };
}

/** El trainer marca en qué bloques de 1 hora puede acompañar alumnos en el gimnasio. */
export function AvailabilityCard({ trainerId }: { trainerId: string }) {
  const toast = useToast();
  const [availability, setAvailability] = useState<Availability>();
  const [selected, setSelected] = useState<WeeklySlot[]>([]);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(() => {
    loadAvailability(trainerId).then(
      (loaded) => {
        setAvailability(loaded);
        setSelected(loaded.published);
      },
      (caught: unknown) => toast.error(errorMessage(caught)),
    );
  }, [trainerId, toast]);

  useEffect(reload, [reload]);

  if (!availability) return null;

  const isOn = (slot: WeeklySlot) => selected.some((candidate) => sameSlot(candidate, slot));
  const isTaken = (slot: WeeklySlot) => availability.taken.some((candidate) => sameSlot(candidate, slot));
  const toggle = (slot: WeeklySlot) =>
    setSelected((current) => (isOn(slot) ? current.filter((candidate) => !sameSlot(candidate, slot)) : [...current, slot]));

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc('guardar_mi_disponibilidad', { p_bloques: selected.map((slot) => ({ dia: slot.day, hora: slot.hour })) });
    setSaving(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success('Disponibilidad guardada.');
    reload();
  };

  return (
    <article className="card form-card availability-card">
      <h2>Disponibilidad para acompañamiento</h2>
      <p className="muted small">
        Marca los bloques de 1 hora en que puedes acompañar a un alumno en el gimnasio. Cada bloque es para un solo alumno, hasta 3 días por semana.
        Se eligen al inscribirse o renovar, en la caja o desde la app. Los bloques con alumno no se pueden quitar.
      </p>
      <div className="availability-scroll">
        <table className="availability-grid">
          <thead>
            <tr>
              <th aria-label="Hora" />
              {WEEKDAYS.map((day) => (
                <th key={day} title={WEEKDAY_LABELS[day]}>
                  {WEEKDAY_SHORT[day]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SLOT_HOURS.map((hour) => (
              <tr key={hour}>
                <th scope="row" className="muted small">
                  {formatHour(hour)}
                </th>
                {WEEKDAYS.map((day) => {
                  const slot = { day, hour };
                  const taken = isTaken(slot);
                  const label = `${WEEKDAY_LABELS[day]} ${formatHour(hour)}${taken ? ', con alumno' : ''}`;
                  return (
                    <td key={day}>
                      <button
                        type="button"
                        className={['slot', isOn(slot) && 'is-on', taken && 'is-taken'].filter(Boolean).join(' ')}
                        aria-pressed={isOn(slot)}
                        aria-label={label}
                        title={label}
                        disabled={taken}
                        onClick={() => toggle(slot)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small availability-legend">
        <span className="slot is-on" aria-hidden="true" /> Disponible <span className="slot is-on is-taken" aria-hidden="true" /> Con alumno
      </p>
      <div className="actions">
        <button type="button" className="button" disabled={saving} onClick={() => void save()}>
          {saving ? 'Guardando…' : 'Guardar disponibilidad'}
        </button>
      </div>
    </article>
  );
}
