import { describe, expect, it } from 'vitest';
import {
  buscarOpcion,
  claveNav,
  filtrarMenu,
  leerNav,
  menuDe,
  migas,
  navValida,
  opcionesDe,
  totalGrupo
} from './menu.js';
import { SECCIONES } from './panel.js';

const grupos = rol => menuDe(rol).map(g => g.id);

describe('menú lateral del panel', () => {
  it('cada rol ve solo sus grupos', () => {
    expect(grupos('vendedor')).toEqual(['inicio', 'mostrador', 'ventas', 'catalogo']);
    expect(grupos('encargado')).not.toContain('ajustes');
    expect(grupos('superadmin')).toHaveLength(9);
    expect(grupos('cliente')).toEqual([]);
  });
  it('el vendedor no ve opciones de encargado dentro de un grupo', () => {
    const cat = menuDe('vendedor')
      .find(g => g.id === 'catalogo')
      .items.map(i => i.t);
    expect(cat).not.toContain('Productos');
    expect(cat).toContain('Revisar precios');
    expect(
      menuDe('encargado')
        .find(g => g.id === 'ventas')
        .items.map(i => i.t)
    ).not.toContain('Datos de pago');
  });
  it('ninguna sección del panel queda fuera del menú', () => {
    const enMenu = new Set(opcionesDe('superadmin').map(o => o.sec));
    for (const [id] of SECCIONES) expect(enMenu.has(id)).toBe(true);
  });
  it('dirección: lee y escribe «#club/cargar»', () => {
    expect(leerNav('#club/cargar')).toEqual({ sec: 'club', sub: 'cargar' });
    expect(leerNav('#pedidos')).toEqual({ sec: 'pedidos' });
    expect(leerNav('')).toBeNull();
    expect(claveNav({ sec: 'club', sub: 'cargar' })).toBe('club/cargar');
  });
  it('una dirección que el rol no puede ver lleva a Inicio', () => {
    expect(navValida('vendedor', { sec: 'usuarios' })).toEqual({ sec: 'inicio' });
    expect(navValida('vendedor', { sec: 'club', sub: 'reglas' })).toEqual({ sec: 'inicio' });
    expect(navValida('superadmin', { sec: 'club', sub: 'reglas' })).toEqual({
      sec: 'club',
      sub: 'reglas'
    });
  });
  it('sin parte, toma la primera que el rol puede ver', () => {
    expect(buscarOpcion('vendedor', { sec: 'club' }).sub).toBe('cargar');
  });
  it('migas: «Ventas › Pedidos»', () => {
    expect(migas('vendedor', { sec: 'pedidos' })).toEqual(['Ventas', 'Pedidos']);
    expect(migas('vendedor', { sec: 'inicio' })).toEqual(['Inicio']);
  });
  it('el grupo cerrado suma sus pendientes', () => {
    const ventas = menuDe('superadmin').find(g => g.id === 'ventas');
    expect(totalGrupo(ventas, { pedidos: 3, comprobantes: 2, tickets: 9 })).toBe(5);
  });
  it('buscador: encuentra por nombre, grupo o palabra clave, sin tildes', () => {
    expect(filtrarMenu('vendedor', 'cambiar precio').map(o => o.t)).toEqual(['Revisar precios']);
    expect(filtrarMenu('superadmin', 'cbu').map(o => o.t)).toEqual(['Datos de pago']);
    expect(filtrarMenu('superadmin', 'campaña').length).toBeGreaterThanOrEqual(3);
    expect(filtrarMenu('vendedor', 'usuarios')).toEqual([]);
    expect(filtrarMenu('vendedor', '  ')).toEqual([]);
  });
});
