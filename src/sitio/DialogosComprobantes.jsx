/*
 * COMPROBANTES DE PAGO DEL CLIENTE: ventana para enviar uno y ventana con los ya enviados.
 * El archivo se guarda en Storage (espacio privado, una carpeta por cliente) y sus datos en la
 * tabla "comprobantes". Después el personal lo aprueba o lo rechaza desde el panel.
 */
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import Dialogo from '../componentes/Dialogo.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useCompras } from '../contextos/Compras.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useUI } from '../contextos/UI.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { sb } from '../lib/supabase.js';
import { fecha, money, slug, uuid } from '../lib/utils.js';

// Tipos de archivo aceptados → extensión con la que se guardan.
const TIPOS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf'
};
// Peso máximo. El bucket de Supabase aplica el mismo límite.
const MAX_MB = 5;
// Cómo se muestra cada estado.
const ESTADOS = {
  pendiente: 'Pendiente de revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado'
};

/** Enviar el comprobante de un pago (foto o PDF, máx. 5 MB). */
export function DialogoComprobante() {
  const { user } = useAuth();
  const { comprobante, cerrarComprobante } = useUI();
  return (
    <Dialogo id="cd" aria-labelledby="cdT" abierto={!!comprobante} onCerrar={cerrarComprobante}>
      <h3 id="cdT" style={{ marginTop: 0 }}>
        Enviar comprobante de pago
      </h3>
      {/* Sin "user &&", cerrar la sesión en otra pestaña rompería toda la página. */}
      {comprobante && user && <FormularioComprobante inicial={comprobante} />}
    </Dialogo>
  );
}

/** Formulario de envío. "inicial" trae el pedido y el monto si se abrió desde el carrito. */
function FormularioComprobante({ inicial }) {
  const { recargar: recargarCompras } = useCompras();
  const confirmar = useConfirmar();
  const toast = useToast();
  const { user } = useAuth();
  const f = useFormulario({
    pedido: inicial.pedidoId ? String(inicial.pedidoId) : '',
    monto: inicial.pedidoId ? String(inicial.monto ?? '') : '',
    concepto: ''
  });
  const [pedidos, setPedidos] = useState([]);
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [errArchivo, setErrArchivo] = useState('');
  // Los <input type="file"> no se pueden controlar con estado: se leen a través de una ref.
  const archivo = useRef(null);

  // Pedidos pendientes del cliente, para elegir a cuál corresponde el pago.
  useEffect(() => {
    let vivo = true;
    sb.from('pedidos')
      .select('id,total')
      .eq('user_id', user.id)
      .eq('estado', 'pendiente')
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (error) console.error(error);
        if (vivo) setPedidos(data || []);
      });
    return () => {
      vivo = false;
    };
  }, [user.id]);

  // Al elegir un pedido se completa el monto. Si el monto era el sugerido por el pedido anterior
  // se reemplaza; si lo escribió el cliente, se respeta.
  const elegirPedido = e => {
    const id = e.target.value;
    f.cambiar('pedido', id);
    const p = pedidos.find(x => String(x.id) === id);
    const anterior = pedidos.find(x => String(x.id) === f.v.pedido);
    const eraSugerido = !!anterior && Number(f.v.monto) === Number(anterior.total);
    if (p && (!f.v.monto || eraSugerido)) f.cambiar('monto', String(p.total));
  };

  // Envía en dos pasos: primero sube el archivo y después guarda el registro en la tabla.
  const enviar = async e => {
    e.preventDefault();
    const file = archivo.current.files[0];
    const monto = Number(f.v.monto);
    const err = !file
      ? 'Adjunta la foto o el PDF del comprobante.'
      : !TIPOS[file.type]
        ? 'Solo se aceptan fotos JPG, PNG, WEBP o archivos PDF.'
        : file.size > MAX_MB * 1048576
          ? `El archivo supera los ${MAX_MB} MB.`
          : '';
    const ok = f.validar([['monto', monto > 0, 'Ingresa el monto pagado.']]);
    setErrArchivo(err);
    if (!ok || err) {
      if (ok && err) archivo.current.focus();
      return;
    }

    if (!(await confirmar(PREGUNTA.comprobante({ monto, pedido: f.v.pedido, archivo: file.name }))))
      return;
    setEnviando(true);
    setMsg(null);
    const path = `${user.id}/${uuid()}.${TIPOS[file.type]}`;
    const up = await sb.storage
      .from('comprobantes')
      .upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) {
      setEnviando(false);
      return setMsg({ tipo: 'error', texto: traducirError(up.error) });
    }
    const ins = await sb.from('comprobantes').insert({
      pedido_id: f.v.pedido ? Number(f.v.pedido) : null,
      monto,
      concepto: f.v.concepto.trim() || null,
      archivo_path: path,
      archivo_tipo: file.type
    });
    setEnviando(false);
    if (ins.error) {
      await sb.storage.from('comprobantes').remove([path]); // limpia el archivo huérfano
      return setMsg({ tipo: 'error', texto: traducirError(ins.error) });
    }
    f.reiniciar({ pedido: '', monto: '', concepto: '' });
    // Si el cliente cerró la ventana mientras se subía, el campo ya no existe.
    if (archivo.current) archivo.current.value = '';
    toast(LISTO.comprobante());
    recargarCompras().catch(e2 => console.warn('[Compras]', e2?.message || e2));
    setMsg({
      tipo: 'ok',
      texto:
        '¡Comprobante enviado! Te avisaremos cuando sea revisado. Puedes ver su estado en "Mi cuenta".'
    });
  };

  return (
    <form className="f" id="cf" noValidate onSubmit={enviar}>
      <Campo f={f} nombre="pedido" etiqueta="Pedido" tipo="select" onChange={elegirPedido}>
        <option value="">Sin pedido asociado</option>
        {pedidos.map(p => (
          <option key={p.id} value={p.id}>{`Pedido N° ${p.id} · ${money(p.total)}`}</option>
        ))}
      </Campo>
      <Campo
        f={f}
        nombre="monto"
        etiqueta="Monto pagado"
        type="number"
        min="1"
        step="0.01"
        inputMode="decimal"
        required
      />
      <Campo
        f={f}
        nombre="concepto"
        etiqueta="Concepto (opcional)"
        maxLength={120}
        placeholder="Ej.: transferencia del pedido 12"
      />
      <label>
        Foto o PDF del comprobante (máx. 5 MB)
        <input
          ref={archivo}
          name="archivo"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          required
          aria-invalid={errArchivo ? 'true' : undefined}
          onChange={() => setErrArchivo('')}
        />
        <span className="err">{errArchivo}</span>
      </label>
      <div id="cfMsg" role="status">
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
      <div className="row">
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Subiendo…' : 'Enviar'}
        </button>
        <button className="btn" type="button" data-close>
          Cerrar
        </button>
      </div>
    </form>
  );
}

