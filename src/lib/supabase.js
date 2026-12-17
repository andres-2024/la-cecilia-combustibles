import { createClient } from '@supabase/supabase-js';
import { CFG, CFG_OK } from './config.js';

// Datos que trae la URL al volver de un enlace de correo (confirmación de cuenta o recuperación).
// Se leen ANTES de crear el cliente, porque Supabase limpia la URL al procesarla.
export const AUTH_URL = (() => {
  const p = new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1));
  return {
    tipo: p.get('type'),
    error: p.get('error_code') || p.get('error'),
    detalle: p.get('error_description')
  };
})();

// Cliente de Supabase (null = modo demo)
export const sb = CFG_OK
  ? createClient(CFG.url, CFG.anonKey, {
      auth: {
        // 'implicit': el enlace del correo inicia sesión aunque se abra en otro
        // navegador o en el celular (PKCE exige el mismo navegador del registro).
        flowType: 'implicit',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true
      }
    })
  : null;

if (!sb) console.info('[La Cecilia] Supabase no configurado: modo demo.');

// Dirección a la que vuelven los enlaces de los correos (confirmación y recuperación).
export const URL_SITIO = location.origin + location.pathname.replace(/admin\.html$/, 'index.html');

/**
 * Cierra la sesión. Lo normal es avisarle al servidor, que la cierra en todos los equipos; pero si
 * no hay conexión Supabase deja la sesión abierta. En ese caso se la borra al menos de este equipo
 * (importante si la computadora la usan varias personas).
 */
export async function cerrarSesionSegura() {
  if (!sb) return;
  const { error } = await sb.auth.signOut();
  if (error) await sb.auth.signOut({ scope: 'local' });
}

/** URL pública de una imagen guardada en un bucket público ('promos' o 'productos'). */
export function urlImagen(bucket, nombre) {
  return sb && /^[a-z0-9-]{8,60}\.(webp|jpg|png)$/.test(nombre || '')
    ? sb.storage.from(bucket).getPublicUrl(nombre).data.publicUrl
    : '';
}
