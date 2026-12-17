import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ConfirmarProvider, useConfirmar } from './Confirmar.jsx';

let resultado;
function Disparador({ opciones }) {
  const confirmar = useConfirmar();
  return (
    <button
      onClick={async () => {
        resultado = 'pendiente';
        resultado = await confirmar(opciones);
      }}
    >
      abrir
    </button>
  );
}
const montar = opciones =>
  render(
    <ConfirmarProvider>
      <Disparador opciones={opciones} />
    </ConfirmarProvider>
  );

describe('useConfirmar', () => {
  it('Aceptar resuelve true', async () => {
    montar({
      titulo: '¿Borrar?',
      texto: 'No se puede deshacer',
      aceptar: 'Sí, borrar',
      tono: 'peligro'
    });
    fireEvent.click(screen.getByText('abrir'));
    expect(await screen.findByText('¿Borrar?')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Sí, borrar'));
    await waitFor(() => expect(resultado).toBe(true));
  });

  it('Cancelar resuelve false', async () => {
    montar({ titulo: '¿Seguro?' });
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(await screen.findByText('Cancelar'));
    await waitFor(() => expect(resultado).toBe(false));
  });

  it('la tecla Esc / cierre del diálogo cancela', async () => {
    montar({ titulo: '¿Seguro?' });
    fireEvent.click(screen.getByText('abrir'));
    await screen.findByText('¿Seguro?');
    act(() => document.querySelector('dialog').close());
    await waitFor(() => expect(resultado).toBe(false));
  });

  it('en tono peligro el foco queda en Cancelar (evita borrar sin querer)', async () => {
    montar({ titulo: '¿Borrar?', tono: 'peligro' });
    fireEvent.click(screen.getByText('abrir'));
    await screen.findByText('¿Borrar?');
    expect(screen.getByText('Cancelar')).toHaveFocus();
  });

  it('con motivo obligatorio exige texto y devuelve lo escrito', async () => {
    montar({ titulo: 'Rechazar', motivo: { etiqueta: 'Motivo', requerido: true } });
    fireEvent.click(screen.getByText('abrir'));
    await screen.findByText('Rechazar');
    fireEvent.click(screen.getByText('Aceptar'));
    expect(screen.getByText(/Escribe el motivo/)).toBeInTheDocument();
    expect(resultado).toBe('pendiente');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Monto incorrecto ' } });
    fireEvent.click(screen.getByText('Aceptar'));
    await waitFor(() => expect(resultado).toBe('Monto incorrecto'));
  });

  it('con motivo, cancelar devuelve null', async () => {
    montar({ titulo: 'Rechazar', motivo: { requerido: true } });
    fireEvent.click(screen.getByText('abrir'));
    fireEvent.click(await screen.findByText('Cancelar'));
    await waitFor(() => expect(resultado).toBeNull());
  });
});
