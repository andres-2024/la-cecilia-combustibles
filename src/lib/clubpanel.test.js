import { describe, expect, it } from 'vitest';
import {
  CAMPOS_CANJE,
  CAMPOS_PRODUCTO,
  datosReglas,
  entero,
  faltaClub,
  faltaControl,
  hayFiltrosConsumo,
  periodoControl,
  periodoValido,
  puntosEstimados,
  reglasConsumo,
  reglasGenerales,
  resumenConsumos,
  slugCodigo,
  socioDe,
  subValida,
  subsVisibles,
  totalesConsumos,
  validarCanjeNuevo,
  validarFila,
  validarProductoNuevo,
  valoresReglas
} from './clubpanel.js';

const puedeDe = rol => nivel =>
  nivel === 'admin'
    ? rol === 'superadmin'
    : nivel === 'staff'
      ? ['encargado', 'superadmin'].includes(rol)
      : true;

describe('subsecciones por rol', () => {
  it('vendedor: cargar y validar voucher', () =>
    expect(subsVisibles(puedeDe('vendedor')).map(s => s[0])).toEqual(['cargar', 'voucher']));
  it('encargado: todo menos reglas', () =>
    expect(subsVisibles(puedeDe('encargado')).map(s => s[0])).toEqual([
      'cargar',
      'voucher',
      'tickets',
      'socios',
      'consumos',
      'control'
    ]));
  it('super admin: las 7', () => expect(subsVisibles(puedeDe('superadmin'))).toHaveLength(7));
  it('si no corresponde al rol, vuelve a "cargar"', () => {
    expect(subValida(puedeDe('vendedor'), 'reglas')).toBe('cargar');
    expect(subValida(puedeDe('superadmin'), 'reglas')).toBe('reglas');
    expect(subValida(puedeDe('vendedor'), 'x')).toBe('cargar');
  });
});

describe('socioDe', () => {
  it('embed como objeto, como lista o ausente', () => {
    expect(
      socioDe({ profiles: { nombre: 'Ana', club_socios: { numero: 'LCC-1', dni: '30' } } })
    ).toEqual({ nombre: 'Ana', numero: 'LCC-1', dni: '30' });
    expect(
      socioDe({
        profiles: { nombre: '', email: 'a@x.com', club_socios: [{ numero: 'LCC-2', dni: '31' }] }
      })
    ).toEqual({ nombre: 'a@x.com', numero: 'LCC-2', dni: '31' });
    expect(socioDe({})).toEqual({ nombre: '—', numero: '', dni: '' });
  });
});

describe('puntos estimados', () => {
  const p = { puntos_por_mil: 2 };
  it('por cada $1.000 completos', () => {
    expect(puntosEstimados(p, 600000)).toBe(1200);
    expect(puntosEstimados(p, 1999)).toBe(2);
    expect(puntosEstimados(p, 999)).toBe(0);
  });
  it('sin monto o sin producto, nada', () => {
    expect(puntosEstimados(p, '')).toBeNull();
    expect(puntosEstimados(p, -5)).toBeNull();
    expect(puntosEstimados(undefined, 5000)).toBeNull();
  });
});

describe('reglasConsumo', () => {
  const hoy = '2026-12-07';
  const val = v =>
    Object.fromEntries(reglasConsumo(v, hoy, 7).map(([k, ok, m]) => [k, ok ? '' : m]));
  it('válido', () =>
    expect(val({ monto: '5000', ticket: '0001-123', fecha: hoy })).toEqual({
      monto: '',
      ticket: '',
      fecha: ''
    }));
  it('monto vacío, cero o excesivo', () => {
    for (const m of ['', '0', '-1', '10000001'])
      expect(val({ monto: m, ticket: 'abc', fecha: hoy }).monto).toBe(
        'Ingresa el monto del ticket.'
      );
  });
  it('ticket muy corto (los espacios no cuentan)', () => {
    expect(val({ monto: '1', ticket: ' a b ', fecha: hoy }).ticket).toBeTruthy();
    expect(val({ monto: '1', ticket: 'a b c', fecha: hoy }).ticket).toBe('');
  });
  it('fecha futura, muy vieja, en el límite y vacía', () => {
    expect(val({ monto: '1', ticket: 'abc', fecha: '2026-12-08' }).fecha).toContain(
      'últimos 7 días'
    );
    expect(val({ monto: '1', ticket: 'abc', fecha: '2026-11-29' }).fecha).toBeTruthy();
    expect(val({ monto: '1', ticket: 'abc', fecha: '2026-11-30' }).fecha).toBe('');
    expect(val({ monto: '1', ticket: 'abc', fecha: '' }).fecha).toBeTruthy();
  });
});

