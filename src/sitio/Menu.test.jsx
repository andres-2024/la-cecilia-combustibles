// Menú del sitio (módulo debajo del encabezado), con el sitio completo en modo demo (sin Supabase).
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({
  sb: null,
  CFG_OK: false,
  AUTH_URL: {},
  urlImagen: () => ''
}));
const { default: App } = await import('./App.jsx');

const $ = s => document.querySelector(s);
const tiene = c => $('#menu').classList.contains(c);
const bajarA = async y => {
  window.scrollY = y;
  fireEvent.scroll(window);
  await act(() => new Promise(r => setTimeout(r, 40)));
};

beforeEach(async () => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = vi.fn();
  window.scrollY = 0;
  Element.prototype.scrollIntoView = vi.fn();
  render(<App />);
  await waitFor(() => expect($('#mg .card')).toBeTruthy());
});

describe('menú del sitio', () => {
  it('arriba se ve desplegado; al bajar se minimiza y al volver se despliega', async () => {
    expect(tiene('mini')).toBe(false);
    expect($('#menuLista')).not.toHaveAttribute('inert');
    expect($('#burger')).toHaveAttribute('inert');
    await bajarA(600);
    expect(tiene('mini')).toBe(true);
    expect($('#menuLista')).toHaveAttribute('inert');
    expect($('#burger')).not.toHaveAttribute('inert');
    await bajarA(0);
    expect(tiene('mini')).toBe(false);
  });

  it('el botón ☰ lo abre y se cierra con el botón, con Esc, tocando afuera y al seguir bajando', async () => {
    await bajarA(600);
    const cerrar = [
      () => fireEvent.click($('#burger')),
      () => fireEvent.keyDown(document, { key: 'Escape' }),
      () => fireEvent.click($('#ov')),
      () => bajarA(900)
    ];
    for (const f of cerrar) {
      fireEvent.click($('#burger'));
      expect(tiene('abierto')).toBe(true);
      expect($('#burger')).toHaveAttribute('aria-expanded', 'true');
      expect($('#menuLista')).not.toHaveAttribute('inert');
      await f();
      expect(tiene('abierto')).toBe(false);
      expect($('#burger')).toHaveAttribute('aria-expanded', 'false');
      expect($('#burger')).toHaveFocus();
    }
  });

  it('abre el libro de quejas, desplegado o desde el botón ☰', async () => {
    fireEvent.click($('#menu [data-libro]'));
    expect($('#libroD')).toHaveAttribute('open');
    fireEvent.click($('#libroD [data-close], #libroD .x'));
    await bajarA(600);
    fireEvent.click($('#burger'));
    fireEvent.click($('#menu [data-libro]'));
    expect(tiene('abierto')).toBe(false);
    expect($('#libroD')).toHaveAttribute('open');
  });

  it('cada opción lleva a una sección que existe y al elegirla se cierra', async () => {
    const enlaces = [...document.querySelectorAll('#menu a')];
    expect(enlaces).toHaveLength(5);
    for (const a of enlaces) expect($(a.getAttribute('href'))).toBeTruthy();
    await bajarA(600);
    fireEvent.click($('#burger'));
    fireEvent.click(enlaces[1]);
    expect(tiene('abierto')).toBe(false);
  });

  it('marca la sección que se está leyendo', async () => {
    const tope = {
      mercado: -900,
      playa: 50,
      promos: 1500,
      club: 2500,
      nosotros: 3500,
      libro: 4000
    };
    for (const [id, top] of Object.entries(tope))
      document.getElementById(id).getBoundingClientRect = () => ({ top });
    await bajarA(600);
    expect($('[aria-current="location"]')).toHaveTextContent('Playa de combustibles');
    expect($('#burger')).toHaveTextContent('Playa de combustibles');
  });
});
