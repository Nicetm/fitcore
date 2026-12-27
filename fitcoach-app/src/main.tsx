import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fitcore/brand/base.css';
import '@fitcore/training/training.css';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
