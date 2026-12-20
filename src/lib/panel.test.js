import { describe, it, expect } from 'vitest';
import {
  esAdmin,
  esStaff,
  esVendedor,
  esPersonal,
  puede,
  seccionesDe,
  seccionValida,
  estadosPermitidos,
  SECCIONES,
  inicioDia,
  finDia,
  rangoInvertido,
  hayFiltros,
  filtrosVacios,
  filtrar,
  resumenLista,
  variacion,
  celdaCSV,
  armarCSV,
  textoSeguroCSV
} from './panel.js';

describe('roles', () => {
  it('quién es quién', () => {
    expect([esAdmin('superadmin'), esAdmin('encargado')]).toEqual([true, false]);
    expect([esStaff('encargado'), esStaff('superadmin'), esStaff('vendedor')]).toEqual([
      true,
      true,
      false
    ]);
    expect([esVendedor('vendedor'), esVendedor('cliente')]).toEqual([true, false]);
    expect([esPersonal('vendedor'), esPersonal('cliente'), esPersonal(undefined)]).toEqual([
      true,
      false,
      false
    ]);
  });
  it('puede(nivel)', () => {
    expect(puede('vendedor', 'personal')).toBe(true);
    expect(puede('vendedor', 'staff')).toBe(false);
    expect(puede('encargado', 'staff')).toBe(true);
    expect(puede('encargado', 'admin')).toBe(false);
    expect(puede('superadmin', 'admin')).toBe(true);
    expect(puede('cliente', 'personal')).toBe(false);
  });
});

describe('secciones por rol', () => {
  const ids = rol => seccionesDe(rol).map(s => s[0]);
  it('vendedor: solo lo operativo', () =>
    expect(ids('vendedor')).toEqual(['pedidos', 'comprobantes', 'club', 'precios']));
  it('encargado: todo menos usuarios y fondos', () => {
    expect(ids('encargado')).toHaveLength(SECCIONES.length - 2);
    expect(ids('encargado')).not.toContain('usuarios');
    expect(ids('encargado')).not.toContain('fondos');
  });
  it('super admin ve todo', () => expect(ids('superadmin')).toHaveLength(SECCIONES.length));
  it('cliente no ve nada', () => expect(ids('cliente')).toEqual([]));
  it('seccionValida: conserva la actual si corresponde, si no va a la primera', () => {
    expect(seccionValida('vendedor', 'productos')).toBe('pedidos');
    expect(seccionValida('vendedor', 'club')).toBe('club');
    expect(seccionValida('superadmin', 'usuarios')).toBe('usuarios');
    expect(seccionValida('cliente', 'productos')).toBeNull();
  });
});

describe('estadosPermitidos', () => {
  it('super admin: todos los estados de la tabla', () =>
    expect(estadosPermitidos('superadmin', 'pedidos', 'pagado')).toEqual([
      'pendiente',
      'pagado',
      'entregado',
      'cancelado'
    ]));
  it('vendedor y encargado: solo avanzan los pedidos', () => {
    expect(estadosPermitidos('vendedor', 'pedidos', 'pendiente')).toEqual([
      'pendiente',
      'pagado',
      'entregado'
    ]);
    expect(estadosPermitidos('encargado', 'pedidos', 'pagado')).toEqual(['pagado', 'entregado']);
    expect(estadosPermitidos('vendedor', 'pedidos', 'entregado')).toBeNull();
    expect(estadosPermitidos('vendedor', 'pedidos', 'cancelado')).toBeNull();
  });
  it('comprobantes y quejas: solo el super admin cambia el estado', () => {
    expect(estadosPermitidos('encargado', 'comprobantes', 'pendiente')).toBeNull();
    expect(estadosPermitidos('superadmin', 'comprobantes', 'pendiente')).toEqual([
      'pendiente',
      'aprobado',
      'rechazado'
    ]);
    expect(estadosPermitidos('superadmin', 'reclamos', 'abierto')).toContain('en revisión');
  });
});

