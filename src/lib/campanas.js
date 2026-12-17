// Lógica pura de "Campañas" del panel: quién es contactable, textos de los mensajes, enlaces y filas de CSV.
// Solo se contacta a quien lo aceptó en "Mis datos" (Ley 25.326). Sin React ni Supabase.
import { diaAR, verDia } from './club.js';
import { COMBUSTIBLES, MESES, PARENTESCOS, TIPOS_VEH } from './perfil.js';

/** Pestañas de la sección: [id, texto]. */
export const SUBS_CAMP = [
  ['resumen', 'Resumen'],
  ['cumple', 'Cumpleaños'],
  ['familia', 'Cumpleaños familiares'],
  ['aceite', 'Cambio de aceite']
];
/** Opciones de "Cumplen en los próximos… días". */
export const DIAS_FAMILIA = [7, 15, 30, 60, 90];
/** Aviso legal que cierra todos los mensajes (cómo dejar de recibirlos). */
export const BAJA =
  'Si no quieres recibir más mensajes, desactívalo en «Mis datos» en nuestra web.';
/** Cómo se muestra cada estado de un voucher. */
export const ESTADO_VOUCHER = {
  vigente: 'Vigente',
  usado: 'Usado',
  vencido: 'Vencido',
  anulado: 'Anulado'
};
export const CLASE_VOUCHER = { vigente: 'aprobado', usado: 'pendiente' }; // el resto se ve como "rechazado"

/** Primer nombre, para saludar: "Ana María Paz" → "Ana". */
export const nombreCorto = n =>
  String(n || '')
    .trim()
    .split(/\s+/)[0] || '';
/** "2026-03-07" → "7 de marzo". */
export const fechaCorta = d => {
  const [, m, x] = d.split('-');
  return `${Number(x)} de ${MESES[Number(m) - 1]}`;
};
/** Textos para mostrar a partir de los valores guardados en la base. */
export const nombreTipo = t => (TIPOS_VEH[t] ? TIPOS_VEH[t][1] : t);
export const tipoConEmoji = t => (TIPOS_VEH[t] ? `${TIPOS_VEH[t][0]} ${TIPOS_VEH[t][1]}` : t);
export const nombreComb = c => COMBUSTIBLES[c] || c;
export const nombreParentesco = p => PARENTESCOS[p]?.[1] || p;
/** Nombre y apellido juntos. */
export const nombreCompleto = f => [f.nombre, f.apellido].filter(Boolean).join(' ');
/** Primera letra en mayúscula. */
export const mayus1 = s => s[0].toUpperCase() + s.slice(1);

/** ¿Se le puede escribir por WhatsApp? Hace falta que lo haya aceptado y que tenga celular. */
export const puedeWA = f => !!(f.acepta_whatsapp && f.telefono);
/** ¿Se le puede escribir por correo? Hace falta que lo haya aceptado y que tenga correo. */
export const puedeMail = f => !!(f.acepta_email && f.email);
export const contactable = f => puedeWA(f) || !!f.acepta_email; // criterio de las listas y del CSV
/** Solo las personas a las que se les puede escribir. */
export const contactables = filas => filas.filter(contactable);
// Celular con el código de Argentina (54) y el 9 de los celulares.
const tel = f => (f.telefono ? '+549' + f.telefono : '');
// Sí / No para las columnas del CSV.
const sn = v => (v ? 'Sí' : 'No');

/** Último día de validez de un voucher (vence_at es el instante en que deja de valer). */
export const hastaVoucher = v => verDia(diaAR(new Date(v.vence_at) - 1));

/**
 * Enlace que abre WhatsApp con el mensaje ya escrito. encodeURIComponent convierte espacios,
 * tildes y emojis para que puedan viajar en una dirección web.
 */
export const urlWhatsApp = (telefono, texto) =>
  `https://wa.me/549${telefono}?text=${encodeURIComponent(texto)}`;
