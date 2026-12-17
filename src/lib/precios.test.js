import { describe, expect, it } from 'vitest';
import {
  accionesSolicitud,
  alertasPrecio,
  filtrarPrecios,
  mediana,
  motivoInicial,
  notaCambio,
  reglasSolicitud
} from './precios.js';

const P = (id, precio, extra = {}) => ({
  id,
  nombre: 'P' + id,
  categoria: 'Bebidas',
  seccion: 'mercado',
  precio,
  ...extra
});

describe('mediana', () => {
  it('impar, par y desordenada', () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(mediana([7])).toBe(7);
  });
});

describe('alertasPrecio', () => {
  it('detecta precio faltante (0, null o vacío)', () => {
    const a = alertasPrecio([P(1, 0), P(2, null), P(3, '')]);
    expect(a[1][0]).toEqual(['grave', 'Falta el precio']);
    expect(a[2]).toBeTruthy();
    expect(a[3]).toBeTruthy();
  });
  it('avisa centavos como leve', () => {
    const a = alertasPrecio([P(1, 1500.5)]);
    expect(a[1]).toEqual([['leve', 'Tiene centavos: ¿error de tipeo?']]);
  });
  it('detecta muy bajo y muy alto respecto de la categoría (con 3 o más para comparar)', () => {
    const a = alertasPrecio([P(1, 1000), P(2, 1100), P(3, 900), P(4, 50), P(5, 9000)]);
    expect(a[4].some(x => x[1].startsWith('Muy bajo'))).toBe(true);
    expect(a[5].some(x => x[1].startsWith('Muy alto'))).toBe(true);
    expect(a[1]).toBeUndefined();
  });
  it('con menos de 3 precios no compara', () => {
    expect(alertasPrecio([P(1, 1000), P(2, 5)])).toEqual({});
  });
  it('compara solo dentro de la misma sección y categoría', () => {
    const a = alertasPrecio([P(1, 1000), P(2, 1000), P(3, 1000), P(4, 10, { categoria: 'Otra' })]);
    expect(a[4]).toBeUndefined();
  });
  it('un precio justo en el límite no alerta', () => {
    const a = alertasPrecio([P(1, 1000), P(2, 1000), P(3, 1000), P(4, 200), P(5, 5000)]);
    expect(a[4]).toBeUndefined();
    expect(a[5]).toBeUndefined();
  });
});

describe('filtrarPrecios', () => {
  const lista = [
    P(1, 100, { nombre: 'Agua Mineral' }),
    P(2, 0, { nombre: 'Café', categoria: 'Calientes' }),
    P(3, 300, { nombre: 'Gaseosa' })
  ];
  const al = alertasPrecio(lista);
  it('sin filtros devuelve todo', () => expect(filtrarPrecios(lista, al)).toHaveLength(3));
  it('busca sin tildes ni mayúsculas, en nombre y categoría', () => {
    expect(filtrarPrecios(lista, al, { q: 'cafe' }).map(p => p.id)).toEqual([2]);
    expect(filtrarPrecios(lista, al, { q: 'CALIENTES' }).map(p => p.id)).toEqual([2]);
    expect(filtrarPrecios(lista, al, { q: '  agua ' }).map(p => p.id)).toEqual([1]);
  });
  it('solo con alertas', () =>
    expect(filtrarPrecios(lista, al, { solo: true }).map(p => p.id)).toEqual([2]));
  it('texto + solo alertas', () =>
    expect(filtrarPrecios(lista, al, { q: 'agua', solo: true })).toEqual([]));
});

describe('motivoInicial', () => {
  it('sin precio → sin_precio', () => expect(motivoInicial(P(1, 0))).toBe('sin_precio'));
  it('con alertas → error', () => expect(motivoInicial(P(1, 10), [['grave', 'x']])).toBe('error'));
  it('sin alertas → desactualizado', () =>
    expect(motivoInicial(P(1, 10), [])).toBe('desactualizado'));
});

describe('reglasSolicitud', () => {
  const val = (v, actual = 1000) =>
    Object.fromEntries(reglasSolicitud(v, actual).map(([k, ok, msg]) => [k, ok ? '' : msg]));
  it('precio válido y distinto', () =>
    expect(val({ precio: '1200', motivo: 'error' })).toEqual({ precio: '', detalle: '' }));
  it('vacío, cero o negativo', () => {
    for (const x of ['', '0', '-5'])
      expect(val({ precio: x, motivo: 'error' }).precio).toBe('Ingresa el precio nuevo.');
  });
  it('igual al actual (aun con centavos de redondeo)', () => {
    expect(val({ precio: '1000', motivo: 'error' }).precio).toBe('Es igual al precio actual.');
    expect(val({ precio: '1000.001', motivo: 'error' }).precio).toBe('Es igual al precio actual.');
  });
  it('tope máximo', () =>
    expect(val({ precio: '100000001', motivo: 'error' }).precio).toBeTruthy());
  it('«otro motivo» exige detalle de 5 caracteres', () => {
    expect(val({ precio: '1200', motivo: 'otro', detalle: 'abc' }).detalle).toBe(
      'Explica el motivo (mínimo 5 caracteres).'
    );
    expect(val({ precio: '1200', motivo: 'otro', detalle: '  abcde ' }).detalle).toBe('');
    expect(val({ precio: '1200', motivo: 'error', detalle: '' }).detalle).toBe('');
  });
});

describe('notaCambio', () => {
  it('motivo solo o con detalle', () => {
    expect(notaCambio('error', '')).toBe('Error de carga o de tipeo');
    expect(notaCambio('otro', ' lista nueva ')).toBe('Otro motivo: lista nueva');
  });
});

describe('accionesSolicitud', () => {
  const s = (est, por) => ({ estado: est, solicitado_por: por });
  it('solo las pendientes tienen acciones', () =>
    expect(
      accionesSolicitud(s('aprobada', 'a'), { esStaff: true, esAdmin: true, userId: 'a' })
    ).toEqual({ resolver: false, cancelar: false, aviso: false }));
  it('vendedor: cancela las propias, no resuelve', () =>
    expect(
      accionesSolicitud(s('pendiente', 'v'), { esStaff: false, esAdmin: false, userId: 'v' })
    ).toEqual({ resolver: false, cancelar: true, aviso: false }));
  it('vendedor: ajenas sin acciones', () =>
    expect(
      accionesSolicitud(s('pendiente', 'x'), { esStaff: false, esAdmin: false, userId: 'v' })
    ).toEqual({ resolver: false, cancelar: false, aviso: false }));
  it('encargado: resuelve las ajenas', () =>
    expect(
      accionesSolicitud(s('pendiente', 'x'), { esStaff: true, esAdmin: false, userId: 'e' })
    ).toEqual({ resolver: true, cancelar: false, aviso: false }));
  it('encargado: no resuelve las propias, avisa', () =>
    expect(
      accionesSolicitud(s('pendiente', 'e'), { esStaff: true, esAdmin: false, userId: 'e' })
    ).toEqual({ resolver: false, cancelar: true, aviso: true }));
  it('super admin: resuelve también las propias', () =>
    expect(
      accionesSolicitud(s('pendiente', 'a'), { esStaff: true, esAdmin: true, userId: 'a' })
    ).toEqual({ resolver: true, cancelar: true, aviso: false }));
});
