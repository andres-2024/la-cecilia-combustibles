import { describe, it, expect } from 'vitest';
import {
  CATALOGO,
  nombreEnlace,
  camposNoDisponibles,
  valoresIniciales,
  opcionesEnlace,
  armarDatos,
  filtroProdVacio,
  filtrarProductos,
  filtroEfectivo,
  opcionesFiltroProd,
  hayFiltroProd,
  SIN_PROV,
  enlaceSitioProd,
  requiereMarca
} from './catalogo.js';
import { esChica, recorteCuadrado, tamanoAjustado, validarArchivoImagen } from './imagen.js';

describe('definiciones', () => {
  it('cada campo tiene clave y etiqueta', () => {
    for (const [t, d] of Object.entries(CATALOGO))
      for (const c of d.campos) expect(c.k && c.l, `${t}.${c.k}`).toBeTruthy();
  });
  it('nombreEnlace', () => {
    expect(nombreEnlace('')).toBe('Promociones y vouchers');
    expect(nombreEnlace('#club')).toBe('La Cecilia Club');
    expect(nombreEnlace('https://x.com')).toBe('https://x.com');
  });
});

describe('migraciones pendientes', () => {
  it('sin columna imagen o detalle se avisa qué archivo ejecutar', () => {
    const f = camposNoDisponibles('productos', [{ id: 1, nombre: 'a' }], false);
    expect(f.imagen).toMatch(/12_productos_imagen\.sql/);
    expect(f.detalle).toMatch(/14_productos_detalle\.sql/);
    expect(f.marca).toMatch(/16_filtros_productos\.sql/);
    expect(f.presentacion).toMatch(/16_filtros_productos\.sql/);
    expect(f.voucher_monto).toMatch(/20_compras\.sql/);
  });
  it('con las columnas no falta nada', () =>
    expect(
      camposNoDisponibles(
        'productos',
        [{ imagen: null, detalle: '', marca: '', presentacion: '', voucher_monto: null }],
        false
      )
    ).toEqual({}));
  it('sin tabla de proveedores se omite el campo (sin aviso)', () =>
    expect(
      camposNoDisponibles(
        'productos',
        [{ imagen: null, detalle: '', marca: '', presentacion: '', voucher_monto: null }],
        true
      )
    ).toEqual({ proveedor: '' }));
  it('sin filas todavía no se puede saber: no se avisa', () =>
    expect(camposNoDisponibles('promociones', [], false)).toEqual({}));
});

describe('valoresIniciales', () => {
  it('nuevo: usa los valores por defecto', () => {
    const v = valoresIniciales('promociones', null);
    expect(v).toMatchObject({
      emoji: '⭐',
      emoji_otro: '',
      color: '#065f46',
      enlace: '',
      enlace_url: '',
      orden: 0,
      activo: true,
      titulo: ''
    });
  });
  it('desplegable sin valor: toma la primera opción (la base exige una sección válida)', () => {
    expect(valoresIniciales('productos', null).seccion).toBe('mercado');
    expect(valoresIniciales('productos', { seccion: 'playa' }).seccion).toBe('playa');
  });
  it('emoji propio: queda en "Otro…" con el valor escrito', () => {
    expect(valoresIniciales('promociones', { emoji: '🍕' })).toMatchObject({
      emoji: '__otro',
      emoji_otro: '🍕'
    });
    expect(valoresIniciales('promociones', { emoji: '🧊' })).toMatchObject({
      emoji: '🧊',
      emoji_otro: ''
    });
  });
  it('enlace externo: "Otra página" con la dirección', () => {
    expect(valoresIniciales('promociones', { enlace: 'https://a.com/x' })).toMatchObject({
      enlace: '__otro',
      enlace_url: 'https://a.com/x'
    });
    expect(valoresIniciales('promociones', { enlace: '#club' })).toMatchObject({
      enlace: '#club',
      enlace_url: ''
    });
    expect(valoresIniciales('promociones', { enlace: null })).toMatchObject({ enlace: '' });
  });
  it('editar: respeta los valores y el visible', () => {
    expect(
      valoresIniciales('productos', { nombre: 'Agua', precio: 500, activo: false })
    ).toMatchObject({ nombre: 'Agua', precio: 500, activo: false });
  });
  it('opcionesEnlace conserva una sección desconocida', () => {
    expect(opcionesEnlace('#raro').some(([h]) => h === '#raro')).toBe(true);
    expect(opcionesEnlace('https://a.com').some(([h]) => h === 'https://a.com')).toBe(false);
    expect(opcionesEnlace('')[0][0]).toBe('');
  });
});

