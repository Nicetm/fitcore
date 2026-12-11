import { useSearchParams } from 'react-router';
import { Brand } from '../components/Brand';

/** Enlace que abre la app FitCore (esquema registrado en Android). */
const APP_LINK = 'fitcore://pago';

const RESULTS: Record<string, { title: string; text: string }> = {
  pagado: { title: 'Pago recibido', text: 'Tu plan ya quedó renovado. Vuelve a la app para seguir entrenando.' },
  pendiente: { title: 'Pago en proceso', text: 'Flow aún no confirma el pago. Tu plan se renueva apenas se confirme; puedes volver a la app.' },
  rechazado: { title: 'Pago rechazado', text: 'El medio de pago rechazó la operación. Vuelve a la app para intentarlo de nuevo o elegir otra forma de pago.' },
  anulado: { title: 'Pago anulado', text: 'La orden se anuló y no se hizo ningún cobro. Vuelve a la app para intentarlo de nuevo.' },
  error: { title: 'No pudimos confirmar el pago', text: 'Si se hizo el cobro, tu plan se renueva cuando Flow lo confirme. Ante dudas, consulta en la recepción.' },
};

/** Página pública a la que Flow devuelve al cliente después de pagar (no requiere sesión). */
export function PaymentResultPage() {
  const [params] = useSearchParams();
  const result = RESULTS[params.get('estado') ?? ''] ?? RESULTS.error;

  return (
    <div className="auth">
      <div className="card auth-card">
        <Brand />
        <h1>{result.title}</h1>
        <p className="muted">{result.text}</p>
        <a className="button" href={APP_LINK}>
          Volver a la app
        </a>
      </div>
    </div>
  );
}
