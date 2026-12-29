// Lógica pura de La Cecilia Club (fechas, saldo, vencimientos, historial). Los puntos SIEMPRE los calcula
// la base de datos: aquí solo se muestran y se ordenan. Sin dependencias del navegador para poder probarla.

/** Zona horaria de la estación: las fechas se muestran siempre en hora argentina. */
export const TZ_AR = 'America/Argentina/Buenos_Aires';
/** Cuántos renglones se ven antes de tocar "Ver todos". */
export const CLUB_ULTIMOS = 10;

/** Vouchers de regalo (no salen de un canje de puntos) y cómo se los nombra. */
export const TIPO_VOUCHER = {
  bienvenida: 'Regalo de bienvenida',
  cumpleanos: 'Regalo de cumpleaños',
  aceite: 'Oferta de cambio de aceite'
};
/** Cómo se muestra cada estado de un consumo. */
export const ESTADO_CONSUMO = {
  acreditado: 'Acreditado',
  pendiente: 'En revisión',
  rechazado: 'Rechazado',
  anulado: 'Anulado'
};

/** AAAA-MM-DD del día argentino de un instante (el servidor guarda UTC). */
export const diaAR = ts => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ_AR });
/** Fecha de hoy en Argentina (AAAA-MM-DD). */
export const hoyAR = () => diaAR(Date.now());
/** AAAA-MM-DD → DD/MM/AAAA */
export const verDia = d => {
  const [a, m, x] = String(d).slice(0, 10).split('-');
  return `${x}/${m}/${a}`;
};
/**
 * Suma (o resta) días a una fecha. Se usa el mediodía UTC para no caer en otro día por la zona
 * horaria.
 */
export const sumarDias = (d, n) => {
  const f = new Date(d + 'T12:00:00Z');
  f.setUTCDate(f.getUTCDate() + n);
  return f.toISOString().slice(0, 10);
};

/** Un lote de puntos o un voucher sigue vigente si todavía no llegó su vencimiento. */
export const vigente = (x, ahora = Date.now()) => new Date(x.vence_at) > new Date(ahora);
/**
 * Puntos disponibles: lo que queda de cada lote que todavía no venció. Un "lote" es un grupo de
 * puntos ganados juntos y con el mismo vencimiento.
 */
export const saldoClub = (lotes, ahora = Date.now()) =>
  lotes.filter(l => vigente(l, ahora)).reduce((a, l) => a + l.restantes, 0);

/** Puntos que vencen en los próximos 30 días (para el aviso "⏳ … puntos vencen el …"). */
export function porVencer(lotes, ahora = Date.now()) {
  const limite = sumarDias(diaAR(ahora), 30);
  const lista = lotes.filter(
    l => vigente(l, ahora) && l.restantes > 0 && diaAR(l.vence_at) <= limite
  );
  return { lista, puntos: lista.reduce((a, l) => a + l.restantes, 0) };
}

/** Estado visible de un voucher: [clase, texto]. */
export function estadoVoucher(v, ahora = Date.now()) {
  if (v.estado === 'usado') return ['usado', `Usado el ${verDia(diaAR(v.usado_at))}`];
  if (v.estado === 'anulado') return ['anulado', 'Anulado'];
  if (!vigente(v, ahora))
    return ['vencido', `Venció el ${verDia(diaAR(new Date(v.vence_at) - 1))}`];
  return ['vigente', `Válido hasta el ${verDia(diaAR(new Date(v.vence_at) - 1))}`];
}

/** ¿El día cae dentro del rango? Si "desde" es posterior a "hasta" no se filtra (se avisa en pantalla). */
export function enRango(dia, F) {
  if (rangoInvertido(F)) return true;
  return (!F.desde || dia >= F.desde) && (!F.hasta || dia <= F.hasta);
}
/** ¿La fecha "Desde" quedó después de "Hasta"? */
export const rangoInvertido = F => !!(F.desde && F.hasta && F.desde > F.hasta);

/** Id del último lote de puntos (0 si no tiene): sirve para saber si hay puntos nuevos. */
export const ultimoLote = lotes => Math.max(0, ...lotes.map(l => Number(l.id)));

/**
 * Puntos que el cliente todavía no vio, con todo lo necesario para que los pueda comprobar.
 * "desde" es el último lote que ya se le mostró. Devuelve null si no hay nada para festejar.
 *   puntos: cuántos ganó · antes / saldo: cuántos tenía y cuántos tiene ahora
 *   detalle: de dónde salió cada uno [{ id, texto, dia, monto, pts }]
 *   motivo: 'bienvenida' | 'perfil' | 'consumo'
 *   objetivos: canjes que alcanzó con estos puntos · proximo: { canje, falta } o null
 */
