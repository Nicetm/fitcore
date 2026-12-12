import { EQUIPMENT_LABELS, HOME_EQUIPMENT, ZONE_LABELS, ZONES, type Equipment, type Zone } from '@fitcore/shared/catalog';
import { formatShortDate, todayInChile } from '@fitcore/shared/membership';
import { DEFAULT_REEVALUATION_HOURS, GOAL_LABELS, type Goal } from '@fitcore/shared/plan';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Dialog } from '../components/Dialog';
import { PageHeader } from '../components/PageHeader';
import { useProfile } from '../lib/session';
import { errorMessage, supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import type { Evaluation } from '../lib/types';

const GOALS = Object.keys(GOAL_LABELS) as Goal[];
const FORM_ID = 'evaluation-form';

type Measure = readonly [key: MeasureKey, label: string, unit: string];
type MeasureKey = 'peso_kg' | 'grasa_pct' | 'masa_muscular_kg' | 'cintura_cm' | 'cadera_cm' | 'pecho_cm' | 'brazo_cm' | 'muslo_cm';

/** Composición corporal y perímetros, en el orden en que se toman. */
const COMPOSITION: Measure[] = [
  ['peso_kg', 'Peso', 'kg'],
  ['grasa_pct', 'Grasa corporal', '%'],
  ['masa_muscular_kg', 'Masa muscular', 'kg'],
];
const PERIMETERS: Measure[] = [
  ['cintura_cm', 'Cintura', 'cm'],
  ['cadera_cm', 'Cadera', 'cm'],
  ['pecho_cm', 'Pecho', 'cm'],
  ['brazo_cm', 'Brazo', 'cm'],
  ['muslo_cm', 'Muslo', 'cm'],
];
const MEASURES = [...COMPOSITION, ...PERIMETERS];

const decimal = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((current) => current !== value) : [...values, value];
}

/** Lo escrito en un campo de medida como número, o `null` si está vacío o no es un número. */
function parseMeasure(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Evaluación del trainer. Parte de la anterior (objetivo, zonas, días, equipo de casa) para que solo se
 * actualice lo que cambió; las medidas se ingresan de nuevo y, a la derecha, se comparan con las anteriores.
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
  const [previous, setPrevious] = useState<Evaluation>();
  const [sending, setSending] = useState(false);
  /** Guardada: se ofrece el paso siguiente, ajustar el plan a lo que cambió. */
  const [saved, setSaved] = useState(false);
  const toast = useToast();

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
        setPrevious(data);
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
    const numbers = Object.fromEntries(MEASURES.map(([key]) => [key, parseMeasure(measures[key])]));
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
      toast.error(insertError.code === '23514' ? 'Revisa los valores: alguna medida está fuera de rango.' : errorMessage(insertError));
      return;
    }
    setSaved(true);
  };

  const measureField = ([key, label, unit]: Measure) => (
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
      {previous?.[key] != null && (
        <small className="muted">
          Antes: {decimal.format(Number(previous[key]))} {unit}
        </small>
      )}
    </label>
  );

  return (
    <section>
      <PageHeader title={nombre ? `Evaluación de ${nombre}` : 'Nueva evaluación'} back={{ to: `/clientes/${id}`, label: nombre || 'Cliente' }} />

      <div className="form-with-summary">
        {/* Cuatro tarjetas en el orden de la evaluación: medir, definir objetivo, armar la rutina y planificar el seguimiento. */}
        <form id={FORM_ID} className="form-steps" onSubmit={(event) => void submit(event)}>
          <article className="card">
            <div className="card-header">
              <h2>Medidas</h2>
              <label className="inline-field">
                <span className="muted small">Fecha</span>
                <input type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} required />
              </label>
            </div>
            <h3>Composición corporal</h3>
            <div className="grid-3">{COMPOSITION.map(measureField)}</div>
            <h3>Perímetros</h3>
            <div className="grid-5">{PERIMETERS.map(measureField)}</div>
          </article>

          <article className="card">
            <h2>Objetivo y zonas a cuidar</h2>
            <h3>Objetivo</h3>
            <Chips options={GOALS.map((goal) => [goal, GOAL_LABELS[goal]])} selected={[objetivo]} onToggle={(goal) => setObjetivo(goal)} />
            <h3>Lesiones o zonas a cuidar</h3>
            <Chips options={ZONES.map((zone) => [zone, ZONE_LABELS[zone]])} selected={zonas} onToggle={(zone) => setZonas(toggle(zonas, zone))} />
            <p className="muted small hint">La app nunca le propone ejercicios que exijan estas zonas.</p>
          </article>

          <article className="card">
            <h2>Disponibilidad y equipo en casa</h2>
            <p className="muted small">Lo anotas tú con lo que te cuenta el cliente. Sirve para armar sus planes: el de gimnasio debería tener estos días.</p>
            <div className="grid-3">
              <label className="field">
                <span>Días por semana</span>
                <select value={dias} onChange={(event) => setDias(event.target.value)}>
                  {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                    <option key={value} value={value}>
                      {value} {value === 1 ? 'día' : 'días'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field span-2">
                <span>Horarios habituales</span>
                <input value={horarios} onChange={(event) => setHorarios(event.target.value)} placeholder="Lun, mié y vie 19:00" />
              </label>
            </div>
            <h3>Equipo que tiene en casa</h3>
            <Chips
              options={HOME_EQUIPMENT.map((item) => [item, EQUIPMENT_LABELS[item]])}
              selected={equipoCasa}
              onToggle={(item) => setEquipoCasa(toggle(equipoCasa, item))}
            />
            <p className="muted small hint">
              El plan casa solo propone ejercicios que se pueden hacer con este equipo. Sin nada marcado, solo con el peso del cuerpo.
            </p>
          </article>

          <article className="card">
            <h2>Seguimiento</h2>
            <div className="grid-3">
              <label className="field">
                <span>Próxima evaluación cada (horas entrenadas)</span>
                <input type="number" min={1} max={200} value={horas} onChange={(event) => setHoras(event.target.value)} required />
              </label>
              <p className="muted small span-2">
                Son horas totales desde esta evaluación, no por semana. Con {horas || '…'} h, quien entrena 3 h a la semana se reevalúa en unas{' '}
                {Number(horas) > 0 ? Math.round(Number(horas) / 3) : '…'} semanas; quien entrena 6 h, en unas{' '}
                {Number(horas) > 0 ? Math.round(Number(horas) / 6) : '…'}.
              </p>
            </div>
            <label className="field">
              <span>Observaciones (solo las ve el personal)</span>
              <textarea rows={3} value={notas} onChange={(event) => setNotas(event.target.value)} placeholder="Técnica, cargas que ajustar, lo que hay que vigilar…" />
            </label>
          </article>
        </form>

        <EvaluationSummary previous={previous} measures={measures} objetivo={objetivo} zonas={zonas} sending={sending} />
      </div>

      {saved && (
        <Dialog
          title="Evaluación guardada"
          onClose={() => navigate(`/clientes/${id}`, { replace: true })}
          actions={
            <>
              <button type="button" className="button secondary" onClick={() => navigate(`/clientes/${id}`, { replace: true })}>
                Ir a la ficha
              </button>
              <button type="button" className="button" onClick={() => navigate(`/clientes/${id}/plan/gimnasio`, { replace: true })}>
                Revisar plan gimnasio
              </button>
            </>
          }
        >
          <p className="dialog-message">
            El paso siguiente es ajustar sus planes a lo que anotaste: {dias} {dias === '1' ? 'día' : 'días'} por semana
            {zonas.length > 0 ? `, cuidando ${zonas.map((zone) => ZONE_LABELS[zone].toLowerCase()).join(', ')}` : ''} y objetivo{' '}
            {GOAL_LABELS[objetivo].toLowerCase()}.
          </p>
        </Dialog>
      )}
    </section>
  );
}

