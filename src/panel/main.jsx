/*
 * PUNTO DE ENTRADA DEL PANEL DE GESTIÓN (lo carga admin.html).
 * Igual que src/main.jsx, pero dibuja el panel en lugar del sitio público.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import PanelApp from './PanelApp.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PanelApp />
  </StrictMode>
);
