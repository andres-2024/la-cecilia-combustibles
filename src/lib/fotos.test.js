import { beforeEach, describe, expect, it, vi } from 'vitest';

// Supabase de mentira: guarda con qué se lo llamó y contesta lo que cada prueba necesita.
const bucket = vi.hoisted(() => ({ createSignedUrls: vi.fn(), upload: vi.fn(), remove: vi.fn() }));
const from = vi.hoisted(() => vi.fn(() => bucket));
vi.mock('./supabase.js', () => ({ sb: { storage: { from } } }));

import { enlacesFotos, quitarFoto, rutaFoto, subirFoto } from './fotos.js';

beforeEach(() => vi.clearAllMocks());

describe('fotos de los clientes', () => {
  it('pide los enlaces juntos y devuelve solo a quienes tienen foto', async () => {
    bucket.createSignedUrls.mockResolvedValue({
      data: [
        { path: 'ana/foto', signedUrl: 'https://x/ana?token=1', error: null },
        { path: null, signedUrl: null, error: 'no existe' }
      ],
      error: null
    });
    expect(await enlacesFotos(['ana', 'beto'])).toEqual({ ana: 'https://x/ana?token=1' });
    expect(from).toHaveBeenCalledWith('avatares');
    expect(bucket.createSignedUrls).toHaveBeenCalledTimes(1);
    expect(bucket.createSignedUrls.mock.calls[0][0]).toEqual(['ana/foto', 'beto/foto']);
  });
  it('sin personas no consulta nada', async () => {
    expect(await enlacesFotos([])).toEqual({});
    expect(bucket.createSignedUrls).not.toHaveBeenCalled();
  });
  it('la foto nueva reemplaza a la anterior (mismo nombre)', async () => {
    bucket.upload.mockResolvedValue({ error: null });
    const blob = { type: 'image/webp' };
    await subirFoto('ana', blob);
    expect(bucket.upload).toHaveBeenCalledWith(rutaFoto('ana'), blob, {
      contentType: 'image/webp',
      upsert: true
    });
  });
  it('si Supabase rechaza la operación, avisa con un error', async () => {
    const error = new Error('new row violates row-level security policy');
    bucket.upload.mockResolvedValue({ error });
    bucket.remove.mockResolvedValue({ error });
    bucket.createSignedUrls.mockResolvedValue({ data: null, error });
    await expect(subirFoto('beto', { type: 'image/webp' })).rejects.toBe(error);
    await expect(quitarFoto('beto')).rejects.toBe(error);
    await expect(enlacesFotos(['beto'])).rejects.toBe(error);
  });
});
