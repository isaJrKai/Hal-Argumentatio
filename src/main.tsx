import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { BusinessProvider } from './context/BusinessContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';

// Propagate active AI model to the API client via explicit request options.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BusinessProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </BusinessProvider>
  </StrictMode>,
);
