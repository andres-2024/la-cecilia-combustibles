// Utilidades puras compartidas por todo el sitio (se pueden probar sin navegador).

/** Precio en formato argentino: 1234.5 → "$1.234,5". Vacío o null se toma como 0. */
export const money = n =>
  '$' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Texto que se envía a la estación por WhatsApp al consultar por un producto. */
export const mensajeConsulta = (nombre, precio, enlace) =>
  `Hola, quisiera consultar por: ${nombre} (${money(precio)}). Lo vi acá: ${enlace}`;
/** Número con puntos de miles: 1500 → "1.500" ("nf" viene de "number format"). */
export const nf = n => Number(n || 0).toLocaleString('es-AR');
/**
 * Texto "normalizado" para comparar o buscar: en minúsculas y sin tildes ("Café" → "cafe").
 * normalize('NFD') separa cada letra de su tilde y el replace borra las tildes sueltas.
 */
export const norm = s =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
/** ¿Tiene forma de correo? (algo + @ + algo + punto + 2 letras o más) */
export const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
/** Texto apto para usar como clase de CSS: "en revisión" → "en-revision". */
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-');
/** Fecha y hora cortas: "17/12/26, 14:25". */
export const fecha = d =>
  new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
/** Primera letra de un nombre, en mayúscula: va en el círculo de quien no tiene foto. */
export const inicialDe = nombre => (String(nombre || '').trim()[0] || '?').toUpperCase();
/** Deja solo los números de un texto: "30.123.456" → "30123456". */
export const digitos = v => String(v).replace(/\D/g, '');
/** Teléfono de cualquier tipo: solo símbolos permitidos y entre 8 y 15 números. */
export const telOk = v =>
  /^\+?[0-9()\s.-]+$/.test(v) && digitos(v).length >= 8 && digitos(v).length <= 15;

/** Cómo se muestra cada rol en pantalla (la clave es el valor guardado en la base). */
export const ROLES = {
  cliente: 'Cliente',
  vendedor: 'Vendedor/a',
  encargado: 'Encargado/a',
  superadmin: 'Super admin'
};
/** Nombre de cada sección del catálogo (la clave es el valor guardado en la base). */
export const SECC = { mercado: 'Mini-Mercado', playa: 'Playa de combustibles' };

// Normaliza un celular argentino a 10 dígitos (código de área + número), quitando +54 9, el 0 y el 15.
export function normalizarCel(txt) {
  let d = String(txt || '').replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('54')) {
    // +54 (y el 9 de celular)
    d = d.slice(2);
    if (d.startsWith('9') && d.length > 10) d = d.slice(1);
  }
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 12)
    for (const i of [2, 3, 4])
      if (d.slice(i, i + 2) === '15') {
        d = d.slice(0, i) + d.slice(i + 2);
        break;
      }
  return d;
}
/**
 * Códigos de área argentinos de 3 cifras. Buenos Aires es 11 (2 cifras) y todos los demás son de
 * 4 cifras, como 3772 (Paso de los Libres).
 */
const AREAS_DE_3 = new Set(
  (
    '220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 345 ' +
    '348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'
  ).split(' ')
);

/**
 * Celular de 10 números separado para leerlo mejor: código de área, y el resto con un guion antes
 * de los últimos 4. Ejemplos: "11 4444-5555", "351 555-1234", "3772 40-6053".
 */
export function verCel(t) {
  if (!t) return '';
  const largoArea = t.startsWith('11') ? 2 : AREAS_DE_3.has(t.slice(0, 3)) ? 3 : 4;
  return `${t.slice(0, largoArea)} ${t.slice(largoArea, -4)}-${t.slice(-4)}`;
}

/** ¿Es un celular argentino completo? (10 números, sin contar 0, 15 ni +54 9) */
export const celOk = v => normalizarCel(v).length === 10;

/** "Más información" de un producto: los renglones que empiezan con "-", "•" o "*" son viñetas;
 *  el resto, párrafos. Devuelve bloques de datos (React los dibuja como texto, sin HTML). */
export function parsearTexto(t) {
  const bloques = [];
  let lista = [];
  // Termina la lista de viñetas en curso (si tiene algo) y la agrega como un bloque.
  const cerrar = () => {
    if (lista.length) bloques.push({ tipo: 'ul', items: lista });
    lista = [];
  };
  String(t || '')
    .split(/\r?\n/)
    .forEach(r => {
      const l = r.trim();
      const m = l.match(/^[-•*]\s*(.+)$/);
      if (m) lista.push(m[1]);
      else {
        cerrar();
        if (l) bloques.push({ tipo: 'p', texto: l });
      }
    });
  cerrar();
  return bloques;
}

/** Identificador único para nombrar archivos (con un reemplazo para navegadores viejos). */
export const uuid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
