import { describe, expect, it } from 'vitest';
import { faltaMigracionEliminar, resumenEliminar, sePuedeEliminar } from './clientes.js';
import { LISTO, PREGUNTA } from './mensajes.js';

const ana = {
  user_id: 'a1',
  rol: 'cliente',
  nombre: 'Ana',
  email: 'ana@x.com',
  numero: 'LCC-000002',
  saldo: 1230,
  dni: '30111222',
  pedidos: 3
};

describe('eliminar clientes (panel)', () => {
  it('solo el super admin, solo clientes y nunca la propia cuenta', () => {
    expect(sePuedeEliminar(ana, true, 'yo')).toBe(true);
    expect(sePuedeEliminar(ana, false, 'yo')).toBe(false);
    expect(sePuedeEliminar({ ...ana, rol: 'superadmin' }, true, 'yo')).toBe(false);
    expect(sePuedeEliminar({ ...ana, rol: 'vendedor' }, true, 'yo')).toBe(false);
    expect(sePuedeEliminar(ana, true, 'a1')).toBe(false);
    expect(sePuedeEliminar(null, true, 'yo')).toBe(false);
  });
  it('la pregunta muestra quién es y lo que se borra', () => {
    expect(resumenEliminar(ana)).toEqual([
      ['Correo', 'ana@x.com'],
      ['Club', 'LCC-000002 · 1.230 pts'],
      ['DNI', '30111222'],
      ['Pedidos', '3']
    ]);
    expect(resumenEliminar({ user_id: 'b', rol: 'cliente' })).toEqual([
      ['Correo', 'Sin correo'],
      ['Club', 'No es socio'],
      ['DNI', 'Sin completar'],
      ['Pedidos', 'Ninguno']
    ]);
    const p = PREGUNTA.eliminarCliente('Ana Paz', []);
    expect(p.titulo).toBe('¿Eliminar a Ana Paz?');
    expect(p.tono).toBe('peligro');
    expect(p.alerta).toMatch(/No se puede deshacer/);
    expect(LISTO.eliminarCliente('Ana Paz').texto).toMatch(/Ana Paz.*eliminaron correctamente/);
  });
  it('reconoce cuando falta la migración 21', () => {
    expect(
      faltaMigracionEliminar({
        message: 'Could not find the function public.eliminar_cliente(p_id) in the schema cache'
      })
    ).toBe(true);
    expect(
      faltaMigracionEliminar({ message: 'Solo el super admin puede eliminar clientes.' })
    ).toBe(false);
  });
});
