/*
 * LÓGICA PURA DE LAS COMPRAS DEL CLIENTE (sin React ni Supabase): cómo se llama cada estado del
 * pedido, qué avisos mostrar cuando algo cambió y cómo se escribe el valor de un voucher.
 * La usan "Mis pedidos", la pantalla de agradecimiento y los avisos de contextos/Compras.jsx.
 */
import { money, nf } from './utils.js';

/** Estado del pedido → [texto para el cliente, clase de color (las mismas que los comprobantes)]. */
export const ESTADO_PEDIDO = {
  pendiente: ['Esperando tu pago', 'pendiente'],
  pagado: ['Pago confirmado · listo para retirar', 'aprobado'],
  entregado: ['Entregado', 'aprobado'],
  cancelado: ['Cancelado', 'rechazado']
};

/** ¿Este renglón del pedido es un voucher de carga? (el pedido guarda el valor al comprarlo) */
export const esVoucherDeCarga = item => Number(item?.voucher_monto) > 0;

/** Cuántos vouchers de carga trae un pedido. */
export const vouchersDelPedido = items =>
  (items || []).filter(esVoucherDeCarga).reduce((a, i) => a + Number(i.cantidad || 0), 0);

/** Lo que se ve en el recuadro del voucher: "20%" o, si es de carga, "$20.000". */
export const valorVoucher = v => (v?.tipo === 'carga' ? money(v.monto) : `${v?.porcentaje ?? 0}%`);

/** ¿Están cargados los datos para transferir? (alias o CBU) */
export const hayDatosDePago = cfg => !!(cfg && (cfg.alias || cfg.cbu));

/** Mensaje de WhatsApp para pedir los datos de pago o consultar por un pedido. */
export const mensajePago = (id, total) =>
  `Hola, hice el pedido N° ${id} por ${money(total)} en la web y quiero pagarlo por transferencia. ¿Me pasan los datos?`;

/**
 * Foto de lo que el cliente ya vio: { pedidos: {id: estado}, comprobantes: {id: estado}, vouchers: [códigos] }.
 * Se guarda en el navegador para no repetir avisos al recargar la página.
 */
export const fotoEstado = ({ pedidos = [], comprobantes = [], vouchers = [] }) => ({
  pedidos: Object.fromEntries(pedidos.map(p => [p.id, p.estado])),
  comprobantes: Object.fromEntries(comprobantes.map(c => [c.id, c.estado])),
  vouchers: vouchers.map(v => v.codigo)
});

/**
 * Qué cambió desde la última vez → lista de avisos { clave, tipo, titulo, texto, accion }.
 * "antes" es una fotoEstado(); si es null (primera vez en este navegador) no se avisa nada viejo.
 * accion: 'pedidos' (abrir Mis pedidos) | 'vouchers' (abrir Mis vouchers) | null.
 */
export function novedadesCompras(antes, ahora) {
  if (!antes) return [];
  const avisos = [];
  for (const p of ahora.pedidos || []) {
    const previo = antes.pedidos[p.id];
    if (previo === undefined || previo === p.estado) continue;
    if (p.estado === 'pagado' && previo === 'pendiente')
      avisos.push({
        clave: `p${p.id}pagado`,
        tipo: 'ok',
        titulo: '¡Recibimos tu pago!',
        texto: `Tu pedido N° ${p.id} ya está pago y listo para retirar.`,
        accion: 'pedidos'
      });
    else if (p.estado === 'entregado')
      avisos.push({
        clave: `p${p.id}entregado`,
        tipo: 'ok',
        titulo: '¡Gracias por elegirnos!',
        texto: `Tu pedido N° ${p.id} figura como entregado.`,
        accion: 'pedidos'
      });
    else if (p.estado === 'cancelado')
      avisos.push({
        clave: `p${p.id}cancelado`,
        tipo: 'error',
        titulo: 'Pedido cancelado',
        texto: `Tu pedido N° ${p.id} se canceló. Si tienes dudas, escríbenos por WhatsApp.`,
        accion: 'pedidos'
      });
  }
  for (const c of ahora.comprobantes || []) {
    const previo = antes.comprobantes[c.id];
    if (previo !== 'pendiente' || c.estado === previo) continue;
    avisos.push(
      c.estado === 'aprobado'
        ? {
            clave: `c${c.id}`,
            tipo: 'ok',
            titulo: '¡Comprobante aprobado!',
            texto: `Confirmamos tu pago de ${money(c.monto)}${c.pedido_id ? ` (pedido N° ${c.pedido_id})` : ''}.`,
            accion: 'pedidos'
          }
        : {
            clave: `c${c.id}`,
            tipo: 'error',
            titulo: 'Revisamos tu comprobante',
            texto: `No pudimos aprobar el pago de ${money(c.monto)}.${c.nota ? ` Motivo: ${c.nota}` : ' Escríbenos y lo vemos juntos.'}`,
            accion: 'pedidos'
          }
    );
  }
  const vistos = new Set(antes.vouchers);
  const nuevos = (ahora.vouchers || []).filter(
    v => !vistos.has(v.codigo) && v.estado === 'vigente'
  );
  if (nuevos.length) {
    const carga = nuevos.filter(v => v.tipo === 'carga');
    avisos.push({
      clave: `v${nuevos.map(v => v.codigo).join(',')}`,
      tipo: 'ok',
      titulo:
        nuevos.length === 1
          ? '¡Tienes un voucher nuevo!'
          : `¡Tienes ${nf(nuevos.length)} vouchers nuevos!`,
      texto: carga.length
        ? `${carga.length === 1 ? 'Tu voucher de carga ya está listo' : 'Tus vouchers de carga ya están listos'}: muestra el código en la caja al cargar.`
        : 'Ya lo puedes usar: muestra el código en la caja.',
      accion: 'vouchers'
    });
  }
  return avisos;
}
