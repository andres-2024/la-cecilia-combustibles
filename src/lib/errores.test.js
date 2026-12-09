import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { traducirError } from './errores.js';

let warn, error;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); error = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('traducirError', () => {
  it.each([
    ['Invalid login credentials', 'Correo o contraseña incorrectos.'],
    ['Email not confirmed', 'Confirma tu correo antes de ingresar (revisa tu bandeja de entrada).'],
    ['User already registered', 'Ese correo ya tiene una cuenta. Ingresa con tu contraseña.'],
    ['new row violates row-level security policy', 'No tienes permiso para realizar esta acción.'],
    ['Failed to fetch', 'Sin conexión con el servidor. Revisa tu internet.'],
    ['duplicate key value violates unique constraint', 'Ese registro ya existe.'],
    ['Auth session missing!', 'El enlace venció. Pide uno nuevo desde «¿Olvidaste tu contraseña?».']
  ])('"%s" se traduce', (original, esperado) => {
    expect(traducirError(new Error(original))).toBe(esperado);
  });

  it('los errores conocidos no ensucian la consola (solo un aviso)', () => {
    traducirError(new Error('Invalid login credentials'));
    expect(error).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('muestra tal cual los mensajes propios de la base (código P0001)', () => {
    expect(traducirError({ code: 'P0001', message: 'No hay stock suficiente.' })).toBe('No hay stock suficiente.');
  });

  it('un error desconocido da un mensaje genérico y se registra', () => {
    expect(traducirError(new Error('algo raro'))).toBe('Ocurrió un error. Intenta de nuevo.');
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('null o undefined no registra nada ni falla', () => {
    expect(traducirError(null)).toBe('Ocurrió un error. Intenta de nuevo.');
    expect(traducirError(undefined)).toBe('Ocurrió un error. Intenta de nuevo.');
    expect(error).not.toHaveBeenCalled();
  });

  it('acepta un texto suelto en lugar de un objeto de error', () => {
    expect(traducirError('Failed to fetch')).toBe('Sin conexión con el servidor. Revisa tu internet.');
  });
});