describe('armarDatos', () => {
  const prod = o => ({
    ...valoresIniciales('productos', null),
    seccion: 'mercado',
    categoria: 'Bebidas',
    nombre: 'Jugo',
    precio: '1500',
    marca: 'Cepita',
    presentacion: '1 L',
    ...o
  });
  it('producto válido', () => {
    const { datos, reglas } = armarDatos('productos', prod({ descripcion: ' fresco ' }));
    expect(datos).toMatchObject({
      seccion: 'mercado',
      categoria: 'Bebidas',
      nombre: 'Jugo',
      descripcion: 'fresco',
      precio: 1500,
      emoji: '📦',
      activo: true
    });
    expect(reglas.every(([, ok]) => ok)).toBe(true);
  });
  it('valor del voucher de carga: vacío = producto común (null); si se completa, número válido', () => {
    expect(armarDatos('productos', prod({ voucher_monto: '' })).datos.voucher_monto).toBeNull();
    expect(armarDatos('productos', prod({ voucher_monto: '20000' })).datos.voucher_monto).toBe(
      20000
    );
    const { reglas } = armarDatos('productos', prod({ voucher_monto: '0' }));
    expect(reglas.find(r => r[0] === 'voucher_monto')[1]).toBe(false);
  });
  it('obligatorios cortos y precio inválido', () => {
    const { reglas } = armarDatos('productos', prod({ nombre: 'a', precio: '' }));
    const mal = reglas.filter(([, ok]) => !ok).map(([k]) => k);
    expect(mal).toEqual(['nombre', 'precio']);
  });
  it('marca y presentación son obligatorias', () => {
    const mal = o =>
      armarDatos('productos', prod(o))
        .reglas.filter(([, ok]) => !ok)
        .map(([k]) => k);
    expect(mal({ marca: '', presentacion: '' })).toEqual(['marca', 'presentacion']);
    expect(mal({ marca: ' ' })).toEqual(['marca']);
    expect(mal({ presentacion: 'grande' })).toEqual(['presentacion']); // sin cantidad no sirve
    expect(mal({ presentacion: '473 ml' })).toEqual([]);
    expect(
      armarDatos('productos', prod({ marca: '', presentacion: '' })).reglas.find(
        r => r[0] === 'marca'
      )[2]
    ).toMatch(/marca/i);
  });
  it('en Combustibles (vouchers) no hacen falta', () => {
    const mal = armarDatos(
      'productos',
      prod({ categoria: 'Combustibles', marca: '', presentacion: '' })
    ).reglas.filter(([, ok]) => !ok);
    expect(mal).toEqual([]);
    expect(requiereMarca('combustibles')).toBe(false);
    expect(requiereMarca(' Combústibles ')).toBe(false);
    expect(requiereMarca('Aceites')).toBe(true);
  });
  it('si falta la migración 16 no se exigen', () => {
    const omitir = { marca: '', presentacion: '' };
    expect(
      armarDatos('productos', prod({ marca: '', presentacion: '' }), omitir).reglas.filter(
        ([, ok]) => !ok
      )
    ).toEqual([]);
  });
  it('precio negativo o no numérico', () => {
    expect(
      armarDatos('productos', prod({ precio: '-5' })).reglas.find(r => r[0] === 'precio')[1]
    ).toBe(false);
    expect(
      armarDatos('productos', prod({ precio: 'abc' })).reglas.find(r => r[0] === 'precio')[1]
    ).toBe(false);
  });
  it('voucher: el porcentaje va de 1 a 100', () => {
    const v = o => ({
      ...valoresIniciales('vouchers', null),
      nombre: 'Verano',
      porcentaje: '10',
      ...o
    });
    const ok = x =>
      armarDatos('vouchers', v({ porcentaje: x })).reglas.find(r => r[0] === 'porcentaje')[1];
    expect([ok('10'), ok('100'), ok('0'), ok('101'), ok('')]).toEqual([
      true,
      true,
      false,
      false,
      false
    ]);
    expect(
      armarDatos('vouchers', v({ porcentaje: '15' })).reglas.find(r => r[0] === 'porcentaje')[2]
    ).toBe('Ingresa un número válido entre 1 y 100.');
  });
  it('los campos enteros no aceptan decimales y explican el motivo', () => {
    const v = o => ({ ...valoresIniciales('promociones', null), titulo: 'Combo', ...o });
    const regla = orden =>
      armarDatos('promociones', v({ orden })).reglas.find(r => r[0] === 'orden');
    expect(regla('1.5')).toEqual(['orden', false, 'Ingresa un número entero, sin decimales.']);
    expect(regla('2')[1]).toBe(true);
  });
  it('emoji propio: valida el texto', () => {
    const v = o => ({ ...valoresIniciales('promociones', null), titulo: 'Combo', ...o });
    expect(armarDatos('promociones', v({ emoji: '__otro', emoji_otro: '🍕' })).datos.emoji).toBe(
      '🍕'
    );
    expect(
      armarDatos('promociones', v({ emoji: '__otro', emoji_otro: '' })).reglas.find(
        r => r[0] === 'emoji_otro'
      )[1]
    ).toBe(false);
    expect(
      armarDatos('promociones', v({ emoji: '__otro', emoji_otro: '<b>' })).reglas.find(
        r => r[0] === 'emoji_otro'
      )[1]
    ).toBe(false);
  });
  it('enlace: sección, vacío = null y otra página solo con https', () => {
    const v = o => ({ ...valoresIniciales('promociones', null), titulo: 'Combo', ...o });
    expect(armarDatos('promociones', v({ enlace: '#club' })).datos.enlace).toBe('#club');
    expect(armarDatos('promociones', v({ enlace: '' })).datos.enlace).toBeNull();
    const otra = u => armarDatos('promociones', v({ enlace: '__otro', enlace_url: u }));
    expect(otra('https://ejemplo.com').datos.enlace).toBe('https://ejemplo.com');
    expect(otra('https://ejemplo.com').reglas.find(r => r[0] === 'enlace_url')[1]).toBe(true);
    expect(otra('http://inseguro.com').reglas.find(r => r[0] === 'enlace_url')[1]).toBe(false);
    expect(otra('https://a b').reglas.find(r => r[0] === 'enlace_url')[1]).toBe(false);
  });
  it('botón vacío = null; orden vacío = 0', () => {
    const { datos } = armarDatos('promociones', {
      ...valoresIniciales('promociones', null),
      titulo: 'Combo',
      boton: '  ',
      orden: ''
    });
    expect(datos.boton).toBeNull();
    expect(datos.orden).toBe(0);
  });
  it('proveedor (privado) va aparte y se valida', () => {
    const r = armarDatos('productos', prod({ proveedor: ' Coca-Cola ' }));
    expect(r.privados).toEqual({ proveedor: 'Coca-Cola' });
    expect('proveedor' in r.datos).toBe(false);
    expect(
      armarDatos('productos', prod({ proveedor: 'x' })).reglas.find(x => x[0] === 'proveedor')[1]
    ).toBe(false);
    expect(
      armarDatos('productos', prod({ proveedor: '' })).reglas.some(x => x[0] === 'proveedor')
    ).toBe(false);
  });
  it('campos no disponibles se omiten', () => {
    const { datos, privados } = armarDatos('productos', prod({ detalle: 'x', proveedor: 'Acme' }), {
      detalle: 'falta',
      proveedor: ''
    });
    expect('detalle' in datos).toBe(false);
    expect(privados).toEqual({});
  });
  it('checkbox "visible"', () =>
    expect(armarDatos('productos', prod({ activo: false })).datos.activo).toBe(false));
});

