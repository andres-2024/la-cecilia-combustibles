// Buscador de punta a punta: el sitio completo, en modo demo (sin Supabase).
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({
  sb: null,
  CFG_OK: false,
  AUTH_URL: {},
  urlImagen: () => ''
}));
const { default: App } = await import('./App.jsx');

const $ = s => document.querySelector(s);
const visible = s => !!$(s) && !$(s).closest('[hidden]');
const escribir = async texto => {
  fireEvent.change($('#q'), { target: { value: texto } });
  await act(() => new Promise(r => setTimeout(r, 300)));
};

beforeEach(async () => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  history.replaceState(null, '', '/');
  render(<App />);
  await waitFor(() => expect($('#mg .card')).toBeTruthy());
});

describe('buscador de toda la página', () => {
  it('muestra los productos de la Playa y oculta la sección sin resultados', async () => {
    await escribir('acei');
    expect(visible('#playa')).toBe(true);
    expect(document.querySelectorAll('#pg .card').length).toBeGreaterThan(3);
    expect(visible('#mercado')).toBe(false);
    expect(visible('#car')).toBe(false);
    expect($('#pg mark')).toHaveTextContent(/^acei$/i);
    expect($('[data-res^="promo-"]')).toHaveTextContent('Cambio de aceite');
  });

  it('con una sola letra, o al borrar, se ve la página completa', async () => {
    await escribir('a');
    expect($('#resultados')).toBeNull();
    await escribir('hielo');
    expect($('#resultados')).toBeTruthy();
    fireEvent.click($('[data-salir-busqueda]'));
    expect($('#resultados')).toBeNull();
    expect($('#q')).toHaveValue('');
    for (const s of ['#mercado', '#playa', '#promos', '#club', '#nosotros', '#car'])
      expect(visible(s)).toBe(true);
  });

  it('un resultado que lleva a una sección termina la búsqueda y va hasta ahí', async () => {
    await escribir('historia');
    fireEvent.click($('[data-res="nosotros-0"]'));
    expect($('#resultados')).toBeNull();
    expect(Element.prototype.scrollIntoView.mock.contexts.at(-1).id).toBe('nosotros');
    expect(location.hash).toBe('#nosotros');
  });

  it('un servicio se abre desde los resultados', async () => {
    await escribir('quejas');
    fireEvent.click($('[data-res="acc-libro"]'));
    expect($('#libroD')).toHaveAttribute('open');
  });

  it('los filtros puestos antes no esconden resultados', async () => {
    fireEvent.click($('#chips [data-cat="Hielos"]'));
    expect(document.querySelectorAll('#mg .card')).toHaveLength(2);
    await escribir('gaseosa');
    expect($('#mg')).toHaveTextContent('Gaseosa cola');
  });

  it('avisa cuando las coincidencias son parciales y cuando no hay nada', async () => {
    await escribir('aceite toyota');
    expect($('.res-total')).toHaveTextContent('coincidencias parciales');
    await escribir('zzzz');
    expect($('.res-total')).toHaveTextContent('No encontramos nada');
    expect(screen.getByText('Consúltanos por WhatsApp').href).toContain('zzzz');
  });

  it('Enter busca en el momento', () => {
    fireEvent.change($('#q'), { target: { value: 'ypf' } });
    fireEvent.keyDown($('#q'), { key: 'Enter' });
    expect($('#resultados')).toBeTruthy();
  });
});
