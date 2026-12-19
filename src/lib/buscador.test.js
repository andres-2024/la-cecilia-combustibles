import { describe, expect, it } from 'vitest';
import {
  buscar,
  elementosPagina,
  indicePagina,
  indiceProductos,
  resaltar,
  terminosDe
} from './buscador.js';
import { CLUB_DEMO, DEMO } from './demo.js';

const EXTRA = [
  {
    id: 50,
    seccion: 'mercado',
    categoria: 'Bebidas',
    nombre: 'Coca-Cola 2,25 L',
    descripcion: '',
    detalle: 'Contiene cafeína.'
  }
];
const indices = {
  productos: indiceProductos([...DEMO.productos, ...EXTRA]),
  pagina: indicePagina(
    elementosPagina({ promos: DEMO.promociones, vouchers: DEMO.vouchers, club: CLUB_DEMO })
  )
};
const b = t => buscar(t, indices);
const ids = t => b(t).productos.map(p => p.id);
const titulos = t => b(t).pagina.map(e => e.titulo);

describe('terminosDe', () => {
  it('empieza a buscar desde 2 letras', () => {
    expect(terminosDe('')).toEqual([]);
    expect(terminosDe(' a ')).toEqual([]);
    expect(terminosDe('¿?')).toEqual([]);
    expect(terminosDe('ac')).toEqual(['ac']);
  });
  it('ignora las palabras vacías, salvo que no haya otra cosa', () => {
    expect(terminosDe('aceite para la moto')).toEqual(['aceite', 'moto']);
    expect(terminosDe('de la')).toEqual(['de', 'la']);
  });
});

describe('buscar: productos', () => {
  it('sin texto no hay búsqueda', () => {
    expect(b('')).toBeNull();
    expect(b('a')).toBeNull();
  });
  it('encuentra con una parte de la palabra, en las dos secciones', () => {
    expect(ids('ace')).toEqual(expect.arrayContaining([7, 8, 9, 10]));
    expect(ids('refri')).toEqual(expect.arrayContaining([11, 12, 13]));
    expect(ids('hiel')).toEqual([1, 2]);
    expect(ids('tetico')).toEqual(expect.arrayContaining([7, 9]));
    expect(new Set(b('473 ml').productos.map(p => p.seccion))).toEqual(new Set(['mercado']));
    expect(new Set(b('1 l').productos.map(p => p.seccion))).toEqual(new Set(['mercado', 'playa']));
  });
  it('no importan tildes, mayúsculas, plural ni orden de las palabras', () => {
    expect(ids('LIQUIDOS')).toEqual(ids('líquido'));
    expect(ids('aceites')).toEqual(ids('aceite'));
    expect(ids('4 shell aceite')).toEqual([9]);
    expect(ids('shell helix aceite')).toEqual([9]);
  });
  it('acepta las palabras pegadas o con guion', () => {
    for (const t of ['coca cola', 'coca-cola', 'cocacola', 'COCACO']) expect(ids(t)).toEqual([50]);
    expect(ids('10w40')).toEqual(expect.arrayContaining([7, 8]));
    expect(ids('aceite 4l')).toEqual([8, 9]);
    expect(ids('aceite 4 litros')).toEqual([8, 9]);
  });
  it('busca también en «Más información»', () => {
    expect(ids('cafein')).toEqual([50]);
  });
  it('lo que coincide en el nombre va antes que lo que coincide en la descripción', () => {
    expect(ids('carga').slice(0, 2)).toEqual([17, 18]);
  });
  it('si ninguno tiene todas las palabras, muestra coincidencias parciales', () => {
    const r = b('aceite toyota');
    expect(r.parcial).toBe(true);
    expect(r.productos.map(p => p.id)).toEqual(expect.arrayContaining([7, 8, 9, 10]));
    expect(b('aceite shell').parcial).toBe(false);
    expect(b('xyzxyz')).toMatchObject({ productos: [], pagina: [], parcial: false });
  });
  it('primero va la sección que mejor coincide', () => {
    expect(b('aceite').secciones).toEqual(['playa', 'mercado']);
    expect(b('hielo').secciones).toEqual(['mercado', 'playa']);
  });
  it('los símbolos raros no rompen la búsqueda', () => {
    for (const t of ['(((', 'a(b[c*', '\\d+', '$20.000', '<b>']) expect(() => b(t)).not.toThrow();
    expect(ids('$20.000')).toEqual([17]);
  });
});

describe('buscar: resto de la página', () => {
  it('encuentra promociones, vouchers, club, nosotros y servicios', () => {
    expect(titulos('cambio')).toContain('Cambio de aceite');
    expect(titulos('viaj')).toContain('Voucher Viajero · 15%');
    expect(titulos('nafta')).toEqual(expect.arrayContaining(['Nafta Súper', 'Nafta Premium']));
    expect(titulos('punt')).toContain('La Cecilia Club');
    expect(titulos('histor')).toContain('Nuestra historia');
    expect(titulos('recla')).toContain('Libro de quejas y sugerencias');
    expect(titulos('transf')).toContain('Enviar comprobante de pago');
    expect(titulos('telef')).toContain('WhatsApp');
  });
  it('si el club no está disponible, no aparece', () => {
    const t = elementosPagina({ club: null }).map(e => e.titulo);
    expect(t).not.toContain('La Cecilia Club');
  });
  it('cada resultado lleva a algún lado y no hay ids repetidos', () => {
    const e = elementosPagina({
      promos: DEMO.promociones,
      vouchers: DEMO.vouchers,
      club: CLUB_DEMO
    });
    expect(e.every(x => !!x.href !== !!x.accion)).toBe(true);
    expect(new Set(e.map(x => x.id)).size).toBe(e.length);
  });
});

describe('resaltar', () => {
  const marcas = (t, q) =>
    resaltar(t, terminosDe(q))
      .filter(x => x.marca)
      .map(x => x.texto);
  it('marca la parte que coincide sin cambiar el texto', () => {
    expect(marcas('Líquidos refrigerantes', 'liqui')).toEqual(['Líqui']);
    expect(marcas('Coca-Cola 2,25 L', 'cocacola')).toEqual(['Coca-Cola']);
    expect(marcas('Aceite YPF Elaion 10W-40 4 L', 'ace ypf')).toEqual(['Ace', 'YPF']);
    expect(marcas('Hielo', 'xx')).toEqual([]);
    expect(
      resaltar('🧊 Señal (ñandú)', ['nandu'])
        .map(x => x.texto)
        .join('')
    ).toBe('🧊 Señal (ñandú)');
    expect(resaltar(null, ['a'])).toEqual([]);
  });
  it('las palabras de 1 o 2 letras se marcan solo al comienzo de una palabra', () => {
    expect(marcas('Aceite 4 L', '4 l')).toEqual(['4', 'L']);
    expect(marcas('Hielo lindo', 'li')).toEqual(['li']);
  });
});
