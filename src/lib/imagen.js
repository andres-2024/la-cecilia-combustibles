// Preparación de imágenes antes de subirlas (se achican en el navegador y se pasan a WEBP).
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
/** Peso máximo del archivo que se elige (después se achica antes de subirlo). */
export const MAX_MB = 15;

/** Valida el archivo elegido. → '' si está bien, o el mensaje para el usuario. */
export function validarArchivoImagen(file) {
  if (!file) return '';
  if (!TIPOS_IMAGEN.includes(file.type)) return 'Elige una imagen JPG, PNG o WEBP.';
  if (file.size > MAX_MB * 1048576) return `La imagen es muy pesada (máximo ${MAX_MB} MB).`;
  return '';
}

/** Tamaño final manteniendo la proporción y sin agrandar. */
export function tamanoAjustado(ancho, alto, maxAncho, maxAlto) {
  const k = Math.min(1, maxAncho / ancho, maxAlto / alto);
  return { ancho: Math.round(ancho * k), alto: Math.round(alto * k) };
}

/** ¿La imagen quedó chica y puede verse borrosa? */
export const esChica = (ancho, alto, minimo) => ancho < minimo && alto < minimo;

/**
 * El cuadrado más grande que entra en la imagen, para recortar una foto de perfil.
 * En fotos verticales se toma más arriba del centro, donde suele estar la cara.
 */
export function recorteCuadrado(ancho, alto) {
  const lado = Math.min(ancho, alto);
  return { x: Math.round((ancho - lado) / 2), y: Math.round((alto - lado) / 4), lado };
}

/** Convierte lo dibujado en un <canvas> en un archivo WEBP (o JPG si el navegador no puede). */
async function aArchivo(cv) {
  // toBlob avisa con una función cuando termina; se la envuelve en una promesa para usar await.
  // 0.82 es la calidad de la compresión (de 0 a 1).
  const blob = t => new Promise(r => cv.toBlob(r, t, 0.82));
  const b = await blob('image/webp');
  return b?.type === 'image/webp' ? b : blob('image/jpeg');
}

/** Achica la imagen (ej.: máx. 1600 px de ancho) y la convierte a WEBP (o JPG si el navegador no puede). */
export async function prepararImagen(file, maxAncho = 1600, maxAlto = 1200) {
  // Decodifica el archivo para conocer su ancho y su alto reales.
  const bmp = await createImageBitmap(file);
  const { ancho, alto } = tamanoAjustado(bmp.width, bmp.height, maxAncho, maxAlto);
  // Se dibuja la imagen achicada en un <canvas> que no se muestra en la página.
  const cv = document.createElement('canvas');
  cv.width = ancho;
  cv.height = alto;
  cv.getContext('2d').drawImage(bmp, 0, 0, ancho, alto);
  const b = await aArchivo(cv);
  return {
    blob: b,
    ext: b.type === 'image/webp' ? 'webp' : 'jpg',
    ancho: cv.width,
    alto: cv.height
  };
}

/**
 * Foto de perfil: la recorta en cuadrado y la achica a 480 × 480 px. Como se vuelve a dibujar,
 * se pierden los datos ocultos del archivo (por ejemplo, el lugar donde se sacó la foto).
 */
export async function prepararAvatar(file, lado = 480) {
  const bmp = await createImageBitmap(file);
  const r = recorteCuadrado(bmp.width, bmp.height);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.min(lado, r.lado);
  const c = cv.getContext('2d');
  // Fondo blanco, por si la imagen tiene partes transparentes.
  c.fillStyle = '#fff';
  c.fillRect(0, 0, cv.width, cv.height);
  c.drawImage(bmp, r.x, r.y, r.lado, r.lado, 0, 0, cv.width, cv.height);
  return aArchivo(cv);
}

/** Nombre único para el archivo subido (así nunca pisa a otro). */
export const nombreArchivo = ext =>
  `${(crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).toLowerCase()}.${ext}`;
