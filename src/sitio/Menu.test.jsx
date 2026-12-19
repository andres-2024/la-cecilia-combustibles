// Menú ☰ y accesos de la portada, con el sitio completo en modo demo (sin Supabase).
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({
  sb: null,
  CFG_OK: false,
  AUTH_URL: {},
  urlImagen: () => ''
}));
const { default: App } = await import('./App.jsx');

const $ = s => document.querySelector(s);
const abierto = () => $('#menu').classList.contains('open');

beforeEach(async () => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  render(<App />);
  await waitFor(() => expect($('#mg .card')).toBeTruthy());
});

describe('menú ☰', () => {
  it('se abre con el botón y se cierra con ✕, con Esc y tocando afuera', () => {
    const cerrar = [
      () => fireEvent.click($('#menuCerrar')),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => fireEvent.click($('#ov'))
    ];
    for (const f of cerrar) {
      fireEvent.click($('#burger'));
      expect(abierto()).toBe(true);
      expect($('#burger')).toHaveAttribute('aria-expanded', 'true');
      f();
      expect(abierto()).toBe(false);
      expect($('#burger')).toHaveAttribute('aria-expanded', 'false');
      expect($('#burger')).toHaveFocus();
    }
  });

  it('al elegir una sección se cierra', () => {
    fireEvent.click($('#burger'));
    fireEvent.click($('#menu a[href="#playa"]'));
    expect(abierto()).toBe(false);
  });

  it('abre el libro de quejas', () => {
    fireEvent.click($('#burger'));
    fireEvent.click($('#menu [data-libro]'));
    expect(abierto()).toBe(false);
    expect($('#libroD')).toHaveAttribute('open');
  });
});

describe('accesos de la portada', () => {
  it('incluyen el libro de quejas, que se abre directo', () => {
    const side = within($('.side'));
    expect(side.getAllByRole('link')).toHaveLength(4);
    fireEvent.click(side.getByRole('button', { name: /Libro de quejas/ }));
    expect($('#libroD')).toHaveAttribute('open');
  });

  it('todos los enlaces del menú y de la portada llevan a una sección que existe', () => {
    for (const a of document.querySelectorAll('#menu a[href^="#"], .side a'))
      expect($(a.getAttribute('href'))).toBeTruthy();
  });
});
