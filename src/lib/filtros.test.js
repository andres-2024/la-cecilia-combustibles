import { describe, it, expect } from 'vitest';
import {
  facetas,
  filtrarProductos,
  filtroVacio,
  hayFiltros,
  leerPresentacion,
  marcaDe,
  presentacionDe,
  alternar,
  emojiDeCategoria,
  inicialesMarca,
  logoDeMarca
} from './filtros.js';

const P = [
  {
    id: 1,
    categoria: 'Aceites',
    nombre: 'Aceite YPF Elaion 10W-40 1 L',
    precio: 9000,
    marca: '',
    presentacion: ''
  },
  {
    id: 2,
    categoria: 'Aceites',
    nombre: 'Aceite YPF Elaion 10W-40 4 L',
    precio: 33000,
    marca: 'YPF',
    presentacion: '4 litros'
  },
  { id: 3, categoria: 'Aceites', nombre: 'Aceite Shell Helix 5W-30 4 L', precio: 41000 },
  {
    id: 4,
    categoria: 'Líquidos refrigerantes',
    nombre: 'Refrigerante Prestone 50% 5 L',
    precio: 21000
  },
  {
    id: 5,
    categoria: 'Lubricantes',
    nombre: 'Aceite Castrol 20W-50 20 L',
    precio: 120000,
    marca: 'castrol'
  },
  { id: 6, categoria: 'Lubricantes', nombre: 'Grasa multiuso', precio: 5000 },
  { id: 7, categoria: 'Combustibles', nombre: 'Voucher carga $20.000', precio: 18000 }
];

describe('leerPresentacion', () => {
  it('normaliza litros, ml y kilos', () => {
    expect(leerPresentacion('5 litros')).toEqual({ etiqueta: '5 L', familia: 'vol', valor: 5000 });
    expect(leerPresentacion('5L').etiqueta).toBe('5 L');
    expect(leerPresentacion('2,25 lts').etiqueta).toBe('2,25 L');
    expect(leerPresentacion('473 cc')).toMatchObject({ etiqueta: '473 ml', valor: 473 });
    expect(leerPresentacion('2 kg')).toMatchObject({ familia: 'peso', valor: 2000 });
  });
  it('acepta texto libre y vacío', () => {
    expect(leerPresentacion('Pack x6')).toMatchObject({ etiqueta: 'Pack x6', familia: 'otro' });
    expect(leerPresentacion('  ')).toBeNull();
    expect(leerPresentacion(null)).toBeNull();
  });
});

describe('leerPresentacion: punto de miles y punto decimal', () => {
  it('en ml y gramos el punto separa los miles', () => {
    expect(leerPresentacion('1.500 ml')).toEqual({
      etiqueta: '1.500 ml',
      familia: 'vol',
      valor: 1500
    });
    expect(leerPresentacion('1500 ml').etiqueta).toBe('1.500 ml');
    expect(leerPresentacion('1.000 g').valor).toBe(1000);
  });
  it('en litros y kilos el punto es decimal', () => {
    expect(leerPresentacion('2.25 L')).toMatchObject({ etiqueta: '2,25 L', valor: 2250 });
    expect(leerPresentacion('2.250 L').valor).toBe(2250);
  });
  it('la etiqueta se puede volver a leer sin cambiar (la usan los filtros elegidos)', () => {
    for (const t of ['1.500 ml', '473 ml', '2,25 L', '20 L'])
      expect(leerPresentacion(leerPresentacion(t).etiqueta).etiqueta).toBe(t);
  });
});

describe('presentacionDe / marcaDe', () => {
  it('prefiere lo cargado y si falta lo deduce del nombre', () => {
    expect(presentacionDe(P[0]).etiqueta).toBe('1 L');
    expect(presentacionDe(P[1]).etiqueta).toBe('4 L');
    expect(presentacionDe(P[5])).toBeNull();
    expect(marcaDe(P[0])).toBe('YPF');
    expect(marcaDe(P[4])).toBe('castrol');
    expect(marcaDe(P[5])).toBe('');
  });
  it('no confunde la viscosidad con una medida', () => {
    expect(presentacionDe({ nombre: 'Aceite 10W-40 semisintético' })).toBeNull();
    expect(presentacionDe({ nombre: 'Aceite 20W50 4T' })).toBeNull();
  });
});

