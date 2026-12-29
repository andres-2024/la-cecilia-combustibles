// Lógica pura del panel del Club (cargar consumo, vouchers, filtros de consumos, reglas). Sin React ni Supabase.
// Los puntos y las validaciones definitivas las hace siempre la base de datos; aquí se ayuda a completar bien los formularios.
import { rangoInvertido, sumarDias } from './club.js';
import { norm } from './utils.js';

// [id, texto, quién la ve]  ('personal' incluye al vendedor)
export const SUBS_CLUB = [
  ['cargar', 'Cargar consumo', 'personal'],
  ['voucher', 'Validar voucher', 'personal'],
  ['tickets', 'Tickets a revisar', 'staff'],
  ['socios', 'Socios', 'staff'],
  ['consumos', 'Consumos', 'staff'],
  ['control', 'Control por persona', 'staff'],
  ['reglas', 'Reglas', 'admin']
];
/** Explicación de los vouchers de regalo, para quien atiende la caja. */
export const V_TIPO = {
  bienvenida: '🎁 Voucher de bienvenida del club',
  cumpleanos: '🎂 Regalo de cumpleaños',
  aceite: '🛢️ Oferta de cambio de aceite: aplica en lubricantes y cambio de aceite',
  carga: '⛽ Voucher de carga comprado en la web: vale ese monto en combustible'
};
/** Estado del voucher → [clase de CSS, texto]. */
export const ETIQUETA_VOUCHER = {
  vigente: ['aprobado', 'Vigente'],
  usado: ['pendiente', 'Ya usado'],
  vencido: ['rechazado', 'Vencido'],
  anulado: ['rechazado', 'Anulado']
};
/** Parte del "select" que trae, junto con cada consumo, los datos del socio desde otras tablas. */
export const EMBED_SOCIO =
  'profiles!club_consumos_user_id_fkey(nombre,email,club_socios(numero,dni))';
/** Cuántos consumos se ven al entrar, cuántos como máximo, y el monto más alto aceptado. */
export const ULTIMOS_CONSUMOS = 10;
export const LIMITE_CONSUMOS = 500;
export const MAX_CONSUMO = 10000000;

/** Subsecciones que ve un rol, según la función puede(nivel) del panel. */
export const subsVisibles = puede => SUBS_CLUB.filter(s => puede(s[2]));
/** Si la subsección actual no corresponde al rol, se vuelve a "cargar". */
export const subValida = (puede, actual) =>
  subsVisibles(puede).some(s => s[0] === actual) ? actual : 'cargar';

/** Datos del socio de un consumo (el embed puede venir como objeto o como lista de un elemento). */
export function socioDe(r) {
  const pr = r.profiles || {};
  const cs = Array.isArray(pr.club_socios) ? pr.club_socios[0] : pr.club_socios;
  return { nombre: pr.nombre || pr.email || '—', numero: cs?.numero || '', dni: cs?.dni || '' };
}
/** Nombre de un producto a partir de su código. */
export const nombreProducto = (productos, codigo) =>
  productos.find(p => p.codigo === codigo)?.nombre || codigo;

/** Puntos que sumaría un ticket (por cada $1.000 completos). Es solo una ayuda: los calcula la base. */
export const puntosEstimados = (producto, monto) =>
  producto && Number(monto) > 0 ? Math.floor(Number(monto) / 1000) * producto.puntos_por_mil : null;

/** Reglas del formulario "Cargar consumo" (formato de useFormulario.validar). */
export function reglasConsumo({ monto, ticket, fecha }, hoy, dias) {
  const m = Number(monto);
  return [
    ['monto', m > 0 && m <= MAX_CONSUMO, 'Ingresa el monto del ticket.'],
    ['ticket', String(ticket).replace(/\s/g, '').length >= 3, 'Ingresa el número de ticket.'],
    [
      'fecha',
      !!fecha && fecha <= hoy && fecha >= sumarDias(hoy, -dias),
      `La fecha debe ser de los últimos ${dias} días.`
    ]
  ];
}

