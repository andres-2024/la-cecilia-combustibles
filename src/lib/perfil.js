// Lógica pura de "Mis datos" (progreso del perfil, cambio de aceite, cumpleaños, validación de fechas).
// Las reglas definitivas (validaciones, premio, regalo de cumpleaños) las aplica la base (supabase/06_mis_datos.sql);
// aquí solo se ayuda al cliente a completar bien el formulario. Sin dependencias del navegador, para poder probarla.

export const TIPOS_VEH = {
  auto: ['🚗', 'Auto'], camioneta: ['🛻', 'Camioneta / SUV'], moto: ['🏍️', 'Moto'],
  utilitario: ['🚐', 'Utilitario'], camion: ['🚚', 'Camión']
};
export const COMBUSTIBLES = { nafta: 'Nafta', diesel: 'Diésel', gnc: 'GNC', hibrido: 'Híbrido', electrico: 'Eléctrico' };
export const PARENTESCOS = {
  hijo: ['🧒', 'Hijo/a'], pareja: ['💑', 'Pareja'], padre: ['🧓', 'Padre o madre'],
  hermano: ['🧑', 'Hermano/a'], nieto: ['👶', 'Nieto/a'], otro: ['🎈', 'Otro familiar']
};
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MARCAS = ['Audi', 'Bajaj', 'BMW', 'Chery', 'Chevrolet', 'Citroën', 'Corven', 'DS', 'Fiat', 'Ford', 'Gilera', 'Honda', 'Hyundai',
  'Iveco', 'Jeep', 'Kia', 'Mercedes-Benz', 'Mitsubishi', 'Motomel', 'Nissan', 'Peugeot', 'RAM', 'Renault', 'Scania', 'Suzuki',
  'Toyota', 'Volkswagen', 'Volvo', 'Yamaha', 'Zanella'];
export const MAX_VEHICULOS = 5;
export const MAX_FAMILIA = 10;

const anioDe = hoy => Number(hoy.slice(0, 4));
const mesDe = hoy => Number(hoy.slice(5, 7));
const dos = n => String(n).padStart(2, '0');
export const mayuscula = t => t[0].toUpperCase() + t.slice(1);