/** Enlace que abre el programa de correo con el asunto y el texto ya escritos. */
export const urlMailto = (email, asunto, texto) =>
  `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;

/** Porcentaje de n sobre el total de clientes con perfil. */
export const porcentaje = (n, total) => (total ? Math.round((n / total) * 100) : 0);
/** Datos para las barras del resumen: ordenados de mayor a menor, con su ancho en %. */
export function barras(obj, nombres = {}) {
  const tot = Object.values(obj || {}).reduce((a, n) => a + n, 0);
  if (!tot) return [];
  return Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => ({ k, nombre: nombres[k] || k, n, ancho: Math.round((n / tot) * 100) }));
}

/* ---------- Cumpleaños ---------- */
/** Estado de la columna "Regalo": { tipo: 'no_socio' | 'voucher' | 'reciente' | 'pendiente' } */
export function regaloCumple(f, esteMes) {
  if (!f.numero) return { tipo: 'no_socio' };
  if (f.voucher_codigo)
    return { tipo: 'voucher', estado: f.voucher_estado, codigo: f.voucher_codigo };
  if (!f.apto_regalo) return { tipo: 'reciente' };
  return {
    tipo: 'pendiente',
    texto: esteMes ? 'Se genera al enviar el saludo' : 'Se genera en su mes'
  };
}
/** ¿Este saludo lleva voucher de regalo? Solo socios con la fecha cargada hace más de 30 días. */
export const llevaRegalo = f => !!(f.numero && f.apto_regalo);

/**
 * Mensaje de cumpleaños. Con voucher incluye el código de descuento; sin voucher es solo un
 * saludo (y una invitación al club si no es socio).
 */
export function mensajeCumple(f, voucher) {
  const nom = nombreCorto(f.nombre);
  if (!voucher)
    return {
      asunto: '¡Feliz cumpleaños de parte de La Cecilia!',
      texto:
        `¡Feliz cumpleaños${nom ? ', ' + nom : ''}! 🎉 Te saludamos con mucho cariño desde La Cecilia Combustibles.` +
        (f.numero
          ? ''
          : ' Súmate gratis a La Cecilia Club desde nuestra web y empieza a ganar puntos y regalos en cada carga.') +
        `\n\n${BAJA}`
    };
  return {
    asunto: `¡Feliz cumpleaños! Te regalamos un ${voucher.porcentaje}%`,
    texto:
      `¡Feliz cumpleaños${nom ? ', ' + nom : ''}! 🎉 En La Cecilia Combustibles queremos festejarte: tienes un ${voucher.porcentaje}% de descuento de regalo.` +
      `\n\nMuestra este código al pagar: ${voucher.codigo}\nVálido hasta el ${hastaVoucher(voucher)}, en una compra.` +
      `\n\nTambién lo encuentras en «Mis vouchers» en nuestra web. ¡Te esperamos!\n\n${BAJA}`
  };
}

/** Filas del CSV de cumpleaños (en el mismo orden que ENCABEZADOS_CUMPLE). */
export const filasCSVCumple = filas =>
  contactables(filas).map(f => [
    f.dia,
    f.nombre,
    f.numero || '',
    f.cumple,
    tel(f),
    sn(f.acepta_whatsapp),
    f.email,
    sn(f.acepta_email),
    f.voucher_codigo || '',
    f.voucher_estado || ''
  ]);
export const ENCABEZADOS_CUMPLE = [
  'Día',
  'Nombre',
  'N° de socio',
  'Cumple',
  'Celular',
  'Acepta WhatsApp',
  'Correo',
  'Acepta correo',
  'Voucher',
  'Estado del voucher'
];

/* ---------- Cumpleaños familiares ---------- */
export const cuandoFamilia = faltan => (faltan === 0 ? 'hoy' : faltan === 1 ? 'mañana' : null);

/** Mensaje para el cliente titular por el cumpleaños de un familiar. */
export function mensajeFamilia(f, oferta = '') {
  const nom = nombreCorto(f.nombre);
  const dia = f.faltan === 0 ? 'hoy' : f.faltan === 1 ? 'mañana' : `el ${fechaCorta(f.proximo)}`;
  return {
    asunto: `¡Se viene el cumpleaños de ${f.familiar}! 🎂`,
    texto:
      `¡Hola${nom ? ' ' + nom : ''}! 🎂 ${f.faltan === 0 ? 'Hoy' : 'Se acerca'} el cumpleaños de ${f.familiar}` +
      `${f.cumple != null ? ` (¡${f.cumple} años!)` : ''}${f.faltan === 0 ? '' : `: ${dia}`}. Desde La Cecilia Combustibles le mandamos un saludo.` +
      `\n\nPara el festejo tenemos hielo, bebidas, golosinas y más en nuestro Mini-Mercado.` +
      (oferta ? `\n\n🎁 ${oferta}` : '') +
      `\n\n¡Te esperamos!\n\n${BAJA}`
  };
}
/** Clave con la que este navegador recuerda que el mensaje ya se envió este año. */
export const claveEnviadoFamilia = (f, anio) => `lc_fam_env_${f.familiar_id}_${anio}`;
/** Clave con la que este navegador recuerda la última oferta escrita. */
export const CLAVE_OFERTA_FAMILIA = 'lc_oferta_familia';

/** Filas del CSV de cumpleaños familiares (en el mismo orden que ENCABEZADOS_FAMILIA). */
export const filasCSVFamilia = filas =>
  contactables(filas).map(f => [
    fechaCorta(f.proximo),
    f.faltan,
    f.familiar,
    nombreParentesco(f.parentesco),
    f.cumple ?? '',
    nombreCompleto(f),
    f.numero || '',
    tel(f),
    sn(f.acepta_whatsapp),
    f.email,
    sn(f.acepta_email)
  ]);
export const ENCABEZADOS_FAMILIA = [
  'Fecha',
  'Faltan (días)',
  'Familiar',
  'Parentesco',
  'Cumple',
  'Cliente',
  'N° de socio',
  'Celular',
  'Acepta WhatsApp',
  'Correo',
  'Acepta correo'
];

/* ---------- Cambio de aceite ---------- */
export const ESTADOS_ACEITE = [
  ['toca', 'Les toca el cambio (o sin dato)'],
  ['pronto', 'Les toca el próximo mes'],
  ['todos', 'Todos los vehículos']
];
/** Vehículo en una línea: "Toyota Corolla 2018". */
export const vehiculoTxt = f => [f.marca, f.modelo, f.anio].filter(Boolean).join(' ');
/** ¿La última oferta fue hace menos de 60 días? (cada cliente recibe como máximo una cada 60 días) */
export const ofertaReciente = (f, ahora = Date.now()) =>
  !!(f.ultima_oferta && new Date(f.ultima_oferta).getTime() > ahora - 60 * 864e5);

/**
 * Mensaje del cambio de aceite. Con voucher incluye el descuento; sin voucher invita a sumarse
 * al club.
 */
export function mensajeAceite(f, voucher) {
  const nom = nombreCorto(f.nombre);
  const veh = [f.marca, f.modelo].filter(Boolean).join(' ');
  const intro = f.ultimo_aceite
    ? `según nuestros registros, a tu ${veh} le toca el cambio de aceite`
    : `¿cuándo le hiciste el último cambio de aceite a tu ${veh}?`;
  if (!voucher)
    return {
      asunto: `¿Le toca el cambio de aceite a tu ${veh}?`,
      texto:
        `¡Hola${nom ? ' ' + nom : ''}! 👋 Desde La Cecilia Combustibles: ${intro}. Tenemos aceites y lubricantes para tu vehículo.` +
        ` Si te sumas gratis a La Cecilia Club desde nuestra web, recibes descuentos exclusivos. ¡Te esperamos!\n\n${BAJA}`
    };
  return {
    asunto: `${voucher.porcentaje}% de descuento en el cambio de aceite de tu ${veh}`,
    texto:
      `¡Hola${nom ? ' ' + nom : ''}! 👋 Desde La Cecilia Combustibles: ${intro}.` +
      ` Te guardamos un ${voucher.porcentaje}% de descuento en lubricantes y cambio de aceite.` +
      `\n\nMuestra este código al pagar: ${voucher.codigo}\nVálido hasta el ${hastaVoucher(voucher)}, por única vez.\n\n¡Te esperamos!\n\n${BAJA}`
  };
}

/** Filas del CSV de cambio de aceite (en el mismo orden que ENCABEZADOS_ACEITE). */
export const filasCSVAceite = filas =>
  contactables(filas).map(f => [
    f.nombre,
    f.numero || '',
    tel(f),
    sn(f.acepta_whatsapp),
    f.email,
    sn(f.acepta_email),
    nombreTipo(f.tipo),
    vehiculoTxt(f),
    nombreComb(f.combustible),
    f.km ?? '',
    f.ultimo_aceite?.slice(0, 7) || '',
    f.proximo?.slice(0, 7) || ''
  ]);
export const ENCABEZADOS_ACEITE = [
  'Nombre',
  'N° de socio',
  'Celular',
  'Acepta WhatsApp',
  'Correo',
  'Acepta correo',
  'Tipo',
  'Vehículo',
  'Combustible',
  'Km',
  'Último cambio',
  'Próximo'
];

/** Qué migración falta según el error: 'familia' (10), 'campanas' (06) o null si es otro problema. */
export function migracionFaltante(e, sub) {
  const m = e?.message || '';
  if (sub === 'familia' && /campana_cumple_familia|schema cache|does not exist/i.test(m))
    return 'familia';
  if (/campana_|schema cache|does not exist/i.test(m)) return 'campanas';
  return null;
}