/** ¿Alguno de los filtros de consumos está aplicado? */
export const hayFiltrosConsumo = F => !!(F.desde || F.hasta || F.estado || F.producto);
/** Estado inicial de los filtros de la pestaña Consumos. */
export const filtrosConsumoVacios = () => ({
  desde: '',
  hasta: '',
  estado: '',
  producto: '',
  todo: false
});
export { rangoInvertido };

/** Totales de lo que se ve en pantalla (solo los consumos acreditados suman). */
export function totalesConsumos(filas) {
  const acred = filas.filter(c => c.estado === 'acreditado');
  return {
    monto: acred.reduce((a, c) => a + Number(c.monto), 0),
    puntos: acred.reduce((a, c) => a + c.puntos, 0)
  };
}
/** Texto de la cuenta: "Últimos 10 de 25", "Historial: 25 de 40", "7"… */
export function resumenConsumos(F, total, mostrados) {
  const base = F.todo
    ? `Historial: ${mostrados}${total > mostrados ? ` de ${total}` : ''}`
    : total <= ULTIMOS_CONSUMOS
      ? `${total}`
      : `Últimos ${ULTIMOS_CONSUMOS} de ${total}`;
  return `${base} consumo(s)${hayFiltrosConsumo(F) ? ' con los filtros aplicados' : ''}`;
}

/** Período inicial del control por persona: los últimos 30 días. */
export const periodoControl = hoy => ({ desde: sumarDias(hoy, -30), hasta: hoy });
/** ¿Están las dos fechas y en el orden correcto? */
export const periodoValido = P => !!(P.desde && P.hasta && P.desde <= P.hasta);

/** Entero dentro de un rango (para las reglas del club). */
export const entero = (v, min, max) =>
  v !== '' && v !== null && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;
/** Código interno de un producto nuevo: minúsculas, sin tildes, con guiones bajos. */
export const slugCodigo = t =>
  norm(t)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 30);

// R arma una regla numérica. Los MSG… son los mensajes de error que se repiten.
const R = (n, min, max, msg) => [n, min, max, msg];
const MSG365 = 'Entre 1 y 365 días.';
const MSG100 = 'Entre 0 y 100.';
const MSGPTS = 'Entre 0 y 100.000.';
const MSG36 = 'Entre 1 y 36 meses.';
/** Campos numéricos de las reglas generales: [nombre, mínimo, máximo, mensaje]. */
export const CAMPOS_GENERALES = [
  R('puntos_bienvenida', 0, 100000, MSGPTS),
  R('meses_vencimiento', 1, 36, MSG36),
  R('dias_voucher', 1, 365, MSG365),
  R('dias_ticket', 1, 365, MSG365),
  R('voucher_bienvenida_pct', 0, 100, MSG100),
  R('dias_voucher_bienvenida', 1, 365, MSG365)
];
/** Campos de campañas: solo existen si ya se ejecutó 06_mis_datos.sql. */
export const CAMPOS_CAMPANAS = [
  R('puntos_perfil', 0, 100000, MSGPTS),
  R('meses_aceite', 1, 36, MSG36),
  R('voucher_cumple_pct', 0, 100, MSG100),
  R('dias_voucher_cumple', 1, 365, MSG365),
  R('voucher_aceite_pct', 0, 100, MSG100),
  R('dias_voucher_aceite', 1, 365, MSG365)
];
/** ¿La base ya tiene las columnas de campañas? ("!= null" descarta null y undefined) */
export const tieneCampanas = cfg => cfg?.voucher_cumple_pct != null;
/** Valores iniciales del formulario general (como texto, para los <input>). */
export function valoresReglas(cfg) {
  const v = {};
  for (const [n] of CAMPOS_GENERALES)
    v[n] = String(
      n === 'voucher_bienvenida_pct'
        ? (cfg[n] ?? 20)
        : n === 'dias_voucher_bienvenida'
          ? (cfg[n] ?? 30)
          : cfg[n]
    );
  if (tieneCampanas(cfg)) for (const [n] of CAMPOS_CAMPANAS) v[n] = String(cfg[n]);
  return v;
}
/** Campos que se muestran y se validan en "Reglas", según lo que tenga la base. */
export const camposReglas = cfg =>
  tieneCampanas(cfg) ? [...CAMPOS_GENERALES, ...CAMPOS_CAMPANAS] : CAMPOS_GENERALES;
