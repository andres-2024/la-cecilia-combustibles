import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const club = { fiesta: null, cerrarFiesta: vi.fn(), abrirClub: vi.fn() };
vi.mock('../contextos/Club.jsx', () => ({ useClub: () => club }));
vi.mock('../contextos/Auth.jsx', () => ({ useAuth: () => ({ perfil: { nombre: 'Ana Paz' } }) }));
const { default: FiestaPuntos } = await import('./FiestaPuntos.jsx');

const FIESTA = {
  desde: 1,
  puntos: 12,
  antes: 490,
  saldo: 502,
  motivo: 'consumo',
  detalle: [
    { id: 2, texto: 'Nafta Súper · ticket 0001-9', dia: '2026-12-06', monto: 12500, pts: 12 }
  ],
  objetivos: [{ id: 1, nombre: 'Voucher 5%', puntos: 500 }],
  proximo: null
};
beforeEach(() => {
  vi.clearAllMocks();
  window.matchMedia = () => ({ matches: true }); // sin animaciones
  HTMLCanvasElement.prototype.getContext = () => null;
});

describe('festejo por puntos nuevos', () => {
  it('no aparece si no hay puntos nuevos', () => {
    club.fiesta = null;
    render(<FiestaPuntos />);
    expect(document.querySelector('#fiestaD')).not.toHaveAttribute('open');
  });
  it('muestra los puntos con su detalle y lleva a comprobarlos', () => {
    club.fiesta = FIESTA;
    render(<FiestaPuntos />);
    expect(screen.getByText('¡Felicitaciones, Ana!')).toBeInTheDocument();
    expect(screen.getByText('+12', { selector: '.fi-puntos span' })).toBeInTheDocument();
    expect(document.querySelector('.fi-saldo')).toHaveTextContent('Tenías490→Ahora tienes502');
    expect(document.querySelector('.fi-det')).toHaveTextContent(
      'Nafta Súper · ticket 0001-906/12/2026 · $12.500+12'
    );
    fireEvent.click(screen.getByText('Ver mis puntos'));
    expect(club.cerrarFiesta).toHaveBeenCalled();
    expect(club.abrirClub).toHaveBeenCalledWith('historial');
  });
  it('al llegar a un objetivo invita a canjear', () => {
    club.fiesta = FIESTA;
    render(<FiestaPuntos />);
    expect(document.querySelector('.fi-meta')).toHaveTextContent('Ya puedes canjear tu Voucher 5%');
    fireEvent.click(screen.getByText('Canjear ahora'));
    expect(club.abrirClub).toHaveBeenCalledWith('objetivos');
  });
  it('el mensaje de WhatsApp lleva el detalle para revisarlo', () => {
    club.fiesta = FIESTA;
    render(<FiestaPuntos />);
    const url = decodeURIComponent(screen.getByText('Escríbenos y lo revisamos').href);
    expect(url).toContain('ticket 0001-9 (+12)');
    expect(url).toContain('502 puntos');
  });
});
