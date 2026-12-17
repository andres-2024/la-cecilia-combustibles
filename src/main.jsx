/*
 * PUNTO DE ENTRADA DEL SITIO PÚBLICO (lo carga index.html).
 * Toma el <div id="root"> vacío de la página y dibuja ahí adentro toda la aplicación.
 * <StrictMode> solo actúa mientras se desarrolla: ejecuta los efectos dos veces para
 * ayudar a encontrar errores. En el sitio publicado no cambia nada.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './sitio/App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