describe('filtros de productos', () => {
  const L = [
    {
      id: 1,
      nombre: 'Agua 500',
      categoria: 'Bebidas',
      seccion: 'mercado',
      proveedor: 'Aguas SA',
      activo: true,
      descripcion: '',
      detalle: 'Sin gas'
    },
    {
      id: 2,
      nombre: 'Aceite 10W40',
      categoria: 'Lubricantes',
      seccion: 'playa',
      proveedor: '',
      activo: true,
      descripcion: 'Semisintético',
      detalle: ''
    },
    {
      id: 3,
      nombre: 'Café',
      categoria: 'Bebidas',
      seccion: 'mercado',
      proveedor: 'Aguas SA',
      activo: false,
      descripcion: '',
      detalle: ''
    }
  ];
  const f = o => filtrarProductos(L, { ...filtroProdVacio(), ...o }).map(p => p.id);
  it('sin filtros: todos', () => expect(f({})).toEqual([1, 2, 3]));
  it('por sección, categoría y visibilidad', () => {
    expect(f({ seccion: 'playa' })).toEqual([2]);
    expect(f({ categoria: 'Bebidas' })).toEqual([1, 3]);
    expect(f({ visible: 'no' })).toEqual([3]);
    expect(f({ visible: 'si' })).toEqual([1, 2]);
  });
  it('por proveedor y "sin proveedor"', () => {
    expect(f({ proveedor: 'Aguas SA' })).toEqual([1, 3]);
    expect(f({ proveedor: SIN_PROV })).toEqual([2]);
  });
  it('con o sin más información', () => {
    expect(f({ info: 'con' })).toEqual([1]);
    expect(f({ info: 'sin' })).toEqual([2, 3]);
  });
  it('búsqueda sin tildes ni mayúsculas, en varios campos', () => {
    expect(f({ q: 'cafe' })).toEqual([3]);
    expect(f({ q: 'SEMISINTETICO' })).toEqual([2]);
    expect(f({ q: 'sin gas' })).toEqual([1]);
    expect(f({ q: 'aguas' })).toEqual([1, 3]);
  });
  it('las categorías dependen de la sección elegida', () => {
    expect(opcionesFiltroProd(L, { ...filtroProdVacio(), seccion: 'playa' }).categorias).toEqual([
      'Lubricantes'
    ]);
    expect(opcionesFiltroProd(L, filtroProdVacio()).proveedores).toEqual(['Aguas SA']);
  });
  it('filtroEfectivo descarta categoría o proveedor que ya no existen', () => {
    expect(
      filtroEfectivo(L, { ...filtroProdVacio(), seccion: 'playa', categoria: 'Bebidas' }).categoria
    ).toBe('');
    expect(filtroEfectivo(L, { ...filtroProdVacio(), proveedor: 'Borrado' }).proveedor).toBe('');
    expect(filtroEfectivo(L, { ...filtroProdVacio(), proveedor: SIN_PROV }).proveedor).toBe(
      SIN_PROV
    );
  });
  it('hayFiltroProd', () => {
    expect(hayFiltroProd(filtroProdVacio())).toBe(false);
    expect(hayFiltroProd({ ...filtroProdVacio(), q: 'a' })).toBe(true);
  });
  it('enlace al producto en el sitio', () =>
    expect(enlaceSitioProd({ id: 7 }, 'https://x.github.io/lc/admin.html')).toBe(
      'https://x.github.io/lc/index.html#producto-7'
    ));
});

