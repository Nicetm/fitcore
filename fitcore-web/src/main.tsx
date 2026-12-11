import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { App } from './App';
import { PaymentResultPage } from './pages/PaymentResultPage';
import { SessionProvider } from './lib/session';
import { ToastProvider } from './lib/toast';
import './styles.css';

/**
 * Router de datos (necesario para avisar de cambios sin guardar antes de salir de una página).
 * Las rutas se declaran en `App`, que depende de la sesión y del rol.
 */
const router = createBrowserRouter([
  // Pública: Flow devuelve aquí al cliente después de pagar su plan desde la app.
  { path: '/pago', element: <PaymentResultPage /> },
  {
    path: '*',
    element: (
      <ToastProvider>
        <SessionProvider>
          <App />
        </SessionProvider>
      </ToastProvider>
    ),
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