describe('filtros por fecha', () => {
  it('usa la hora argentina (UTC-3)', () => {
    expect(inicioDia('2026-12-07')).toBe('2026-12-07T00:00:00-03:00');
    expect(finDia('2026-12-07')).toBe('2026-12-07T23:59:59.999-03:00');
  });
  it('rango invertido', () => {
    expect(rangoInvertido({ desde: '2026-12-10', hasta: '2026-12-01' })).toBe(true);
    expect(rangoInvertido({ desde: '2026-12-01', hasta: '2026-12-01' })).toBe(false);
    expect(rangoInvertido({ desde: '', hasta: '2026-12-01' })).toBe(false);
  });
  it('hayFiltros ignora el historial completo', () => {
    expect(hayFiltros(filtrosVacios())).toBe(false);
    expect(hayFiltros({ ...filtrosVacios(), todo: true })).toBe(false);
    expect(hayFiltros({ ...filtrosVacios(), estado: 'pagado' })).toBe(true);
  });
  // Consulta falsa que registra las llamadas
  const consulta = () => {
    const log = [];
    const q = new Proxy(
      {},
      {
        get:
          (_, m) =>
          (...a) => (log.push([m, ...a]), q)
      }
    );
    return { q, log };
  };
  it('arma la consulta con estado, fechas y límite', () => {
    const { q, log } = consulta();
    filtrar(q, { desde: '2026-12-01', hasta: '2026-12-07', estado: 'pagado', todo: false });
    expect(log).toEqual([
      ['eq', 'estado', 'pagado'],
      ['gte', 'created_at', '2026-12-01T00:00:00-03:00'],
      ['lte', 'created_at', '2026-12-07T23:59:59.999-03:00'],
      ['order', 'created_at', { ascending: false }],
      ['limit', 10]
    ]);
  });
  it('con rango invertido ignora las fechas; con historial pide 500', () => {
    const { q, log } = consulta();
    filtrar(q, { desde: '2026-12-10', hasta: '2026-12-01', estado: '', todo: true });
    expect(log).toEqual([
      ['order', 'created_at', { ascending: false }],
      ['limit', 500]
    ]);
  });
  it('resumen', () => {
    const V = filtrosVacios();
    expect(resumenLista(V, 4, 4, 'pedidos')).toBe('4 pedidos.');
    expect(resumenLista(V, 34, 10, 'pedidos')).toBe('Últimos 10 de 34 pedidos.');
    expect(resumenLista({ ...V, todo: true }, 34, 34, 'pedidos')).toBe(
      'Historial completo: 34 pedidos.'
    );
    expect(resumenLista({ ...V, todo: true }, 600, 500, 'pedidos')).toBe(
      'Historial completo: 500 de 600 pedidos.'
    );
    expect(resumenLista({ ...V, estado: 'pagado' }, 3, 3, 'pedidos')).toBe(
      '3 pedidos con los filtros aplicados.'
    );
  });
});

describe('precios y CSV', () => {
  it('variación porcentual', () => {
    expect(variacion(100, 110)).toBeCloseTo(10);
    expect(variacion(200, 100)).toBeCloseTo(-50);
    expect(variacion(0, 100)).toBeNull();
  });
  it('celda con comillas, comas y saltos de línea', () =>
    expect(celdaCSV('di "hola", ok\nchau')).toBe('"di ""hola"", ok\nchau"'));
  it('null y undefined quedan vacíos', () => expect(celdaCSV(null)).toBe('""'));
  describe('inyección de fórmulas en CSV', () => {
    it.each([
      '=1+1',
      '=HYPERLINK("http://x","clic")',
      '@SUMA(A1)',
      '+cmd|calc',
      '-2+3',
      '\t=1',
      '\r=1',
      "=cmd|' /C calc'!A0"
    ])('«%s» queda como texto (con comilla)', v => {
      expect(textoSeguroCSV(v).startsWith("'")).toBe(true);
      expect(celdaCSV(v).startsWith('"\'')).toBe(true);
    });
    it.each([
      'Juan Pérez',
      '3772 406053',
      '+54 9 3772 406053',
      '(3772) 40-6053',
      '-5',
      '-12,50',
      'a=b',
      'x@y.com',
      '',
      '2026-12-08'
    ])('«%s» no se modifica', v => expect(textoSeguroCSV(v)).toBe(v));
    it('los números no se tocan (aunque sean negativos)', () => {
      expect(textoSeguroCSV(-5)).toBe(-5);
      expect(celdaCSV(-5)).toBe('"-5"');
    });
    it('armarCSV neutraliza las celdas de datos y los encabezados', () => {
      const csv = armarCSV(['=A'], [['=1+1', 'ok']]);
      expect(csv.slice(1)).toBe('"\'=A"\n"\'=1+1","ok"');
    });
  });
  it('CSV con BOM para Excel', () => {
    const csv = armarCSV(
      ['A', 'B'],
      [
        [1, 'x,y'],
        [2, null]
      ]
    );
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1)).toBe('"A","B"\n"1","x,y"\n"2",""');
  });
});
