/** Mensaje dentro de un contenedor (tipo: ok | empty | error). Sin texto no muestra nada. */
export default function Aviso({ tipo = 'ok', children }) {
  return children ? <div className={tipo}>{children}</div> : null;
}
