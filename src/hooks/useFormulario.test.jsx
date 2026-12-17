import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormulario } from './useFormulario.js';

describe('useFormulario', () => {
  it('guarda y cambia valores', () => {
    const { result } = renderHook(() => useFormulario({ nombre: '' }));
    act(() => result.current.cambiar('nombre', 'Ana'));
    expect(result.current.v.nombre).toBe('Ana');
  });

  it('validar marca los errores y apunta el foco al primero', () => {
    const { result } = renderHook(() => useFormulario({ a: '', b: '' }));
    let ok;
    act(() => {
      ok = result.current.validar([
        ['a', false, 'Falta A'],
        ['b', false, 'Falta B']
      ]);
    });
    expect(ok).toBe(false);
    expect(result.current.errores).toEqual({ a: 'Falta A', b: 'Falta B' });
    expect(result.current.foco.nombre).toBe('a');
  });

  it('validar devuelve true y no deja errores cuando todo está bien', () => {
    const { result } = renderHook(() => useFormulario({ a: 'x' }));
    let ok;
    act(() => {
      ok = result.current.validar([['a', true, 'Falta A']]);
    });
    expect(ok).toBe(true);
    expect(result.current.errores.a).toBe('');
    expect(result.current.foco).toBeNull();
  });

  it('al escribir en un campo se borra solo el error de ese campo', () => {
    const { result } = renderHook(() => useFormulario({ a: '', b: '' }));
    act(() => {
      result.current.validar([
        ['a', false, 'Falta A'],
        ['b', false, 'Falta B']
      ]);
    });
    act(() => result.current.cambiar('a', 'x'));
    expect(result.current.errores).toEqual({ a: '', b: 'Falta B' });
  });

  it('reiniciar vuelve a los valores iniciales y limpia errores y foco', () => {
    const { result } = renderHook(() => useFormulario({ a: '' }));
    act(() => {
      result.current.cambiar('a', 'x');
      result.current.validar([['a', false, 'Mal']]);
    });
    act(() => result.current.reiniciar());
    expect(result.current.v).toEqual({ a: '' });
    expect(result.current.errores).toEqual({});
    expect(result.current.foco).toBeNull();
  });
});
