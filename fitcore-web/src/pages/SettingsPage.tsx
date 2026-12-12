import { PageHeader } from '../components/PageHeader';
import { PaymentSettings } from '../components/PaymentSettings';

/** Configuración del gimnasio (solo admin): precios de los planes y la cuenta para transferencias. */
export function SettingsPage() {
  return (
    <section>
      <PageHeader title="Configuración" subtitle="Precios de los planes y del personal trainer, y la cuenta donde los clientes transfieren." />
      <PaymentSettings />
    </section>
  );
}
