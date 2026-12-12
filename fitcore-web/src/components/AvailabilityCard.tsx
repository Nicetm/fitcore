import { formatHour, sameSlot, SLOT_HOURS, type WeeklySlot } from '@fitcore/shared/companionship';
import { formatShortDate } from '@fitcore/shared/membership';
import { WEEKDAY_LABELS, WEEKDAY_SHORT, WEEKDAYS, type Weekday } from '@fitcore/shared/plan';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';

/** Alumno en un bloque: pagado o reservado sin pagar. */
interface Booking {
  slot: WeeklySlot;
  student: string;
  start: string;
  end: string;
  pending: boolean;
}

interface Availability {
  published: WeeklySlot[];
  /** Bloques con un alumno, ordenados por inicio: no se pueden quitar. */
  bookings: Booking[];
}

type SlotRow = { dia: Weekday; hora: number };

interface AgendaRow extends SlotRow {
  alumno: string;
  inicio: string;
  termino: string;
  pendiente: boolean;
}

const toSlot = (row: SlotRow): WeeklySlot => ({ day: row.dia, hour: row.hora });

async function loadAvailability(trainerId: string): Promise<Availability> {
  const [published, agenda] = await Promise.all([
    supabase.from('disponibilidad_trainer').select('dia, hora').eq('trainer_id', trainerId).returns<SlotRow[]>(),
    // Sin tipos generados de la base de datos: se declara la forma de las filas.
    supabase.rpc('mi_agenda_acompanamiento') as PromiseLike<{ data: AgendaRow[] | null; error: Error | null }>,
  ]);
  const failed = published.error ?? agenda.error;
  if (failed) throw failed;
  return {
    published: (published.data ?? []).map(toSlot),
    bookings: (agenda.data ?? []).map((row) => ({ slot: toSlot(row), student: row.alumno, start: row.inicio, end: row.termino, pending: row.pendiente })),
  };
}

/** «Antonia Herrera, del 12 dic 2026 al 11 ene 2027 (sin pagar)». */
function describeBooking(booking: Booking): string {
  return `${booking.student}, del ${formatShortDate(booking.start)} al ${formatShortDate(booking.end)}${booking.pending ? ' (reservado, sin pagar)' : ''}`;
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
  const bookingsAt = (slot: WeeklySlot) => availability.bookings.filter((booking) => sameSlot(booking.slot, slot));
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
                  // El mismo bloque puede tener a un alumno este mes y a otro el siguiente: se muestra el primero.
                  const bookings = bookingsAt(slot);
                  const [current] = bookings;
                  const label = [`${WEEKDAY_LABELS[day]} ${formatHour(hour)}`, ...bookings.map(describeBooking)].join(' · ');
                  return (
                    <td key={day}>
                      <button
                        type="button"
                        className={['slot', isOn(slot) && 'is-on', current && 'is-taken', current?.pending && 'is-pending'].filter(Boolean).join(' ')}
                        aria-pressed={isOn(slot)}
                        aria-label={label}
                        title={label}
                        disabled={current !== undefined}
                        onClick={() => toggle(slot)}
                      >
                        {current && (
                          <span className="slot-name">
                            {current.student.split(' ')[0]}
                            {bookings.length > 1 && ` +${bookings.length - 1}`}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="availability-footer">
        <p className="muted small availability-legend">
          <span className="slot is-on" aria-hidden="true" /> Disponible <span className="slot is-on is-taken" aria-hidden="true" /> Con alumno
          <span className="slot is-on is-taken is-pending" aria-hidden="true" /> Reservado, sin pagar
        </p>
        <div className="actions">
          <button type="button" className="button" disabled={saving} onClick={() => void save()}>
            {saving ? 'Guardando…' : 'Guardar disponibilidad'}
          </button>
        </div>
      </div>
    </article>
  );
}