/** Reglas de validación para useFormulario.validar. */
export const reglasGenerales = (v, cfg) =>
  camposReglas(cfg).map(([n, min, max, msg]) => [n, entero(v[n], min, max), msg]);
/** Objeto a guardar en club_config. */
export const datosReglas = (v, cfg, ahora = new Date()) => ({
  ...Object.fromEntries(camposReglas(cfg).map(([n]) => [n, Number(v[n])])),
  updated_at: ahora.toISOString()
});

/** Fila de producto o de canje editable: devuelve { datos } o { error, campo }. campos: [nombre, 'int'|'txt'|'bool', min, max]. */
export function validarFila(campos, v) {
  const datos = {};
  for (const [k, tipo, min, max] of campos) {
    if (tipo === 'bool') {
      datos[k] = !!v[k];
      continue;
    }
    if (tipo === 'int') {
      if (!entero(v[k], min, max))
        return { campo: k, error: `Revisa el valor (entre ${min} y ${max}).` };
      datos[k] = Number(v[k]);
    } else {
      const t = String(v[k] ?? '').trim();
      if (t.length < min) return { campo: k, error: 'Completa el texto (mínimo 2 caracteres).' };
      datos[k] = t;
    }
  }
  return { datos };
}
/** Columnas editables de cada tabla: [nombre, tipo, mínimo, máximo]. Las usa validarFila. */
export const CAMPOS_PRODUCTO = [
  ['nombre', 'txt', 2],
  ['puntos_por_mil', 'int', 0, 100],
  ['activo', 'bool']
];
export const CAMPOS_CANJE = [
  ['nombre', 'txt', 2],
  ['puntos', 'int', 1, 1000000],
  ['porcentaje', 'int', 1, 100],
  ['condicion', 'txt', 2],
  ['activo', 'bool']
];

/** Validación del alta de un producto del club: devuelve { error } o { datos }. */
export function validarProductoNuevo({ nombre, seccion, puntos_por_mil }, cantidad) {
  const n = String(nombre).trim();
  const codigo = slugCodigo(n);
  if (n.length < 2 || codigo.length < 2) return { error: 'Escribe el nombre del producto.' };
  if (!entero(puntos_por_mil, 0, 100))
    return { error: 'Los puntos deben ser un número entre 0 y 100.' };
  return {
    datos: {
      codigo,
      nombre: n,
      seccion,
      puntos_por_mil: Number(puntos_por_mil),
      orden: cantidad + 1
    }
  };
}
/** Validación del alta de una opción de canje: devuelve { error } o { datos }. */
export function validarCanjeNuevo({ nombre, puntos, porcentaje }, cantidad) {
  const n = String(nombre).trim();
  if (n.length < 2) return { error: 'Escribe el nombre del canje.' };
  if (!entero(puntos, 1, 1000000) || !entero(porcentaje, 1, 100))
    return { error: 'Revisa los puntos y el porcentaje.' };
  return {
    datos: {
      nombre: n,
      puntos: Number(puntos),
      porcentaje: Number(porcentaje),
      orden: cantidad + 1
    }
  };
}

/** ¿Falta ejecutar 04_club.sql? / 07_vendedor.sql (control por persona)? */
export const faltaClub = e => /club_|does not exist|schema cache/i.test(e?.message || '');
/** ¿Falta ejecutar 07_vendedor.sql (control por persona)? */
export const faltaControl = e => /control_|schema cache|does not exist/i.test(e?.message || '');