/** Lista de comprobantes enviados por el cliente, con su estado. */
export function DialogoMisComprobantes() {
  const { user } = useAuth();
  const { misComprobantes, cerrarMisComprobantes } = useUI();
  return (
    <Dialogo
      id="mc"
      aria-labelledby="mcT"
      abierto={misComprobantes}
      onCerrar={cerrarMisComprobantes}
    >
      <h3 id="mcT" style={{ marginTop: 0 }}>
        Mis comprobantes
      </h3>
      {misComprobantes && user && <Lista />}
      <div className="row">
        <span></span>
        <button type="button" className="btn" data-close>
          Cerrar
        </button>
      </div>
    </Dialogo>
  );
}

/** Comprobantes enviados, del más nuevo al más viejo. */
function Lista() {
  const { user } = useAuth();
  const [estado, setEstado] = useState({ cargando: true, datos: [], error: null });
  // Se piden cada vez que se abre la ventana.
  useEffect(() => {
    let vivo = true;
    sb.from('comprobantes')
      .select('id,monto,concepto,estado,nota,created_at,pedido_id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (vivo) setEstado({ cargando: false, datos: data || [], error });
      });
    return () => {
      vivo = false;
    };
  }, [user.id]);

  return (
    <div id="mcList">
      {estado.cargando ? (
        <div className="empty">Cargando…</div>
      ) : estado.error ? (
        <Aviso tipo="error">{traducirError(estado.error)}</Aviso>
      ) : estado.datos.length ? (
        estado.datos.map(c => (
          <div className="ci" key={c.id}>
            <div>
              <b>{money(c.monto)}</b> {c.pedido_id ? `· Pedido N° ${c.pedido_id}` : ''}
              <br />
              <span className="muted">
                {fecha(c.created_at)}
                {c.concepto ? ' · ' + c.concepto : ''}
              </span>
              {c.nota && (
                <>
                  <br />
                  <span className="muted">Nota: {c.nota}</span>
                </>
              )}
            </div>
            <span className={`st ${slug(c.estado)}`}>{ESTADOS[c.estado] || c.estado}</span>
          </div>
        ))
      ) : (
        <div className="empty">Todavía no enviaste comprobantes.</div>
      )}
    </div>
  );
}
