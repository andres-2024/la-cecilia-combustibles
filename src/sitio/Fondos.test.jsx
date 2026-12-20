// Foto de fondo del Mini-Mercado y la Playa: se elige en el panel y llega con el catálogo.
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { armarDatos, valoresIniciales } from '../lib/catalogo.js';
import { DEMO } from '../lib/demo.js';

vi.mock('../lib/supabase.js', () => ({
  sb: null,
  CFG_OK: false,
  AUTH_URL: {},
  urlImagen: (bucket, nombre) => (nombre ? `https://fotos/${bucket}/${nombre}` : '')
}));
const { default: App } = await import('./App.jsx');
const $ = s => document.querySelector(s);

const abrir = async fondos => {
  DEMO.fondos = fondos;
  render(<App />);
  await waitFor(() => expect($('#mg .card')).toBeTruthy());
};
beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('foto de fondo de las secciones', () => {
  it('cada sección muestra la suya, con su intensidad', async () => {
    await abrir([
      { seccion: 'mercado', imagen: 'local-1234.webp', intensidad: 'suave' },
      { seccion: 'playa', imagen: 'playa-1234.webp', intensidad: 'media' }
    ]);
    expect($('#mercado .sec-foto.suave img').src).toBe('https://fotos/fondos/local-1234.webp');
    expect($('#playa .sec-foto.media img').src).toBe('https://fotos/fondos/playa-1234.webp');
    expect($('#mercado')).toHaveClass('con-foto');
    expect($('#mercado .sec-foto')).toHaveAttribute('aria-hidden', 'true');
  });

  it('sin foto (o sin la migración) la sección queda como siempre', async () => {
    await abrir([{ seccion: 'mercado', imagen: null, intensidad: 'suave' }]);
    expect($('.sec-foto')).toBeNull();
    expect($('#mercado')).not.toHaveClass('con-foto');
  });

  it('no aparece en los resultados del buscador', async () => {
    await abrir([{ seccion: 'mercado', imagen: 'local-1234.webp', intensidad: 'suave' }]);
    fireEvent.change($('#q'), { target: { value: 'hielo' } });
    await act(() => new Promise(r => setTimeout(r, 300)));
    expect($('#mg .card')).toBeTruthy();
    expect($('.sec-foto')).toBeNull();
  });

  it('el formulario del panel guarda intensidad y visibilidad', () => {
    const v = valoresIniciales('fondos', { intensidad: 'fuerte', activo: true, imagen: null });
    expect(armarDatos('fondos', v).datos).toEqual({ intensidad: 'fuerte', activo: true });
  });
});
