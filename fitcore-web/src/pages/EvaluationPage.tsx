import { EQUIPMENT_LABELS, HOME_EQUIPMENT, ZONE_LABELS, ZONES, type Equipment, type Zone } from '@fitcore/shared/catalog';
import { todayInChile } from '@fitcore/shared/membership';
import { DEFAULT_REEVALUATION_HOURS, GOAL_LABELS, type Goal } from '@fitcore/shared/plan';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import type { Evaluation } from '../lib/types';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];

/** Medidas en el orden del formulario: campo, etiqueta y unidad. */
const MEASURES = [
  ['peso_kg', 'Peso', 'kg'],
  ['grasa_pct', 'Grasa corporal', '%'],
  ['masa_muscular_kg', 'Masa muscular', 'kg'],
  ['cintura_cm', 'Cintura', 'cm'],
  ['cadera_cm', 'Cadera', 'cm'],
  ['pecho_cm', 'Pecho', 'cm'],
  ['brazo_cm', 'Brazo', 'cm'],
  ['muslo_cm', 'Muslo', 'cm'],
] as const;

type MeasureKey = (typeof MEASURES)[number][0];

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}

/**
 * Evaluación del trainer. La siguiente parte de la anterior (objetivo, lesiones, días, equipo de casa)
 * para que solo se actualice lo que cambió; las medidas se ingresan de nuevo.
 */
export function EvaluationPage() {
  const { id = '' } = useParams();
  const profile = useProfile();
  const navigate = useNavigate();
  const [measures, setMeasures] = useState<Record<MeasureKey, string>>(
    Object.fromEntries(MEASURES.map(([key]) => [key, ''])) as Record<MeasureKey, string>,
  );
  const [fecha, setFecha] = useState(todayInChile());
  const [objetivo, setObjetivo] = useState<Goal>('ganar_musculo');
  const [zonas, setZonas] = useState<Zone[]>([]);
  const [dias, setDias] = useState('3');
  const [horarios, setHorarios] = useState('');
  const [equipoCasa, setEquipoCasa] = useState<Equipment[]>([]);
  const [horas, setHoras] = useState(String(DEFAULT_REEVALUATION_HOURS));
  const [notas, setNotas] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    supabase.from('perfiles').select('nombre').eq('id', id).single<{ nombre: string }>().then(({ data }) => setNombre(data?.nombre ?? ''));
    supabase
      .from('evaluaciones')
      .select('*')
      .eq('cliente_id', id)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle<Evaluation>()
      .then(({ data }) => {
        if (!data) return;
        setObjetivo(data.objetivo);
        setZonas(data.zonas_cuidar);
        setDias(String(data.dias_semana));
        setHorarios(data.horarios ?? '');
        setEquipoCasa(data.equipo_casa);
        setHoras(String(data.horas_reevaluacion));
      });
  }, [id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSending(true);
    setError(null);
    const numbers = Object.fromEntries(MEASURES.map(([key]) => [key, measures[key] === '' ? null : Number(measures[key].replace(',', '.'))]));
    const { error: insertError } = await supabase.from('evaluaciones').insert({
      cliente_id: id,
      fecha,
      ...numbers,
      objetivo,
      zonas_cuidar: zonas,
      dias_semana: Number(dias),
      horarios: horarios.trim() || null,
      equipo_casa: equipoCasa,
      horas_reevaluacion: Number(horas),
      notas: notas.trim() || null,
      evaluado_por: profile.id,
    });
    setSending(false);
    if (insertError) {
      setError(insertError.code === '23514' ? 'Revisa los valores: alguna medida está fuera de rango.' : errorMessage(insertError));
      return;
    }
    navigate(`/clientes/${id}`, { replace: true });
  };

  return (
    <section>
      <header className="page-header">
        <div>
          <Link to={`/clientes/${id}`} className="muted small">
            ‹ {nombre || 'Cliente'}
          </Link>
          <h1>Nueva evaluación</h1>
        </div>
      </header>

      <form className="card form" onSubmit={(event) => void submit(event)}>
        <fieldset>
          <legend>Medidas</legend>
          <div className="grid-4">
            <label className="field">
              <span>Fecha</span>
              <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} required />
            </label>
            {MEASURES.map(([key, label, unit]) => (
              <label key={key} className="field">
                <span>
                  {label} ({unit})
                </span>
                <input
                  inputMode="decimal"
                  value={measures[key]}
                  onChange={(event) => setMeasures({ ...measures, [key]: event.target.value })}
                  pattern="\d+([.,]\d)?"
                  title="Número con hasta un decimal"
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Objetivo</legend>
          <Chips options={GOALS.map((goal) => [goal, GOAL_LABELS[goal]])} selected={[objetivo]} onToggle={(goal) => setObjetivo(goal)} />
        </fieldset>

        <fieldset>
          <legend>Lesiones o zonas a cuidar</legend>
          <Chips options={ZONES.map((zone) => [zone, ZONE_LABELS[zone]])} selected={zonas} onToggle={(zone) => setZonas(toggle(zonas, zone))} />
          <p className="muted small hint">La app nunca propone al cliente reemplazos que exijan estas zonas.</p>
        </fieldset>

        <fieldset>
          <legend>Disponibilidad</legend>
          <div className="grid-3">
            <label className="field">
              <span>Días por semana</span>
              <select value={dias} onChange={(event) => setDias(event.target.value)}>
                {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="field span-2">
              <span>Horarios habituales</span>
              <input value={horarios} onChange={(event) => setHorarios(event.target.value)} placeholder="Lun, mié y vie 19:00" />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Equipo en casa</legend>
          <Chips
            options={HOME_EQUIPMENT.map((item) => [item, EQUIPMENT_LABELS[item]])}
            selected={equipoCasa}
            onToggle={(item) => setEquipoCasa(toggle(equipoCasa, item))}
          />
          <p className="muted small hint">Sin equipo marcado, el plan de casa solo usa ejercicios con peso corporal.</p>
        </fieldset>

        <fieldset>
          <legend>Próxima evaluación</legend>
          <label className="field narrow">
            <span>Cada cuántas horas entrenadas</span>
            <input type="number" min={1} max={200} value={horas} onChange={(event) => setHoras(event.target.value)} required />
          </label>
          <p className="muted small hint">
            Son horas totales de entrenamiento desde esta evaluación, no por semana. Con {horas || '…'} h, quien entrena 3 h por semana se reevalúa en unas{' '}
            {Number(horas) > 0 ? Math.round(Number(horas) / 3) : '…'} semanas, y quien entrena 6 h por semana, en unas{' '}
            {Number(horas) > 0 ? Math.round(Number(horas) / 6) : '…'}.
          </p>
        </fieldset>

        <label className="field">
          <span>Notas (solo las ve el personal)</span>
          <textarea rows={3} value={notas} onChange={(event) => setNotas(event.target.value)} />
        </label>

        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="submit" className="button" disabled={sending}>
            {sending ? 'Guardando…' : 'Guardar evaluación'}
          </button>
        </div>
      </form>
    </section>
  );
}

interface ChipsProps<T extends string> {
  options: [T, string][];
  selected: T[];
  onToggle: (value: T) => void;
}

function Chips<T extends string>({ options, selected, onToggle }: ChipsProps<T>): ReactNode {
  return (
    <div className="chips">
      {options.map(([value, label]) => (
        <button key={value} type="button" className={selected.includes(value) ? 'chip is-on' : 'chip'} aria-pressed={selected.includes(value)} onClick={() => onToggle(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}
