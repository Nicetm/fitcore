import { formatShortDate, todayInChile } from '@fitcore/shared/membership';
import { useState } from 'react';
import { Link } from 'react-router';
import { useNotices } from '../lib/notices';
import { Dialog } from './Dialog';
import { Icon } from './Icon';

/** Campana de la barra lateral: lo que los clientes avisaron desde la app y espera respuesta. */
export function NoticesButton() {
  const { notices, failed, reload } = useNotices();
  const [open, setOpen] = useState(false);
  const label = notices.length === 0 ? 'Avisos' : `Avisos, ${notices.length} sin atender`;

  return (
    <>
      <button
        type="button"
        className="nav-button"
        title={label}
        aria-label={label}
        onClick={() => {
          reload();
          setOpen(true);
        }}
      >
        <Icon name="bell" />
        <span>Avisos</span>
        {notices.length > 0 && <span className="nav-count">{notices.length}</span>}
      </button>

      {open && (
        <Dialog
          title="Avisos desde la app"
          onClose={() => setOpen(false)}
          actions={
            <button type="button" className="button secondary" onClick={() => setOpen(false)}>
              Cerrar
            </button>
          }
        >
          {failed && <p className="notice">No se pudieron actualizar los avisos. Revisa tu conexión.</p>}
          {notices.length === 0 ? (
            <p className="muted">No hay avisos pendientes. Aparecen aquí cuando un cliente pide algo desde la app.</p>
          ) : (
            <ul className="panel-list">
              {notices.map((notice) => {
                const content = (
                  <>
                    <span>
                      <strong className="block">{notice.client}</strong>
                      <span className="block small">{notice.title}</span>
                      <span className="muted small">{notice.detail}</span>
                    </span>
                    <span className="muted small">{formatShortDate(todayInChile(new Date(notice.createdAt)))}</span>
                  </>
                );
                return (
                  <li key={notice.key}>
                    {notice.canOpen ? (
                      <Link to={notice.to ?? `/clientes/${notice.clientId}`} className="panel-row notice-row" onClick={() => setOpen(false)}>
                        {content}
                      </Link>
                    ) : (
                      <span className="panel-row notice-row">{content}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Dialog>
      )}
    </>
  );
}
