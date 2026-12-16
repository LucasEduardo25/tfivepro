import React from "react";
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './components/students/student-training-workspace.css';
import { recordSanitizedError } from './services/errorLogService';

// Captura erros de inicialização sem interromper a montagem do aplicativo.
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('TFIVE PRO Global window.onerror:', event.error || event.message);
    recordSanitizedError('window_onerror', event.error || event.message, {
      route: window.location.pathname + window.location.search
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error('TFIVE PRO Global unhandled rejection:', event.reason);
    recordSanitizedError('unhandled_rejection', event.reason, {
      route: window.location.pathname + window.location.search
    });
  });
}

// O Service Worker é registrado apenas em produção e em contexto seguro.
// O registro não intercepta autenticação nem operações do Supabase.
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  import.meta.env.PROD
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => registration.update().catch(() => undefined))
      .catch((error) => {
        console.warn('[TFIVE PRO PWA] Falha ao registrar Service Worker:', error);
      });
  }, { once: true });
}

const rootElement = document.getElementById('root');

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
