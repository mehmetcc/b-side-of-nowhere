/// <reference types="vite/client" />
import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/painterly.css';
import App from './App';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root mount element #root not found.');
}

createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
