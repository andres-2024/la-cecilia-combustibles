import { describe, it, expect, beforeEach } from 'vitest';
import { CLAVE_TEMA, aplicarTema, guardarTema, leerTema, otroTema } from './tema.js';

const almacen = (inicial = {}) => {
  const d = { ...inicial };
  return {
    getItem: k => (k in d ? d[k] : null),
    setItem: (k, v) => {
      d[k] = v;
    }
  };
};

describe('tema', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.tema;
  });
  it('por defecto es oscuro', () => expect(leerTema(almacen())).toBe('oscuro'));
  it('lee el tema guardado', () =>
    expect(leerTema(almacen({ [CLAVE_TEMA]: 'claro' }))).toBe('claro'));
  it('ignora valores raros', () =>
    expect(leerTema(almacen({ [CLAVE_TEMA]: '<script>' }))).toBe('oscuro'));
  it('si el almacenamiento falla, usa oscuro y no revienta', () => {
    const roto = {
      getItem() {
        throw new Error('bloqueado');
      },
      setItem() {
        throw new Error('bloqueado');
      }
    };
    expect(leerTema(roto)).toBe('oscuro');
    expect(() => guardarTema('claro', roto)).not.toThrow();
  });
  it('guarda y vuelve a leer', () => {
    const a = almacen();
    guardarTema('claro', a);
    expect(leerTema(a)).toBe('claro');
  });
  it('alterna', () => {
    expect(otroTema('oscuro')).toBe('claro');
    expect(otroTema('claro')).toBe('oscuro');
  });
  it('aplica y quita el atributo del documento', () => {
    aplicarTema('claro');
    expect(document.documentElement.dataset.tema).toBe('claro');
    aplicarTema('oscuro');
    expect(document.documentElement.dataset.tema).toBeUndefined();
    aplicarTema('raro');
    expect(document.documentElement.dataset.tema).toBeUndefined();
  });
});
