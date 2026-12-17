// Lógica pura del panel de gestión (permisos por rol, secciones, filtros por fecha). Sin dependencias del navegador.
// Los permisos REALES los aplica la base de datos (RLS); aquí solo se ocultan los botones que el rol no puede usar.

export const ROLES_PERSONAL = ['vendedor', 'encargado', 'superadmin'];
export const esAdmin = rol => rol === 'superadmin';
export const esStaff = rol => ['encargado', 'superadmin'].includes(rol);
export const esVendedor = rol => rol === 'vendedor';
export const esPersonal = rol => ROLES_PERSONAL.includes(rol);

/** ¿Este rol alcanza el nivel pedido? 'admin' = super admin, 'staff' = encargado y super admin, 'personal' = todo el personal. */
export const puede = (rol, nivel) => (nivel === 'admin' ? esAdmin(rol) : nivel === 'staff' ? esStaff(rol) : esPersonal(rol));

// [id, texto de la pestaña, quién la ve]
export const SECCIONES = [
  ['productos', 'Productos', 'staff'], ['marcas', 'Marcas', 'staff'], ['promociones', 'Promociones', 'staff'], ['vouchers', 'Vouchers', 'staff'],
  ['pedidos', 'Pedidos', 'personal'], ['comprobantes', 'Comprobantes', 'personal'], ['clientes', 'Clientes', 'staff'], ['club', 'Club', 'personal'],
  ['precios', 'Precios', 'personal'], ['reclamos', 'Libro de quejas', 'staff'], ['campanas', 'Campañas', 'staff'],
  ['suscriptores', 'Suscriptores', 'staff'], ['usuarios', 'Usuarios', 'admin']
];
export const seccionesDe = rol => SECCIONES.filter(s => puede(rol, s[2]));
/** Si la sección actual no corresponde al rol, se va a la primera que sí. */
export const seccionValida = (rol, actual) => (seccionesDe(rol).some(s => s[0] === actual) ? actual : seccionesDe(rol)[0]?.[0] || null);

export const ESTADOS = {
  comprobantes: ['pendiente', 'aprobado', 'rechazado'],
  pedidos: ['pendiente', 'pagado', 'entregado', 'cancelado'],
  reclamos: ['abierto', 'en revisión', 'resuelto']
};
// Pedidos: vendedor y encargado solo avanzan el pedido (pendiente → pagado → entregado).
export const SIGUIENTES = { pendiente: ['pagado', 'entregado'], pagado: ['entregado'] };
/** Estados a los que este rol puede pasar un registro (incluye el actual). null = no puede cambiarlo, solo verlo. */
export function estadosPermitidos(rol, tabla, actual) {
  if (tabla === 'pedidos' && !esAdmin(rol)) { const ops = SIGUIENTES[actual]; return ops ? [actual, ...ops] : null; }
  return esAdmin(rol) ? ESTADOS[tabla] : null;
}

/* ---------- Filtros por fecha y estado ---------- */
export const ULTIMOS = 10;
export const LIMITE_HISTORIAL = 500;
// Argentina no tiene horario de verano: UTC-03:00 todo el año.
export const inicioDia = d => `${d}T00:00:00-03:00`;
export const finDia = d => `${d}T23:59:59.999-03:00`;
export const rangoInvertido = F => !!(F.desde && F.hasta && F.desde > F.hasta);
export const hayFiltros = F => !!(F.desde || F.hasta || F.estado);
export const filtrosVacios = () => ({ desde: '', hasta: '', estado: '', todo: false });

/** Aplica los filtros y el límite (últimos 10 o historial completo) a una consulta de Supabase. */
export function filtrar(q, F) {
  if (F.estado) q = q.eq('estado', F.estado);
  if (!rangoInvertido(F)) {
    if (F.desde) q = q.gte('created_at', inicioDia(F.desde));
    if (F.hasta) q = q.lte('created_at', finDia(F.hasta));
  }
  return q.order('created_at', { ascending: false }).limit(F.todo ? LIMITE_HISTORIAL : ULTIMOS);
}

/** Texto de resumen de una lista ("Últimos 10 de 34 pedidos"). */
export function resumenLista(F, total, mostrados, plural) {
  const base = F.todo
    ? `Historial completo: ${mostrados}${total > mostrados ? ` de ${total}` : ''} ${plural}`
    : total <= ULTIMOS ? `${total} ${plural}` : `Últimos ${ULTIMOS} de ${total} ${plural}`;
  return `${base}${hayFiltros(F) ? ' con los filtros aplicados' : ''}.`;
}

/** Cambio de precio: porcentaje de variación (null si el precio anterior era 0). */
export function variacion(antes, despues) {
  const a = Number(antes), b = Number(despues);
  return a > 0 ? (b - a) / a * 100 : null;
}

/**
 * Neutraliza "inyección de fórmulas": un texto que empieza con = + - @ (o tabulación / retorno) se
 * interpreta como fórmula al abrir el CSV en Excel o Sheets (p. ej. =HYPERLINK(...) puede filtrar datos).
 * Se antepone una comilla simple para que quede como texto. Los números y los teléfonos (+54 9 3772…,
 * -5) no se tocan: no son fórmulas.
 */
export const textoSeguroCSV = v => {
  if (typeof v !== 'string') return v;
  const peligroso = /^[=@\t\r]/.test(v) || /^[+-](?![\d\s().,-]*$)/.test(v);
  return peligroso ? `'${v}` : v;
};
/** Escapa un valor para CSV (comillas dobles, saltos de línea y separadores) y lo deja a salvo de fórmulas. */
export const celdaCSV = v => `"${String(textoSeguroCSV(v) ?? '').replace(/"/g, '""')}"`;
export const armarCSV = (encabezados, filas) => '\ufeff' + [encabezados, ...filas].map(f => f.map(celdaCSV).join(',')).join('\n');

/** Baja un archivo generado en el navegador (CSV, PDF…). */
export function descargarBlob(blob, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const exportarCSV = (nombre, encabezados, filas) => descargarBlob(new Blob([armarCSV(encabezados, filas)], { type: 'text/csv' }), nombre);