/** Une una lista con comas y "y": ['a','b','c'] → "a, b y c". */
export const conY = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`);

/** Primer nombre del cliente (para los saludos). */
export const primerNombre = perfil => (perfil?.nombre || '').trim().split(/\s+/)[0] || '';

/** Cuentas anteriores tienen nombre y apellido juntos en "nombre": se propone separarlos (el cliente lo confirma al guardar). */
export function sugerirNombre(perfil) {
  let nombre = perfil?.nombre || '', apellido = perfil?.apellido || '';
  if (!apellido && /\s/.test(nombre.trim())) { const p = nombre.trim().split(/\s+/); nombre = p.shift(); apellido = p.join(' '); }
  return { nombre, apellido, separado: !perfil?.apellido && !!apellido };
}

/** Próximo cambio de aceite recomendado (mes) y si ya toca. null si el vehículo es eléctrico. */
export function estadoAceite(v, hoy, mesesAceite = 6) {
  if (v.combustible === 'electrico') return null;
  if (!v.ultimo_aceite) return { cls: 'sin', txt: '¿Cuándo fue tu último cambio de aceite? Cárgalo y te avisamos.' };
  const [a, m] = v.ultimo_aceite.split('-').map(Number);
  const total = a * 12 + (m - 1) + mesesAceite;
  const pa = Math.floor(total / 12), pm = total % 12 + 1;
  const toca = pa * 12 + pm <= anioDe(hoy) * 12 + mesDe(hoy);
  return toca
    ? { cls: 'toca', txt: '🛢️ ¡Te toca el cambio de aceite!' }
    : { cls: 'ok', txt: `Próximo cambio de aceite: ${MESES[pm - 1]} de ${pa}` };
}

/**
 * Pasos para completar el perfil: [clave, etiqueta, completo, cómo se nombra en un aviso].
 * "Mi familia" se completa cargando un familiar o marcando "No tengo familiares" (con 13_celular_familia.sql).
 */
export function pasosPerfil({ perfil, datos, vehiculos, familia, sinFamilia }) {
  const d = datos || {};
  const pasos = [];
  if (perfil && 'apellido' in perfil) pasos.push(['apellido', 'Apellido', !!perfil.apellido, 'tu apellido']);
  pasos.push(
    ['tel', 'Celular', !!d.telefono, 'tu celular'],
    ['cumple', 'Cumpleaños', !!d.fecha_nacimiento, 'tu cumpleaños'],
    ['veh', 'Vehículo', vehiculos.length > 0, 'tu vehículo'],
    ['benef', 'Beneficios', !!(d.acepta_whatsapp || d.acepta_email), 'cómo quieres recibir tus beneficios']);
  if (familia && sinFamilia !== null && sinFamilia !== undefined)
    pasos.push(['familia', 'Familia', familia.length > 0 || sinFamilia, 'los cumpleaños de tu familia (o marcar que no tienes)']);
  return pasos;
}
export const pctPerfil = pasos => (pasos.length ? Math.round(pasos.filter(x => x[2]).length / pasos.length * 100) : 0);
export const faltantes = pasos => pasos.filter(x => !x[2]);

/** Puntos que todavía puede ganar al completar el perfil (solo socios y una sola vez). */
export const premioPendiente = ({ datos, esSocio, cfg }) => (!datos?.premio_at && esSocio ? cfg?.puntos_perfil || 0 : 0);

/** Días que faltan para el próximo cumpleaños (el 29/2 se festeja el 28/2 en años no bisiestos). */
export function proximoCumple(dia, mes, hoy) {
  const a = anioDe(hoy);
  for (const y of [a, a + 1]) {
    const bis = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const d = mes === 2 && dia === 29 && !bis ? 28 : dia;
    const f = `${y}-${dos(mes)}-${dos(d)}`;
    if (f >= hoy) return { fecha: f, faltan: Math.round((new Date(f + 'T12:00:00Z') - new Date(hoy + 'T12:00:00Z')) / 864e5), anio: y };
  }
}

/**
 * Fecha de nacimiento del cliente (día, mes, año como los escribió).
 *  → { vacio: true } si no cargó nada; { fecha: 'AAAA-MM-DD' } si está bien; { msg, foco } si hay que corregir.
 * Debe tener 16 años o más.
 */
export function validarNacimiento({ dia, mes, anio }, hoy) {
  const dd = String(dia || ''), mm = String(mes || ''), aa = String(anio || '').trim();
  if (!dd && !mm && !aa) return { vacio: true };
  const fecha = `${aa}-${dos(mm)}-${dos(dd)}`;
  const real = !!(dd && mm && /^\d{4}$/.test(aa) && new Date(fecha + 'T12:00:00Z').getUTCDate() === Number(dd));
  const foco = !dd ? 'dia' : !mm ? 'mes' : 'anio';
  if (!dd || !mm || !aa) return { msg: 'Completa día, mes y año.', foco };
  if (!real) return { msg: 'Esa fecha no existe. Revisa el día y el mes.', foco: 'dia' };
  if (Number(aa) < 1920 || fecha > `${anioDe(hoy) - 16}${hoy.slice(4)}`) return { msg: 'Revisa el año (debes tener 16 años o más).', foco };
  return { fecha };
}

/** Cumpleaños de un familiar: día y mes obligatorios, año opcional. → null si está bien, o { msg, foco }. */
export function validarCumpleFamiliar({ dia, mes, anio }, hoy) {
  const d = Number(dia), m = Number(mes), a = String(anio || '').trim();
  let msg = '';
  if (!d || !m) msg = 'Elige el día y el mes de su cumpleaños.';
  else if (new Date(Date.UTC(a ? Number(a) : 2000, m - 1, d)).getUTCDate() !== d) msg = 'Esa fecha no existe. Revisa el día y el mes.';
  else if (a && (!/^\d{4}$/.test(a) || `${a}-${dos(m)}-${dos(d)}` > hoy || Number(a) < anioDe(hoy) - 110)) msg = 'Revisa el año de nacimiento.';
  if (!msg) return null;
  return { msg, foco: !d ? 'dia' : !m ? 'mes' : msg.includes('año') ? 'anio' : 'dia' };
}

/** Último cambio de aceite (mes y año, o los dos vacíos). → { valor: 'AAAA-MM-01' | null } o { msg, foco }. */
export function validarUltimoAceite({ mes, anio }, hoy) {
  const um = String(mes || ''), ua = String(anio || '');
  if (!um && !ua) return { valor: null };
  if (!um || !ua) return { msg: 'Elige el mes y el año, o deja los dos vacíos.', foco: um ? 'uanio' : 'umes' };
  const valor = `${ua}-${dos(um)}-01`;
  if (valor.slice(0, 7) > hoy.slice(0, 7)) return { msg: 'Ese mes todavía no llegó.', foco: 'umes' };
  return { valor };
}

/** Kilómetros escritos con puntos de miles: "85000" → "85.000". */
export const formatoKm = txt => { const n = String(txt).replace(/\D/g, ''); return n ? Number(n).toLocaleString('es-AR') : ''; };
