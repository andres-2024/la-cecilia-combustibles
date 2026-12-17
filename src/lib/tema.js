// Tema de la página (oscuro por defecto, claro opcional). La elección se guarda en el navegador de la persona.
export const CLAVE_TEMA = 'lcc-tema';
/** Temas que existen. El primero es el predeterminado. */
export const TEMAS = ['oscuro', 'claro'];
// Color de la barra del navegador en el celular, para cada tema.
const COLOR_BARRA = { oscuro: '#0b110e', claro: '#ffffff' };

/** Lee el tema guardado; ante cualquier duda (nada guardado, valor raro, almacenamiento bloqueado) usa el oscuro. */
export function leerTema(almacen = globalThis.localStorage) {
  try {
    const t = almacen?.getItem(CLAVE_TEMA);
    return TEMAS.includes(t) ? t : 'oscuro';
  } catch {
    return 'oscuro';
  }
}
/** Guarda el tema elegido en este navegador. */
export function guardarTema(t, almacen = globalThis.localStorage) {
  try {
    almacen?.setItem(CLAVE_TEMA, t);
  } catch {
    /* modo privado: el cambio vale solo para esta visita */
  }
}
/** Aplica el tema al documento (atributo data-tema, color de la barra del navegador). */
export function aplicarTema(t, doc = globalThis.document) {
  if (!doc) return;
  const tema = TEMAS.includes(t) ? t : 'oscuro';
  if (tema === 'claro') doc.documentElement.dataset.tema = 'claro';
  else delete doc.documentElement.dataset.tema;
  doc.querySelector('meta[name=theme-color]')?.setAttribute('content', COLOR_BARRA[tema]);
}
/** Devuelve el tema contrario al que se le pasa. */
export const otroTema = t => (t === 'claro' ? 'oscuro' : 'claro');