export function puntosNuevos({ lotes, consumos, productos, canjes }, desde, ahora = Date.now()) {
  // Las devoluciones ("ajuste") y lo que ya se anuló no son puntos ganados.
  const nuevos = lotes
    .filter(l => l.id > desde && l.origen !== 'ajuste' && !l.anulados && vigente(l, ahora))
    .sort((a, b) => b.id - a.id);
  if (!nuevos.length) return null;
  const detalle = nuevos.map(l => {
    const c = l.consumo_id && consumos.find(x => x.id === l.consumo_id);
    return {
      id: l.id,
      texto: c ? textoConsumo(c, productos) : l.detalle || 'Puntos del club',
      dia: c ? c.fecha : diaAR(l.created_at),
      monto: c ? Number(c.monto) : null,
      pts: l.puntos
    };
  });
  const saldo = saldoClub(lotes, ahora);
  const antes = saldo - nuevos.reduce((a, l) => a + l.restantes, 0);
  const porPuntos = [...canjes].sort((a, b) => a.puntos - b.puntos);
  const siguiente = porPuntos.find(k => k.puntos > saldo);
  return {
    desde,
    puntos: nuevos.reduce((a, l) => a + l.puntos, 0),
    antes,
    saldo,
    detalle,
    motivo: ['bienvenida', 'perfil'].find(m => nuevos.every(l => l.origen === m)) || 'consumo',
    objetivos: porPuntos.filter(k => k.puntos > antes && k.puntos <= saldo),
    proximo: siguiente ? { canje: siguiente, falta: siguiente.puntos - saldo } : null
  };
}

/** Texto de un consumo: «Nafta Súper · ticket 0001» o, si fue una compra en la web, «Compra en la web · pedido N° 12». */
export function textoConsumo(c, productos) {
  if (c.origen === 'web' || /^WEB-\d+$/.test(c.ticket || ''))
    return `Compra en la web · pedido N° ${c.pedido_id ?? String(c.ticket).slice(4)}`;
  return `${productos.find(p => p.codigo === c.producto)?.nombre || c.producto} · ticket ${c.ticket}`;
}

/** Todos los movimientos de puntos del socio, del más nuevo al más viejo. */
export function movimientos({ lotes, consumos, vouchers, productos }, ahora = Date.now()) {
  // Nombre de un producto a partir de su código.
  const nombre = c => productos.find(p => p.codigo === c)?.nombre || c;
  const porId = Object.fromEntries(consumos.map(c => [c.id, c]));
  const movs = [];
  // Cada lote genera un movimiento de suma y, si corresponde, otro de vencimiento o de
  // anulación.
  for (const l of lotes) {
    const c = l.consumo_id ? porId[l.consumo_id] : null;
    const texto =
      l.origen === 'bienvenida'
        ? 'Puntos de bienvenida al club'
        : l.origen === 'consumo'
          ? c
            ? textoConsumo(c, productos)
            : 'Consumo'
          : l.detalle || 'Ajuste de puntos';
    movs.push({
      dia: c ? c.fecha : diaAR(l.created_at),
      orden: l.created_at,
      tipo: 'suma',
      texto,
      pts: l.puntos,
      lote: l.id
    });
    if (!vigente(l, ahora) && l.restantes > 0) {
      movs.push({
        dia: diaAR(l.vence_at),
        orden: l.vence_at,
        tipo: 'vence',
        texto: 'Vencimiento de puntos',
        pts: -l.restantes
      });
    }
    if (l.anulados > 0) {
      movs.push({
        dia: diaAR(c?.revisado_at || l.created_at),
        orden: c?.revisado_at || l.created_at,
        tipo: 'anula',
        texto: `Consumo anulado${c ? ` · ticket ${c.ticket}` : ''}${c?.nota ? ` (${c.nota})` : ''}`,
        pts: -l.anulados
      });
    }
  }
  // Los regalos no restan puntos; los canjes sí. Los vouchers de carga se compran con dinero:
  // no son movimientos de puntos.
  for (const v of vouchers) {
    if (v.tipo === 'carga') continue;
    if (TIPO_VOUCHER[v.tipo]) {
      movs.push({
        dia: diaAR(v.created_at),
        orden: v.created_at,
        tipo: 'regalo',
        texto: `${TIPO_VOUCHER[v.tipo]}: ${v.nombre} (${v.codigo})`,
        pts: 0
      });
    } else {
      movs.push({
        dia: diaAR(v.created_at),
        orden: v.created_at,
        tipo: 'canje',
        texto: `Canje: ${v.nombre} (${v.codigo})`,
        pts: -v.puntos
      });
    }
  }
  return movs.sort((a, b) => (b.dia + b.orden).localeCompare(a.dia + a.orden));
}

/**
 * Para la pestaña "Objetivos": los combustibles se agrupan por puntos (el grupo que suma menos y el que suma más,
 * ej.: "Nafta Súper o Gasoil 500" y "Nafta Premium o Euro Diesel") y se calcula cuánto habría que cargar.
 */
export function gruposCombustible(productos) {
  const ppm = productos.filter(p => p.puntos_por_mil > 0 && p.seccion === 'playa');
  // Junta los combustibles que dan la misma cantidad de puntos.
  const grupo = pts => {
    const nombres = ppm
      .filter(p => p.puntos_por_mil === pts)
      .map(p => p.nombre)
      .sort((x, y) => /nafta/i.test(y) - /nafta/i.test(x)); // las naftas primero
    return nombres.length ? { puntos_por_mil: pts, nombre: nombres.join(' o ') } : null;
  };
  const tasas = ppm.map(p => p.puntos_por_mil);
  return {
    base: tasas.length ? grupo(Math.min(...tasas)) : null,
    mejor: tasas.length ? grupo(Math.max(...tasas)) : null
  };
}
/** Pesos que habría que gastar (redondeado a miles) para juntar "falta" puntos a esa tasa. */
export const pesosParaPuntos = (falta, grupo) => Math.ceil(falta / grupo.puntos_por_mil) * 1000;

/** Puntos que sumaría un ticket (por cada $1.000 completos). */
export const puntosDeTicket = (monto, producto) =>
  producto && monto > 0 ? Math.floor(monto / 1000) * producto.puntos_por_mil : 0;