interface EvaluationSummaryProps {
  previous?: Evaluation;
  measures: Record<MeasureKey, string>;
  objetivo: Goal;
  zonas: Zone[];
  sending: boolean;
}

/** A la vista mientras se mide: cómo cambia cada medida respecto de la evaluación anterior. */
function EvaluationSummary({ previous, measures, objetivo, zonas, sending }: EvaluationSummaryProps) {
  const rows = MEASURES.map(([key, label, unit]) => ({ key, label, unit, before: previous?.[key] ?? null, now: parseMeasure(measures[key]) })).filter(
    (row) => row.before !== null || row.now !== null,
  );

  return (
    <aside className="card pos-ticket">
      <h2 className="pos-block-title">{previous ? `Comparado con el ${formatShortDate(previous.fecha)}` : 'Primera evaluación'}</h2>
      {rows.length === 0 ? (
        <p className="muted small">Las medidas que anotes aparecen aquí.</p>
      ) : (
        <dl className="compare-list">
          {rows.map((row) => {
            const change = row.before !== null && row.now !== null ? row.now - Number(row.before) : null;
            return (
              <div key={row.key} className="compare-row">
                <dt>{row.label}</dt>
                <dd>{row.now === null ? <span className="muted">—</span> : `${decimal.format(row.now)} ${row.unit}`}</dd>
                <dd className="muted small">
                  {change === null ? (row.before !== null ? `antes ${decimal.format(Number(row.before))}` : 'nueva') : change === 0 ? 'igual' : `${change > 0 ? '+' : ''}${decimal.format(change)}`}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      <p className="muted small">
        Objetivo: <strong>{GOAL_LABELS[objetivo]}</strong>
        {zonas.length > 0 && ` · cuidar ${zonas.map((zone) => ZONE_LABELS[zone].toLowerCase()).join(', ')}`}
      </p>
      <button type="submit" form={FORM_ID} className="button charge" disabled={sending}>
        {sending ? 'Guardando…' : 'Guardar evaluación'}
      </button>
    </aside>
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
