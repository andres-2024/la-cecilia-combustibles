/*
 * FOTOS DE PERFIL DE LOS CLIENTES.
 * Se guardan en el espacio PRIVADO "avatares" de Supabase (supabase/18_foto_cliente.sql). No
 * tienen dirección pública: para mostrar una foto hay que pedirle a Supabase un enlace temporal,
 * y Supabase solo se lo da al dueño de la foto o al personal de la estación.
 */
import { sb } from './supabase.js';

const BUCKET = 'avatares';
/** Cuánto dura cada enlace temporal, en segundos (1 hora). */
export const DURACION = 3600;

/** Dónde se guarda la foto de una persona. El nombre es fijo: una foto nueva reemplaza a la anterior. */
export const rutaFoto = uid => `${uid}/foto`;

/**
 * Pide los enlaces temporales de varias personas en una sola consulta.
 * Devuelve { id: enlace } y solo incluye a quienes tienen foto.
 */
export async function enlacesFotos(ids) {
  if (!sb || !ids.length) return {};
  const { data, error } = await sb.storage
    .from(BUCKET)
    .createSignedUrls(ids.map(rutaFoto), DURACION);
  if (error) throw error;
  const fotos = {};
  for (const x of data) {
    // Quien no tiene foto viene sin enlace. La ruta es "<id>/foto": el id es la primera parte.
    if (x.signedUrl && x.path) fotos[x.path.split('/')[0]] = x.signedUrl;
  }
  return fotos;
}

/** Sube la foto ya achicada (o reemplaza la que había: eso hace "upsert"). Si falla, lanza el error. */
export async function subirFoto(uid, blob) {
  const { error } = await sb.storage
    .from(BUCKET)
    .upload(rutaFoto(uid), blob, { contentType: blob.type, upsert: true });
  if (error) throw error;
}

/** Borra la foto. Si falla, lanza el error. */
export async function quitarFoto(uid) {
  const { error } = await sb.storage.from(BUCKET).remove([rutaFoto(uid)]);
  if (error) throw error;
}