describe('consumos: filtros y totales', () => {
  it('hay filtros', () => {
    expect(hayFiltrosConsumo({ desde: '', hasta: '', estado: '', producto: '' })).toBe(false);
    expect(hayFiltrosConsumo({ desde: '', hasta: '', estado: 'pendiente', producto: '' })).toBe(
      true
    );
  });
  it('solo los acreditados suman', () =>
    expect(
      totalesConsumos([
        { estado: 'acreditado', monto: '1000.5', puntos: 3 },
        { estado: 'anulado', monto: 999, puntos: 9 },
        { estado: 'acreditado', monto: 2000, puntos: 4 }
      ])
    ).toEqual({ monto: 3000.5, puntos: 7 }));
  it('resumen', () => {
    const v = { desde: '', hasta: '', estado: '', producto: '' };
    expect(resumenConsumos({ ...v, todo: false }, 4, 4)).toBe('4 consumo(s)');
    expect(resumenConsumos({ ...v, todo: false }, 25, 10)).toBe('Últimos 10 de 25 consumo(s)');
    expect(resumenConsumos({ ...v, todo: true }, 25, 25)).toBe('Historial: 25 consumo(s)');
    expect(resumenConsumos({ ...v, todo: true }, 600, 500)).toBe(
      'Historial: 500 de 600 consumo(s)'
    );
    expect(resumenConsumos({ ...v, estado: 'pendiente', todo: false }, 2, 2)).toBe(
      '2 consumo(s) con los filtros aplicados'
    );
  });
});

describe('control por persona', () => {
  it('período inicial: 30 días', () =>
    expect(periodoControl('2026-12-07')).toEqual({ desde: '2026-11-07', hasta: '2026-12-07' }));
  it('válido solo si "desde" no es posterior', () => {
    expect(periodoValido({ desde: '2026-01-01', hasta: '2026-01-01' })).toBe(true);
    expect(periodoValido({ desde: '2026-02-01', hasta: '2026-01-01' })).toBe(false);
    expect(periodoValido({ desde: '', hasta: '2026-01-01' })).toBe(false);
  });
});

describe('entero y slug', () => {
  it('entero', () => {
    expect(entero('5', 1, 10)).toBe(true);
    expect(entero('5.5', 1, 10)).toBe(false);
    expect(entero('', 0, 10)).toBe(false);
    expect(entero('11', 1, 10)).toBe(false);
    expect(entero('0', 0, 10)).toBe(true);
    expect(entero(null, 0, 10)).toBe(false);
  });
  it('código de producto', () => {
    expect(slugCodigo('Nafta Súper Premium!')).toBe('nafta_super_premium');
    expect(slugCodigo('  GNC ')).toBe('gnc');
    expect(slugCodigo('a'.repeat(50))).toHaveLength(30);
    expect(slugCodigo('!!!')).toBe('');
  });
});

