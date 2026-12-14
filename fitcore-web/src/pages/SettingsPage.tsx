import { PageHeader } from '../components/PageHeader';
import { PaymentSettings } from '../components/PaymentSettings';
import { SalePlansCard } from '../components/SalePlansCard';

/** Configuración del gimnasio (solo admin): los planes que se venden, el precio del personal trainer y la cuenta para transferencias. */
export function SettingsPage() {
  return (
    <section>
      <PageHeader title="Configuración" subtitle="Los planes que se venden, el precio del acompañamiento con coach y la cuenta donde los clientes transfieren." />
      <SalePlansCard />
      <PaymentSettings />
    </section>
  );
}