describe('filtrarProductos', () => {
  it('filtra por categoría, marca y presentación a la vez', () => {
    expect(filtrarProductos(P, { ...filtroVacio(), cat: 'Aceites' }).map(p => p.id)).toEqual([
      1, 2, 3
    ]);
    expect(
      filtrarProductos(P, { ...filtroVacio(), cat: 'Aceites', marcas: ['YPF'] }).map(p => p.id)
    ).toEqual([1, 2]);
    expect(
      filtrarProductos(P, { ...filtroVacio(), cat: 'Aceites', marcas: ['ypf'], pres: ['4 L'] }).map(
        p => p.id
      )
    ).toEqual([2]);
    expect(filtrarProductos(P, { ...filtroVacio(), pres: ['4 L', '5 L'] }).map(p => p.id)).toEqual([
      2, 3, 4
    ]);
  });
  it('al buscar por texto no se limita a la categoría', () => {
    expect(
      filtrarProductos(P, { ...filtroVacio(), cat: 'Lubricantes' }, { ignorarCat: true })
    ).toHaveLength(7);
  });
  it('ordena por precio y nombre sin modificar la lista original', () => {
    const copia = P.map(p => p.id);
    expect(
      filtrarProductos(P, { ...filtroVacio(), orden: 'precio_asc' })
        .map(p => p.id)
        .slice(0, 3)
    ).toEqual([6, 1, 7]);
    expect(filtrarProductos(P, { ...filtroVacio(), orden: 'precio_desc' })[0].id).toBe(5);
    expect(filtrarProductos(P, { ...filtroVacio(), orden: 'nombre' })[0].nombre).toBe(
      'Aceite Castrol 20W-50 20 L'
    );
    expect(P.map(p => p.id)).toEqual(copia);
  });
});

describe('facetas', () => {
  it('ordena las categorías (aceites, refrigerantes, lubricantes primero) y cuenta', () => {
    const f = facetas(P, filtroVacio());
    expect(f.categorias.map(c => c.valor)).toEqual([
      'Aceites',
      'Líquidos refrigerantes',
      'Lubricantes',
      'Combustibles'
    ]);
    expect(f.categorias.map(c => c.n)).toEqual([3, 1, 2, 1]);
    expect(f.total).toBe(7);
  });
  it('las marcas y presentaciones se limitan a la categoría elegida y se ordenan por tamaño', () => {
    const f = facetas(P, { ...filtroVacio(), cat: 'Aceites' });
    expect(f.marcas.map(m => m.valor)).toEqual(['Shell', 'YPF']);
    expect(f.presentaciones.map(m => m.valor)).toEqual(['1 L', '4 L']);
    expect(f.presentaciones.map(m => m.n)).toEqual([1, 2]);
  });
  it('cuenta teniendo en cuenta los otros filtros y marca lo que queda sin resultados', () => {
    const f = facetas(P, { ...filtroVacio(), cat: 'Aceites', marcas: ['Shell'] });
    expect(f.presentaciones.find(x => x.valor === '1 L')).toMatchObject({
      n: 0,
      sinResultados: true
    });
    expect(f.presentaciones.find(x => x.valor === '4 L').n).toBe(1);
    expect(f.marcas.find(x => x.valor === 'Shell').elegida).toBe(true);
    expect(f.marcas.find(x => x.valor === 'YPF').n).toBe(2);
  });
  it('una opción elegida sigue visible aunque ya no exista', () => {
    const f = facetas(P, { ...filtroVacio(), cat: 'Lubricantes', pres: ['1 L'] });
    expect(f.presentaciones.map(x => x.valor)).toContain('1 L');
  });
});

describe('utilidades', () => {
  it('alternar y hayFiltros', () => {
    expect(alternar(['a'], 'b')).toEqual(['a', 'b']);
    expect(alternar(['a', 'b'], 'a')).toEqual(['b']);
    expect(hayFiltros(filtroVacio())).toBe(false);
    expect(hayFiltros({ ...filtroVacio(), marcas: ['YPF'] })).toBe(true);
  });
});

describe('marcas visuales', () => {
  it('reconoce marcas escritas con o sin guion', () => {
    expect(marcaDe({ nombre: 'Gaseosa Coca Cola 2,25 L' })).toBe('Coca-Cola');
    expect(marcaDe({ nombre: 'Cerveza Quilmes lata 473 ml' })).toBe('Quilmes');
  });
  it('el ícono de la categoría es el emoji más usado', () => {
    const ps = [
      { categoria: 'Bebidas', emoji: '🥤' },
      { categoria: 'Bebidas', emoji: '🥤' },
      { categoria: 'Bebidas', emoji: '🍺' },
      { categoria: 'Hielos', emoji: '🧊' }
    ];
    expect(emojiDeCategoria(ps, 'Bebidas')).toBe('🥤');
    expect(emojiDeCategoria(ps, 'Otra')).toBe('🛒');
  });
  it('iniciales para el círculo sin logo', () => {
    expect(inicialesMarca('Villa del Sur')).toBe('VS');
    expect(inicialesMarca('YPF')).toBe('YP');
    expect(inicialesMarca('Coca-Cola')).toBe('CO');
    expect(inicialesMarca('')).toBe('');
  });
  it('busca el logo sin importar mayúsculas ni tildes', () => {
    const m = [
      { nombre: 'Nescafé', imagen: 'abc-12345678.webp' },
      { nombre: 'YPF', imagen: null }
    ];
    expect(logoDeMarca(m, 'NESCAFE')).toBe('abc-12345678.webp');
    expect(logoDeMarca(m, 'YPF')).toBe('');
    expect(logoDeMarca(undefined, 'x')).toBe('');
  });
});
