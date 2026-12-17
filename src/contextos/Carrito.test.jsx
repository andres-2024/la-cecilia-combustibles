import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const PRODUCTOS = {
  1: { id: 1, nombre: 'Hielo', precio: 1500 },
  2: { id: 2, nombre: 'Agua', precio: 800 }
};
let catalogo;
vi.mock('./Catalogo.jsx', () => ({ useCatalogo: () => catalogo }));
const { CarritoProvider, useCarrito } = await import('./Carrito.jsx');

const montar = () => renderHook(() => useCarrito(), { wrapper: CarritoProvider });

beforeEach(() => {
  localStorage.clear();
  catalogo = { productos: Object.values(PRODUCTOS), producto: id => PRODUCTOS[id], estado: 'ok' };
});

describe('Carrito', () => {
  it('empieza vacío', () => {
    const { result } = montar();
    expect(result.current.cantidad).toBe(0);
    expect(result.current.total).toBe(0);
  });

  it('agrega, suma cantidades y calcula el total', () => {
    const { result } = montar();
    act(() => {
      result.current.agregar(1);
      result.current.agregar(1);
      result.current.agregar(2, 3);
    });
    expect(result.current.cantidad).toBe(5);
    expect(result.current.total).toBe(1500 * 2 + 800 * 3);
  });

  it('quitarUno resta y elimina el renglón al llegar a cero', () => {
    const { result } = montar();
    act(() => {
      result.current.agregar(1, 2);
    });
    act(() => result.current.quitarUno(1));
    expect(result.current.cantidad).toBe(1);
    act(() => result.current.quitarUno(1));
    expect(result.current.items).toHaveLength(0);
  });

  it('no pasa de 99 unidades por producto', () => {
    const { result } = montar();
    act(() => {
      result.current.agregar(1, 150);
    });
    expect(result.current.cantidad).toBe(99);
  });

  it('vaciar deja el carrito en cero', () => {
    const { result } = montar();
    act(() => {
      result.current.agregar(1, 2);
    });
    act(() => result.current.vaciar());
    expect(result.current.cantidad).toBe(0);
  });

  it('se guarda en el navegador y se recupera', () => {
    const a = montar();
    act(() => {
      a.result.current.agregar(2, 2);
    });
    expect(JSON.parse(localStorage.getItem('lc_cart'))).toEqual({ 2: 2 });
    a.unmount();
    const b = montar();
    expect(b.result.current.cantidad).toBe(2);
  });

  it('descarta productos que ya no existen en el catálogo', () => {
    localStorage.setItem('lc_cart', JSON.stringify({ 1: 1, 99: 4 }));
    const { result } = montar();
    expect(result.current.items.map(i => i.id)).toEqual(['1']);
    expect(JSON.parse(localStorage.getItem('lc_cart'))).toEqual({ 1: 1 });
  });

  it('ignora un carrito guardado dañado', () => {
    localStorage.setItem('lc_cart', '{no es json');
    const { result } = montar();
    expect(result.current.cantidad).toBe(0);
  });
});
