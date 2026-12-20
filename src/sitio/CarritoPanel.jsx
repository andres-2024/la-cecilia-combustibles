/*
 * PANEL LATERAL DEL CARRITO.
 * Al finalizar, se envía a la base solo qué productos y cuántos: los precios y el total los
 * pone la función crear_pedido, así nadie puede modificarlos desde el navegador.
 */
import { useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useCarrito } from '../contextos/Carrito.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useUI } from '../contextos/UI.jsx';
import { sb, urlImagen } from '../lib/supabase.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { money } from '../lib/utils.js';

/** Carrito lateral: lista de productos, total y "Finalizar pedido". */
export default function CarritoPanel() {
  const { user, abrirLogin } = useAuth();
  const carrito = useCarrito();
  const {
    panel,
    abrirPanel,
    cerrarPanel,
    msgCarrito: msg,
    setMsgCarrito: setMsg,
    abrirComprobante
  } = useUI();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const abierto = panel === 'carrito';
  // Copia del carrito actual: "seguirPedido" se ejecuta más tarde, después de ingresar.
  const ultimo = useRef(carrito);
  ultimo.current = carrito;
  // Botón "Finalizar pedido", para darle el foco.
  const botonRef = useRef(null);

  // Si el cliente ingresó desde el carrito, se le indica que ya puede terminar el pedido.
  const seguirPedido = () => {
    if (!ultimo.current.items.length) return;
    abrirPanel('carrito');
    setMsg({
      tipo: 'ok',
      texto: '¡Listo, ya ingresaste! Revisa tu pedido y toca «Finalizar pedido».'
    });
    setTimeout(() => botonRef.current?.focus(), 0);
  };

  // Resta una unidad. Si era la última, el producto sale del pedido: se pregunta antes.
  const quitar = async ({ id, p, q }) => {
    if (q > 1) return carrito.quitarUno(id);
    if (!(await confirmar(PREGUNTA.quitarDelCarrito(p.nombre)))) return;
    carrito.quitarUno(id);
    toast(LISTO.quitarDelCarrito(p.nombre));
  };

  // Finaliza el pedido: revisa que haya productos y sesión, lo envía y muestra el número.
  const finalizar = async () => {
    const items = carrito.items.map(({ id, q }) => ({ producto_id: Number(id), cantidad: q }));
    if (!items.length) return setMsg({ tipo: 'empty', texto: 'Agrega al menos un producto.' });
    if ((!sb || user) && !(await confirmar(PREGUNTA.pedido(carrito.items, carrito.total)))) return;
    if (!sb) {
      carrito.vaciar();
      return setMsg({
        tipo: 'ok',
        texto: 'Pedido recibido (modo demo). Lo retiras en el local y pagas allí.'
      });
    }
    if (!user) {
      setMsg({ tipo: 'empty', texto: 'Ingresa a tu cuenta para finalizar el pedido.' });
      return abrirLogin('Ingresa o crea tu cuenta para finalizar el pedido.', 'in', seguirPedido);
    }
    setEnviando(true);
    const { data, error } = await sb.rpc('crear_pedido', { p_items: items });
    setEnviando(false);
    if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
    carrito.vaciar();
    toast(LISTO.pedido(data.id));
    setMsg({
      tipo: 'ok',
      texto: (
        <>
          Pedido <b>N° {data.id}</b> registrado por <b>{money(data.total)}</b>. Retíralo en el
          local. Si ya pagaste por transferencia, envía el comprobante:{' '}
          <button
            type="button"
            className="btn p"
            style={{ marginTop: 8 }}
            data-comp={data.id}
            data-monto={data.total}
            onClick={() => {
              cerrarPanel();
              abrirComprobante(data.id, data.total);
            }}
          >
            Enviar comprobante
          </button>
        </>
      )
    });
  };

  return (
    <aside
      id="drawer"
      aria-label="Carrito"
      className={abierto ? 'open' : ''}
      inert={abierto ? undefined : ''}
    >
      <div className="row" style={{ margin: '0 0 10px' }}>
        <h3 style={{ margin: 0 }}>Tu carrito</h3>
        <button
          type="button"
          className="btn"
          id="cClose"
          onClick={() => {
            cerrarPanel();
            document.getElementById('cartBtn')?.focus();
          }}
        >
          Cerrar
        </button>
      </div>
      <div id="cl">
        {carrito.items.length ? (
          carrito.items.map(({ id, p, q }) => {
            const foto = urlImagen('productos', p.imagen);
            return (
              <div className="ci" key={id}>
                <span className="t" aria-hidden="true">
                  {foto ? <img src={foto} alt="" /> : p.emoji}
                </span>
                <div>
                  {p.nombre}
                  <br />
                  <b>{money(p.precio * q)}</b>
                </div>
                <span className="q">
                  <button
                    type="button"
                    data-m={id}
                    aria-label={`Quitar uno de ${p.nombre}`}
                    onClick={() => quitar({ id, p, q })}
                  >
                    −
                  </button>{' '}
                  {q}{' '}
                  <button
                    type="button"
                    data-p={id}
                    aria-label={`Agregar uno de ${p.nombre}`}
                    onClick={() => carrito.agregar(id)}
                  >
                    +
                  </button>
                </span>
              </div>
            );
          })
        ) : (
          <div className="empty">
            Tu carrito está vacío. Agrega productos desde el Mini-Mercado.
          </div>
        )}
      </div>
      <div className="row">
        <b>Total</b>
        <span className="price" id="tot">
          {money(carrito.total)}
        </span>
      </div>
      <button
        type="button"
        className="btn p"
        id="buy"
        ref={botonRef}
        style={{ marginTop: 12, width: '100%' }}
        disabled={enviando}
        onClick={finalizar}
      >
        {enviando ? 'Enviando…' : 'Finalizar pedido'}
      </button>
      <div id="cMsg" role="status" style={{ marginTop: 8 }}>
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
    </aside>
  );
}