describe('imágenes', () => {
  it('valida tipo y peso', () => {
    expect(validarArchivoImagen({ type: 'image/png', size: 1000 })).toBe('');
    expect(validarArchivoImagen({ type: 'text/plain', size: 10 })).toMatch(/JPG, PNG o WEBP/);
    expect(validarArchivoImagen({ type: 'image/jpeg', size: 16 * 1048576 })).toMatch(/15 MB/);
    expect(validarArchivoImagen(null)).toBe('');
  });
  it('la foto de perfil se recorta en cuadrado sin salirse de la imagen', () => {
    expect(recorteCuadrado(1200, 1600)).toEqual({ x: 0, y: 100, lado: 1200 }); // vertical
    expect(recorteCuadrado(1600, 1200)).toEqual({ x: 200, y: 0, lado: 1200 }); // horizontal
    expect(recorteCuadrado(500, 500)).toEqual({ x: 0, y: 0, lado: 500 });
  });
  it('achica sin deformar y sin agrandar', () => {
    expect(tamanoAjustado(3200, 1800, 1600, 1200)).toEqual({ ancho: 1600, alto: 900 });
    expect(tamanoAjustado(800, 600, 1600, 1200)).toEqual({ ancho: 800, alto: 600 });
    expect(tamanoAjustado(2000, 4000, 1000, 1000)).toEqual({ ancho: 500, alto: 1000 });
  });
  it('imagen chica', () => {
    expect(esChica(300, 200, 600)).toBe(true);
    expect(esChica(700, 200, 600)).toBe(false);
  });
});
