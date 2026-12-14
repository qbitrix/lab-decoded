import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// handy for console debugging and automated tests
import { useLab } from './lab/store';
(window as any).labStore = useLab;
import { BUILTIN } from './lab/experiments';
(window as any).labExperiments = BUILTIN;
