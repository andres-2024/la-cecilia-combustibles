// Lógica pura de la pestaña "Clientes" del panel: filtros, resúmenes y filas del CSV. Sin React ni Supabase.
import { COMBUSTIBLES, MESES, TIPOS_VEH } from './perfil.js';
import { ROLES, fecha, inicialDe, nf } from './utils.js';

/** Opciones del filtro "Mostrar": [valor, texto]. */
export const FILTROS_CLIENTE = [
  ['', 'Todos'],
  ['socios', 'Socios del club'],
  ['sin_club', 'Sin club'],
  ['vehiculo', 'Con vehículo'],
  ['whatsapp', 'Aceptan WhatsApp'],
  ['incompletos', 'Datos incompletos']
];
/** Títulos de las columnas del CSV (en el mismo orden que filaCSVCliente). */
export const ENCABEZADOS_CSV_CLIENTES = [
  'Nombre',
  'Apellido',
  'Correo',
  'Acepta correo',
  'Teléfono',
  'Acepta WhatsApp',
  'DNI',
  'N° de socio',
  'Puntos',
  'Cumpleaños',
  'Familia (cumpleaños)',
  'Vehículos',
  'Rol',
  'Pedidos',
  'Alta'
];

/** Nombre y apellido, o un guion si no cargó ninguno. */
export const nomCompleto = c => [c.nombre, c.apellido].filter(Boolean).join(' ') || '—';
/** Letra que va en el círculo del cliente. */
export const inicial = c => inicialDe(nomCompleto(c));
/** ¿Le falta algún dato importante? (muestra la etiqueta "Faltan datos") */
export const incompleto = c => !c.apellido || !c.telefono || !c.dni;
/**
 * Lista de datos que faltan. Cada renglón da un texto o false, y filter(Boolean) quita los
 * false.
 */
export const faltantesCliente = c =>
  [
    !c.apellido && 'apellido',
    !c.telefono && 'celular',
    !c.dni && 'DNI (no es socio)',
    !c.fecha_nacimiento && 'cumpleaños'
  ].filter(Boolean);
/** Ícono del tipo de vehículo. */
export const emojiVehiculo = v => TIPOS_VEH[v.tipo]?.[0] ?? v.tipo;
/** Vehículo en una línea: "🚗 Toyota Corolla 2018 · Nafta". */
export const verVehiculo = v =>
  `${emojiVehiculo(v)} ${[v.marca, v.modelo, v.anio].filter(Boolean).join(' ')} · ${COMBUSTIBLES[v.combustible] || v.combustible}`;
/** "2025-03-07" → "7 de marzo" */
export const cumpleTxt = d => {
  if (!d) return '';
  const [, m, x] = d.split('-');
  return `${Number(x)} de ${MESES[Number(m) - 1]}`;
};
/** "2025-03-07" → "mar. 2025" */
export const mesAnio = d => {
  if (!d) return '—';
  const [a, m] = d.split('-');
  return `${MESES[Number(m) - 1].slice(0, 3)}. ${a}`;
};
/** Edad cumplida al día "hoy" (AAAA-MM-DD); null si no hay fecha. */
export function edad(nacimiento, hoy) {
  if (!nacimiento) return null;
  const [a, m, x] = nacimiento.split('-').map(Number);
  const [ha, hm, hx] = hoy.split('-').map(Number);
  return ha - a - (hm < m || (hm === m && hx < x) ? 1 : 0);
}

// Una función por filtro: recibe un cliente y dice si se muestra.
const REGLAS = {
  socios: c => !!c.numero,
  sin_club: c => !c.numero,
  vehiculo: c => c.vehiculos.length > 0,
  whatsapp: c => c.acepta_whatsapp && !!c.telefono,
  incompletos: incompleto
};
/** Aplica el filtro "Mostrar"; un valor desconocido o vacío deja pasar a todos. */
export const filtrarClientes = (lista, filtro) =>
  REGLAS[filtro] ? lista.filter(REGLAS[filtro]) : lista;

/** Familiares por cliente: { [user_id]: [{ nombre, parentesco, dia, mes }] }. */
export const agruparFamilia = filas => {
  const g = {};
  (filas || []).forEach(m => (g[m.user_id] ||= []).push(m));
  return g;
};
/** Familiares como textos cortos para el CSV: "Sofi 7/3". */
export const familiaTxt = miembros => (miembros || []).map(m => `${m.nombre} ${m.dia}/${m.mes}`);

/** Fila del CSV de un cliente. Se respeta lo que cada uno aceptó: el teléfono sale con +549 y el permiso aparte. */
export const filaCSVCliente = (c, familia = {}) => [
  c.nombre,
  c.apellido,
  c.email,
  c.acepta_email ? 'Sí' : 'No',
  c.telefono ? '+549' + c.telefono : '',
  c.acepta_whatsapp ? 'Sí' : 'No',
  c.dni || '',
  c.numero || '',
  c.numero ? c.saldo : '',
  cumpleTxt(c.fecha_nacimiento),
  familiaTxt(familia[c.user_id]).join(' | '),
  c.vehiculos.map(verVehiculo).join(' | '),
  ROLES[c.rol] || c.rol,
  c.pedidos,
  fecha(c.alta)
];

/** ¿Se puede eliminar esta cuenta? Solo el super admin, solo clientes y nunca la propia. */
export const sePuedeEliminar = (c, esAdmin, miId) =>
  !!esAdmin && c?.rol === 'cliente' && !!c.user_id && c.user_id !== miId;

/** Datos que se muestran en la pregunta "¿Eliminar a…?", para confirmar que es la persona correcta. */
export const resumenEliminar = c => [
  ['Correo', c.email || 'Sin correo'],
  ['Club', c.numero ? `${c.numero} · ${nf(c.saldo)} pts` : 'No es socio'],
  ['DNI', c.dni || 'Sin completar'],
  ['Pedidos', c.pedidos ? nf(c.pedidos) : 'Ninguno']
];

/** ¿El error es porque falta ejecutar 21_eliminar_cliente.sql? */
export const faltaMigracionEliminar = e =>
  /eliminar_cliente|schema cache|could not find the function/i.test(e?.message || '');

/** ¿El error es porque falta ejecutar 09_clientes.sql? */
export const faltaMigracionClientes = e =>
  /clientes_listado|schema cache|does not exist/i.test(e?.message || '');
