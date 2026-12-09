import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountGate } from './account/AccountGate';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AccountGate>
      <App />
    </AccountGate>
  </StrictMode>,
);
