import { describe, it, expect } from 'vitest';
import {
  mensajeConsulta,
  money,
  norm,
  emailOk,
  slug,
  digitos,
  telOk,
  normalizarCel,
  verCel,
  celOk,
  parsearTexto,
  ROLES
} from './utils.js';

describe('money', () => {
  it('da formato argentino con signo $', () => {
    expect(money(1500)).toBe('$1.500');
    expect(money(1234.5)).toBe('$1.234,5');
  });
  it('trata vacío o inválido como cero', () => {
    expect(money(null)).toBe('$0');
    expect(money(undefined)).toBe('$0');
    expect(money('')).toBe('$0');
  });
});

describe('norm / slug', () => {
  it('pasa a minúsculas y quita tildes', () => {
    expect(norm('Café Ñandú')).toBe('cafe nandu');
    expect(norm(null)).toBe('');
  });
  it('slug deja solo letras, números y guiones', () => {
    expect(slug('Hielo en Cubos 5kg!')).toBe('hielo-en-cubos-5kg-');
  });
});

describe('emailOk', () => {
  it.each(['ana@x.com', 'a.b+c@dominio.com.ar'])('acepta %s', v => expect(emailOk(v)).toBe(true));
  it.each(['', 'ana', 'ana@x', 'ana@x.c', 'a na@x.com', '@x.com'])('rechaza "%s"', v =>
    expect(emailOk(v)).toBe(false)
  );
});

describe('teléfonos', () => {
  it('digitos quita todo lo que no es número', () =>
    expect(digitos('+54 (9) 11-2345')).toBe('549112345'));
  it('telOk exige entre 8 y 15 dígitos y solo símbolos de teléfono', () => {
    expect(telOk('3772 40-6053')).toBe(true);
    expect(telOk('1234567')).toBe(false);
    expect(telOk('1234567890123456')).toBe(false);
    expect(telOk('3772abc6053')).toBe(false);
  });
});

describe('normalizarCel (celulares argentinos a 10 dígitos)', () => {
  it.each([
    ['3772406053', '3772406053'],
    ['0351 15 555-1234', '3515551234'],
    ['+54 9 3772 40-6053', '3772406053'],
    ['011 15 4444-5555', '1144445555'],
    ['54 9 11 4444 5555', '1144445555'],
    ['', ''],
    [null, '']
  ])('"%s" → "%s"', (entrada, esperado) => expect(normalizarCel(entrada)).toBe(esperado));

  it('celOk acepta solo celulares de 10 dígitos', () => {
    expect(celOk('0351 15 555-1234')).toBe(true);
    expect(celOk('555-1234')).toBe(false);
  });
  it('verCel ordena el número para mostrarlo', () => {
    expect(verCel('3515551234')).toBe('351 555-1234');
    expect(verCel('1144445555')).toBe('11 4444-5555');
    expect(verCel('')).toBe('');
  });
  it('verCel respeta los códigos de área de 4 cifras (3772: Paso de los Libres)', () => {
    expect(verCel('3772406053')).toBe('3772 40-6053');
    expect(normalizarCel(verCel('3772406053'))).toBe('3772406053');
    expect(verCel('3794123456')).toBe('379 412-3456');
  });
});

describe('parsearTexto ("Más información" de un producto)', () => {
  it('separa párrafos y viñetas', () => {
    expect(parsearTexto('Intro\n- uno\n• dos\n* tres\nCierre')).toEqual([
      { tipo: 'p', texto: 'Intro' },
      { tipo: 'ul', items: ['uno', 'dos', 'tres'] },
      { tipo: 'p', texto: 'Cierre' }
    ]);
  });
  it('ignora renglones vacíos y acepta saltos de Windows', () => {
    expect(parsearTexto('a\r\n\r\n- b')).toEqual([
      { tipo: 'p', texto: 'a' },
      { tipo: 'ul', items: ['b'] }
    ]);
  });
  it('vacío o nulo da lista vacía', () => {
    expect(parsearTexto('')).toEqual([]);
    expect(parsearTexto(null)).toEqual([]);
  });
  it('no interpreta HTML: lo devuelve como texto (React lo escapa)', () => {
    expect(parsearTexto('<script>alert(1)</script>')).toEqual([
      { tipo: 'p', texto: '<script>alert(1)</script>' }
    ]);
  });
});

describe('ROLES', () => {
  it('tiene los cuatro roles del sistema', () =>
    expect(Object.keys(ROLES)).toEqual(['cliente', 'vendedor', 'encargado', 'superadmin']));
});

describe('mensajeConsulta', () => {
  it('nombre, precio y enlace con la frase "Lo vi acá"', () => {
    expect(mensajeConsulta('Aceite 10W-40 1 L', 12000, 'https://x.com/#producto-7')).toBe(
      'Hola, quisiera consultar por: Aceite 10W-40 1 L ($12.000). Lo vi acá: https://x.com/#producto-7'
    );
  });
});
