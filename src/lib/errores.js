// Traduce los errores más comunes de Supabase a mensajes para el usuario.
export function traducirError(err) {
  if (!err) return 'Ocurrió un error. Intenta de nuevo.';
  // Mensajes propios lanzados desde las funciones SQL con "raise exception" (código P0001):
  // son validaciones esperadas y ya están escritas en español para el usuario.
  if (err?.code === 'P0001' && err.message) return err.message;
  const m = String(err?.message || err || '') + ' ' + String(err?.code || '');
  const tabla = [
    [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
    [/email not confirmed/i, 'Confirma tu correo antes de ingresar (revisa tu bandeja de entrada).'],
    [/already registered|already been registered/i, 'Ese correo ya tiene una cuenta. Ingresa con tu contraseña.'],
    [/password should be at least/i, 'La contraseña es demasiado corta.'],
    [/email rate limit|over_email_send_rate_limit/i, 'Por ahora no podemos enviar más correos (límite del servidor de correo). Intenta de nuevo en una hora.'],
    [/rate limit|too many/i, 'Demasiados intentos. Espera unos minutos y vuelve a probar.'],
    [/row-level security|permission denied|not allowed/i, 'No tienes permiso para realizar esta acción.'],
    [/mime type|invalid.*type/i, 'Tipo de archivo no permitido. Usa JPG, PNG, WEBP o PDF.'],
    [/maximum allowed size|too large|payload/i, 'El archivo supera el tamaño máximo (5 MB).'],
    [/failed to fetch|network/i, 'Sin conexión con el servidor. Revisa tu internet.'],
    [/duplicate key/i, 'Ese registro ya existe.'],
    [/should be different from the old/i, 'La nueva contraseña debe ser distinta de la anterior.'],
    [/auth session missing|session.*expired|jwt expired/i, 'El enlace venció. Pide uno nuevo desde «¿Olvidaste tu contraseña?».'],
    [/unable to validate email|invalid.*email/i, 'Ingresa un correo válido.']
  ];
  if (/debes|pedido|vac[ií]o|propio rol|^ingresa|más tarde/i.test(m)) return m;
  if (/reclamos_telefono_check/.test(m)) return 'Revisa el número de teléfono.';
  if (/reclamos_email_check/.test(m)) return 'Revisa el correo electrónico.';
  // Errores esperados (contraseña incorrecta, sin conexión, etc.): se muestra el mensaje y no se ensucia la consola.
  for (const [re, txt] of tabla) if (re.test(m)) { console.warn('[La Cecilia]', m.trim()); return txt; }
  console.error(err);
  return 'Ocurrió un error. Intenta de nuevo.';
}
