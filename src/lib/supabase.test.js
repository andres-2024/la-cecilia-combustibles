import { beforeEach, describe, expect, it, vi } from 'vitest';

// Se reemplaza la librería de Supabase por una versión simulada: así se prueba sin internet.
const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signOut } }) }));
vi.mock('./config.js', () => ({ CFG: { url: 'http://x', anonKey: 'x' }, CFG_OK: true }));
const { cerrarSesionSegura } = await import('./supabase.js');

describe('cerrarSesionSegura', () => {
  beforeEach(() => signOut.mockReset());

  it('con conexión cierra la sesión una sola vez', async () => {
    signOut.mockResolvedValue({ error: null });
    await cerrarSesionSegura();
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('sin conexión, borra la sesión de este equipo', async () => {
    signOut.mockResolvedValueOnce({ error: new Error('Failed to fetch') });
    signOut.mockResolvedValueOnce({ error: null });
    await cerrarSesionSegura();
    expect(signOut).toHaveBeenLastCalledWith({ scope: 'local' });
  });
});