describe('reglas generales', () => {
  const cfg = {
    puntos_bienvenida: 20,
    meses_vencimiento: 12,
    dias_voucher: 30,
    dias_ticket: 7,
    voucher_bienvenida_pct: null,
    dias_voucher_bienvenida: null
  };
  it('valores iniciales: sin voucher de bienvenida usa 20 % y 30 días; sin campañas no los incluye', () => {
    const v = valoresReglas(cfg);
    expect(v.voucher_bienvenida_pct).toBe('20');
    expect(v.dias_voucher_bienvenida).toBe('30');
    expect(v.puntos_perfil).toBeUndefined();
  });
  it('con campañas (06) incluye sus campos', () =>
    expect(
      valoresReglas({
        ...cfg,
        voucher_cumple_pct: 15,
        puntos_perfil: 20,
        meses_aceite: 6,
        dias_voucher_cumple: 30,
        voucher_aceite_pct: 10,
        dias_voucher_aceite: 30
      }).meses_aceite
    ).toBe('6'));
  it('validación con sus mensajes', () => {
    const v = { ...valoresReglas(cfg), meses_vencimiento: '40', dias_ticket: '' };
    const e = Object.fromEntries(reglasGenerales(v, cfg).map(([k, ok, m]) => [k, ok ? '' : m]));
    expect(e.meses_vencimiento).toBe('Entre 1 y 36 meses.');
    expect(e.dias_ticket).toBe('Entre 1 y 365 días.');
    expect(e.puntos_bienvenida).toBe('');
  });
  it('datos a guardar: números y fecha de actualización', () => {
    const d = datosReglas(valoresReglas(cfg), cfg, new Date('2026-12-07T10:00:00Z'));
    expect(d.puntos_bienvenida).toBe(20);
    expect(d.voucher_bienvenida_pct).toBe(20);
    expect(d.updated_at).toBe('2026-12-07T10:00:00.000Z');
    expect(d.puntos_perfil).toBeUndefined();
  });
});

describe('filas editables y altas', () => {
  it('producto válido, con texto recortado y activo booleano', () =>
    expect(
      validarFila(CAMPOS_PRODUCTO, { nombre: ' GNC ', puntos_por_mil: '3', activo: 1 })
    ).toEqual({ datos: { nombre: 'GNC', puntos_por_mil: 3, activo: true } }));
  it('número fuera de rango señala el campo', () =>
    expect(
      validarFila(CAMPOS_PRODUCTO, { nombre: 'GNC', puntos_por_mil: '101', activo: true })
    ).toEqual({ campo: 'puntos_por_mil', error: 'Revisa el valor (entre 0 y 100).' }));
  it('texto muy corto', () =>
    expect(
      validarFila(CAMPOS_CANJE, {
        nombre: 'a',
        puntos: '10',
        porcentaje: '5',
        condicion: 'xx',
        activo: false
      }).campo
    ).toBe('nombre'));
  it('canje válido', () =>
    expect(
      validarFila(CAMPOS_CANJE, {
        nombre: 'Canje',
        puntos: '1500',
        porcentaje: '15',
        condicion: 'Una compra',
        activo: false
      }).datos
    ).toEqual({
      nombre: 'Canje',
      puntos: 1500,
      porcentaje: 15,
      condicion: 'Una compra',
      activo: false
    }));
  it('alta de producto', () => {
    expect(
      validarProductoNuevo({ nombre: 'Nafta Súper', seccion: 'playa', puntos_por_mil: '2' }, 3)
        .datos
    ).toEqual({
      codigo: 'nafta_super',
      nombre: 'Nafta Súper',
      seccion: 'playa',
      puntos_por_mil: 2,
      orden: 4
    });
    expect(
      validarProductoNuevo({ nombre: '!', seccion: 'playa', puntos_por_mil: '2' }, 3).error
    ).toBe('Escribe el nombre del producto.');
    expect(
      validarProductoNuevo({ nombre: 'GNC', seccion: 'playa', puntos_por_mil: '200' }, 3).error
    ).toContain('entre 0 y 100');
  });
  it('alta de canje', () => {
    expect(
      validarCanjeNuevo({ nombre: 'Canje', puntos: '1500', porcentaje: '15' }, 2).datos.orden
    ).toBe(3);
    expect(validarCanjeNuevo({ nombre: 'x', puntos: '1500', porcentaje: '15' }, 2).error).toBe(
      'Escribe el nombre del canje.'
    );
    expect(validarCanjeNuevo({ nombre: 'Canje', puntos: '0', porcentaje: '15' }, 2).error).toBe(
      'Revisa los puntos y el porcentaje.'
    );
  });
});

describe('migraciones pendientes', () => {
  it('club (04) y control (07)', () => {
    expect(faltaClub({ message: 'relation "club_config" does not exist' })).toBe(true);
    expect(faltaClub({ message: 'otro' })).toBe(false);
    expect(faltaClub(null)).toBe(false);
    expect(faltaControl({ message: 'function control_personal does not exist' })).toBe(true);
    expect(faltaControl({ message: 'x' })).toBe(false);
  });
});
