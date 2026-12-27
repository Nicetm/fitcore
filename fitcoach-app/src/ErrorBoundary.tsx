import { ActionButton } from '@fitcore/training/ui/ActionButton';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Último resguardo: un error inesperado al dibujar la app muestra cómo seguir en vez de una pantalla en blanco. Lo
 * guardado en el teléfono no se toca; reabrir suele bastar.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('FitCoach dejó de funcionar', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="screen home">
        <h1 className="title">Algo falló</h1>
        <p className="banner">La app tuvo un problema inesperado. Tus datos están guardados; vuelve a abrirla para seguir.</p>
        <ActionButton icon="refresh" label="Volver a abrir" onClick={() => window.location.reload()} />
      </div>
    );
  }
}
