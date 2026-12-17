// Lógica pura de la sección "Precios" del panel (sin React ni Supabase): alertas, filtros y validación.
import { SECCION } from './catalogo.js';
import { money, norm } from './utils.js';

/** Pestañas de la sección: [id, texto]. */
export const SUBS = [
  ['revisar', 'Revisar precios'],
  ['solicitudes', 'Solicitudes'],
  ['historial', 'Historial']
];
/** Motivos de un cambio de precio: valor guardado en la base → texto. */
export const MOTIVOS = {
  desactualizado: 'Precio desactualizado',
  error: 'Error de carga o de tipeo',
  sin_precio: 'Falta el precio',
  otro: 'Otro motivo'
};
/** Estados de una solicitud: valor → [clase de CSS, texto]. */
export const EST_SOL = {
  pendiente: ['pendiente', 'Pendiente'],
  aprobada: ['aprobado', 'Aprobada'],
  rechazada: ['rechazado', 'Rechazada'],
  cancelada: ['rechazado', 'Cancelada']
};
/** Opciones del filtro de solicitudes ('' = todas). */
export const FILTROS_SOL = [
  ['pendiente', 'Pendientes'],
  ['', 'Todas'],
  ['aprobada', 'Aprobadas'],
  ['rechazada', 'Rechazadas'],
  ['cancelada', 'Canceladas']
];
/** Precio máximo aceptado (la base aplica el mismo tope). */
export const PRECIO_MAX = 100000000;

/**
 * Mediana: el valor del medio de la lista ordenada. Se usa en lugar del promedio porque un solo
 * precio mal cargado casi no la modifica.
 */
export function mediana(nums) {
  const a = [...nums].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/**
 * Detecta precios faltantes o sospechosos. Devuelve { [idProducto]: [['grave'|'leve', texto], ...] }.
 * "Sospechoso" = con centavos, o muy lejos de lo habitual en su sección y categoría (menos de 1/5 o más de 5 veces la mediana,
 * si hay al menos 3 productos con precio para comparar).
 */
export function alertasPrecio(productos) {
  // Precios agrupados por "sección|categoría", para comparar cada producto con los parecidos.
  const porCat = {};
  productos.forEach(p => {
    if (Number(p.precio) > 0) (porCat[`${p.seccion}|${p.categoria}`] ||= []).push(Number(p.precio));
  });
  const alertas = {};
  for (const p of productos) {
    const precio = Number(p.precio);
    const lista = porCat[`${p.seccion}|${p.categoria}`] || [];
    const a = [];
    if (!(precio > 0)) a.push(['grave', 'Falta el precio']);
    else {
      if (!Number.isInteger(precio)) a.push(['leve', 'Tiene centavos: ¿error de tipeo?']);
      if (lista.length >= 3) {
        const m = mediana(lista);
        if (precio < m * 0.2)
          a.push(['grave', `Muy bajo para ${p.categoria} (lo habitual ronda ${money(m)})`]);
        if (precio > m * 5)
          a.push(['grave', `Muy alto para ${p.categoria} (lo habitual ronda ${money(m)})`]);
      }
    }
    if (a.length) alertas[p.id] = a;
  }
  return alertas;
}

/** Filtra por texto (nombre o categoría, sin tildes ni mayúsculas) y, si se pide, solo los que tienen alertas. */
export function filtrarPrecios(productos, alertas, { q = '', solo = false } = {}) {
  const t = norm(q.trim());
  return productos.filter(
    p => (!solo || alertas[p.id]) && (!t || norm(`${p.nombre} ${p.categoria}`).includes(t))
  );
}

/** Motivo que se propone al abrir el formulario, según lo que se detectó. */
export function motivoInicial(p, alertas = []) {
  if (!(Number(p.precio) > 0)) return 'sin_precio';
  return alertas.length ? 'error' : 'desactualizado';
}

/** Reglas de validación del formulario de cambio de precio (formato de useFormulario.validar). */
export function reglasSolicitud({ precio, motivo, detalle }, precioActual) {
  const n = Number(precio);
  const det = String(detalle || '').trim();
  // Se compara en centavos enteros para evitar errores de redondeo con decimales.
  const igual = Math.round(n * 100) === Math.round(Number(precioActual) * 100);
  return [
    [
      'precio',
      n > 0 && n <= PRECIO_MAX && !igual,
      igual && n > 0 ? 'Es igual al precio actual.' : 'Ingresa el precio nuevo.'
    ],
    ['detalle', motivo !== 'otro' || det.length >= 5, 'Explica el motivo (mínimo 5 caracteres).']
  ];
}

/** Texto que se guarda como nota del historial en un cambio directo. */
export const notaCambio = (motivo, detalle) =>
  MOTIVOS[motivo] + (String(detalle || '').trim() ? ': ' + String(detalle).trim() : '');

/** Nombre de la sección; si es desconocida, se muestra el valor tal cual. */
export const nombreSeccion = s => SECCION[s] || s;

/** Datos de la tabla de solicitudes: qué botones corresponden según el rol y si la solicitud es propia. */
export function accionesSolicitud(s, { esStaff, esAdmin, userId }) {
  if (s.estado !== 'pendiente') return { resolver: false, cancelar: false, aviso: false };
  const propia = s.solicitado_por === userId;
  return {
    resolver: !!esStaff && (!propia || !!esAdmin),
    cancelar: propia,
    aviso: !!esStaff && propia && !esAdmin
  };
}
