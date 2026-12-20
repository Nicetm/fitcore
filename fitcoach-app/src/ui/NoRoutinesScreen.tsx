import { ActionButton } from '@fitcore/training/ui/ActionButton';

/** Con el equipo y las zonas a cuidar elegidas no quedó ningún ejercicio posible para armar rutinas. */
export function NoRoutinesScreen({ onEdit }: { onEdit: () => void }) {
  return (
    <div className="screen home">
      <h1 className="title">No pude armar tus rutinas</h1>
      <p className="banner">Con tu equipo y tus zonas a cuidar no hay ejercicios que pueda proponerte. Revisa tu plan en el perfil.</p>
      <ActionButton icon="arrow-right" label="Cambiar mi plan" onClick={onEdit} />
    </div>
  );
}
