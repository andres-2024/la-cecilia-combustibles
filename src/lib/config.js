// =====================================================================
//  Configuración de Supabase
//  Los valores salen de variables de entorno de Vite (archivo .env, ver .env.example).
//  Si no hay variables, se usan los del proyecto de producción.
//
//  Esta clave es PÚBLICA por diseño (va en el navegador). La seguridad
//  la dan las políticas RLS definidas en supabase/schema.sql.
//  ⚠️  NUNCA pongas aquí la "secret" key (sb_secret_...) ni la "service_role".
//
//  Para el MODO DEMO (datos de ejemplo, sin login ni envío real) defina
//  VITE_SUPABASE_URL= y VITE_SUPABASE_ANON_KEY= vacíos.
// =====================================================================
// Vite reemplaza import.meta.env por los valores del archivo .env al compilar.
const env = import.meta.env;

/** "??" usa el segundo valor solo si el primero no existe (un texto vacío sí cuenta como valor). */
export const CFG = {
  url: env.VITE_SUPABASE_URL ?? 'https://pctuavlmbwcjlmjgaexa.supabase.co',
  anonKey: env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_J0QiBh214-Bj67qdZ719lQ_jgkQAmFQ'
};
/** true si hay datos para conectarse; false = modo demo. */
export const CFG_OK = !!(CFG.url && CFG.anonKey);

// Teléfono de la estación (WhatsApp), solo dígitos con código de país.
export const WA_ESTACION = '5493772406053';
