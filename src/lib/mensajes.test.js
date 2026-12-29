import { describe, expect, it } from 'vitest';
import { FALLO, LISTO, PREGUNTA, cambiosDeDatos } from './mensajes.js';

const ANTES = {
  nombre: 'Ana',
  apellido: 'Paz',
  tel: '3515551234',
  nac: null,
  wa: false,
  em: undefined
};

describe('cambiosDeDatos', () => {
  it('sin cambios devuelve una lista vacía', () => {
    expect(cambiosDeDatos(ANTES, { ...ANTES, em: false })).toEqual([]);
  });
  it('muestra solo lo que cambió, con el valor nuevo', () => {
    expect(
      cambiosDeDatos(ANTES, { ...ANTES, tel: '3515559999', nac: '1990-03-04', wa: true })
    ).toEqual([
      ['Celular', '351 555-9999'],
      ['Cumpleaños', '4 de marzo de 1990'],
      ['Novedades por WhatsApp', 'Sí']
    ]);
  });
});

describe('mensajes', () => {
  it('usan el nombre solo si se conoce', () => {
    expect(PREGUNTA.datos('Ana', []).titulo).toBe('¿Guardamos tus cambios, Ana?');
    expect(PREGUNTA.datos('', []).titulo).toBe('¿Guardamos tus cambios?');
    expect(LISTO.salir('').titulo).toBe('¡Hasta pronto!');
  });
  it('avisan que la fecha de nacimiento no se puede cambiar solo cuando es nueva', () => {
    expect(PREGUNTA.datos('Ana', [], true).alerta).toMatch(/no se puede cambiar/);
    expect(PREGUNTA.datos('Ana', [], false).alerta).toBe('');
  });
  it('el resumen del vehículo omite lo que no se cargó', () => {
    const v = { tipo: 'auto', marca: 'Fiat', modelo: null, anio: null, combustible: 'nafta' };
    expect(PREGUNTA.vehiculo(v, true).resumen).toEqual([
      ['Auto', 'Fiat'],
      ['Combustible', 'Nafta']
    ]);
    expect(PREGUNTA.vehiculo({ ...v, ultimo_aceite: '2026-05-01' }).resumen.at(-1)[1]).toBe(
      'mayo de 2026'
    );
  });
  it('el pedido muestra hasta 5 productos y el total aparte (recuadro destacado)', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({
      p: { nombre: `P${i}`, precio: 100 },
      q: 2
    }));
    const { resumen, total } = PREGUNTA.pedido(items, 1400);
    expect(resumen).toHaveLength(6);
    expect(resumen[5][0]).toBe('Y 2 más');
    expect(total).toEqual(['Total a pagar', '$1.400']);
  });
  it('lo que borra algo se pide con tono de peligro (el foco va a Cancelar)', () => {
    for (const p of [
      PREGUNTA.quitarFoto(),
      PREGUNTA.quitarVehiculo('Fiat'),
      PREGUNTA.quitarFamiliar('Sofi'),
      PREGUNTA.quitarDelCarrito('Hielo'),
      PREGUNTA.salirSinGuardar()
    ])
      expect(p.tono).toBe('peligro');
    expect(FALLO('x')).toMatchObject({ tipo: 'error', texto: 'x' });
  });
});
