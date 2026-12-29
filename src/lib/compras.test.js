import { describe, expect, it } from 'vitest';
import {
  fotoEstado,
  hayDatosDePago,
  novedadesCompras,
  valorVoucher,
  vouchersDelPedido
} from './compras.js';

const foto = (pedidos, comprobantes = [], vouchers = []) =>
  fotoEstado({ pedidos, comprobantes, vouchers });

describe('compras del cliente', () => {
  it('el voucher de carga muestra pesos; los demás, porcentaje', () => {
    expect(valorVoucher({ tipo: 'carga', monto: 20000 })).toMatch(/20\.000/);
    expect(valorVoucher({ tipo: 'canje', porcentaje: 10 })).toBe('10%');
  });
  it('cuenta los vouchers de carga de un pedido', () => {
    const items = [
      { nombre: 'Agua', cantidad: 3, voucher_monto: null },
      { nombre: 'Voucher', cantidad: 2, voucher_monto: 20000 }
    ];
    expect(vouchersDelPedido(items)).toBe(2);
    expect(vouchersDelPedido(undefined)).toBe(0);
  });
  it('datos de pago: alcanza con alias o CBU', () => {
    expect(hayDatosDePago({ alias: '', cbu: '' })).toBe(false);
    expect(hayDatosDePago({ alias: 'la.cecilia', cbu: '' })).toBe(true);
    expect(hayDatosDePago(null)).toBe(false);
  });
  it('la primera vez en un navegador no avisa cosas viejas', () => {
    expect(novedadesCompras(null, { pedidos: [{ id: 1, estado: 'pagado' }] })).toEqual([]);
  });
  it('avisa pago confirmado, entrega y cancelación (una vez cada uno)', () => {
    const antes = foto([
      { id: 1, estado: 'pendiente' },
      { id: 2, estado: 'pagado' },
      { id: 3, estado: 'pendiente' },
      { id: 4, estado: 'pendiente' }
    ]);
    const ahora = {
      pedidos: [
        { id: 1, estado: 'pagado' },
        { id: 2, estado: 'entregado' },
        { id: 3, estado: 'cancelado' },
        { id: 4, estado: 'pendiente' },
        { id: 5, estado: 'pendiente' } // pedido nuevo: no es una novedad del local
      ]
    };
    const n = novedadesCompras(antes, ahora);
    expect(n.map(a => a.titulo)).toEqual([
      '¡Recibimos tu pago!',
      '¡Gracias por elegirnos!',
      'Pedido cancelado'
    ]);
    expect(novedadesCompras(fotoEstado(ahora), ahora)).toEqual([]);
  });
  it('comprobante aprobado o rechazado (con el motivo)', () => {
    const antes = foto(
      [],
      [
        { id: 7, estado: 'pendiente' },
        { id: 8, estado: 'pendiente' }
      ]
    );
    const n = novedadesCompras(antes, {
      comprobantes: [
        { id: 7, estado: 'aprobado', monto: 5000, pedido_id: 12 },
        { id: 8, estado: 'rechazado', monto: 900, nota: 'El monto no coincide' }
      ]
    });
    expect(n[0].titulo).toBe('¡Comprobante aprobado!');
    expect(n[0].texto).toMatch(/pedido N° 12/);
    expect(n[1].texto).toMatch(/El monto no coincide/);
  });
  it('vouchers nuevos: un solo aviso, con el texto de carga si corresponde', () => {
    const antes = foto([], [], [{ codigo: 'A' }]);
    const n = novedadesCompras(antes, {
      vouchers: [
        { codigo: 'A', estado: 'vigente' },
        { codigo: 'B', estado: 'vigente', tipo: 'carga' },
        { codigo: 'C', estado: 'vigente', tipo: 'carga' },
        { codigo: 'D', estado: 'anulado', tipo: 'carga' }
      ]
    });
    expect(n).toHaveLength(1);
    expect(n[0].titulo).toBe('¡Tienes 2 vouchers nuevos!');
    expect(n[0].texto).toMatch(/vouchers de carga/);
    expect(n[0].accion).toBe('vouchers');
  });
});
