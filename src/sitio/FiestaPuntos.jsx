/*
 * FESTEJO POR PUNTOS NUEVOS. Aparece cuando el cliente se suma al club, completa sus datos, le
 * cargan una compra en la caja o le aprueban un ticket (lo detecta contextos/Club.jsx).
 * Además de festejar, muestra de dónde salió cada punto y cuántos tenía antes y ahora, para que
 * los pueda comprobar en el momento.
 */
import { useEffect, useState } from 'react';
import Confeti from '../componentes/Confeti.jsx';
import Dialogo from '../componentes/Dialogo.jsx';
import { IconoEstrella } from '../componentes/Iconos.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useClub } from '../contextos/Club.jsx';
import { verDia } from '../lib/club.js';
import { WA_ESTACION } from '../lib/config.js';
import { FIESTA } from '../lib/mensajes.js';
import { primerNombre } from '../lib/perfil.js';
import { money, nf } from '../lib/utils.js';

/** Cuenta de 0 hasta n en algo menos de un segundo (o muestra n si se pidió menos movimiento). */
function useContar(n) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setV(n);
    let cuadro = 0;
    const inicio = performance.now();
    const paso = ahora => {
      const t = Math.min((ahora - inicio) / 900, 1);
      setV(Math.round(n * (1 - (1 - t) ** 3))); // rápido al principio y suave al final
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [n]);
  return v;
}

export default function FiestaPuntos() {
  const { fiesta, cerrarFiesta } = useClub();
  const [lista, setLista] = useState(false);

  // Los puntos pueden llegar en cualquier momento: si justo hay una pregunta abierta ("¿Guardamos
  // tus cambios?"), se espera a que la responda.
  useEffect(() => {
    if (!fiesta) return setLista(false);
    const probar = () => !document.querySelector('dialog.cf[open]') && setLista(true);
    probar();
    const t = setInterval(probar, 400);
    return () => clearInterval(t);
  }, [fiesta]);

  return (
    <Dialogo
      id="fiestaD"
      className="fiesta"
      aria-labelledby="fiT"
      aria-describedby="fiX"
      abierto={!!fiesta && lista}
      enfocar=".fi-acc .btn"
      onCerrar={cerrarFiesta}
    >
      {fiesta && <Contenido f={fiesta} />}
    </Dialogo>
  );
}

function Contenido({ f }) {
  const { perfil } = useAuth();
  const { abrirClub, cerrarFiesta } = useClub();
  const n = useContar(f.puntos);
  const objetivo = f.objetivos.at(-1); // el más grande que alcanzó
  const palabra = f.puntos === 1 ? 'punto' : 'puntos';

  // Un toque de vibración en los celulares que lo permiten.
  useEffect(() => {
    navigator.vibrate?.(objetivo ? [60, 60, 60, 60, 120] : [60, 60, 90]);
  }, [objetivo]);

  const ir = tab => {
    cerrarFiesta();
    abrirClub(tab);
  };
  return (
    <>
      <Confeti rafagas={objetivo ? 3 : 1} key={f.puntos} />
      <div className="fi-carta">
        <span className="fi-estrella" aria-hidden="true">
          <IconoEstrella />
        </span>
        <h3 id="fiT">{FIESTA.titulo(f, primerNombre(perfil))}</h3>
        <div id="fiX">
          <p>{FIESTA.texto(f)}</p>
          <div className="fi-puntos">
            <span aria-hidden="true">+{nf(n)}</span>
            <span className="solo-lector">Ganaste {nf(f.puntos)}</span>
            <small>{palabra}</small>
          </div>
        </div>
        <div className="fi-saldo">
          <span>
            Tenías<b>{nf(f.antes)}</b>
          </span>
          <span aria-hidden="true">→</span>
          <span>
            Ahora tienes<b id="fiSaldo">{nf(f.saldo)}</b>
          </span>
        </div>
        <ul className="fi-det" aria-label="De dónde salen tus puntos">
          {f.detalle.slice(0, 4).map(d => (
            <li key={d.id}>
              <span>
                {d.texto}
                <small>
                  {verDia(d.dia)}
                  {d.monto != null && ` · ${money(d.monto)}`}
                </small>
              </span>
              <b>+{nf(d.pts)}</b>
            </li>
          ))}
          {f.detalle.length > 4 && <li>Y {f.detalle.length - 4} más en tu historial.</li>}
        </ul>
        {objetivo ? (
          <p className="fi-meta">🎯 {FIESTA.objetivo(objetivo)}</p>
        ) : (
          f.proximo && (
            <div className="fi-prox">
              <div className="barra" aria-hidden="true">
                <span style={{ width: `${(f.saldo / f.proximo.canje.puntos) * 100}%` }} />
              </div>
              {FIESTA.proximo(f.proximo)}
            </div>
          )
        )}
        <div className="fi-acc">
          {objetivo && (
            <button
              type="button"
              className="btn p"
              data-fi="canjear"
              onClick={() => ir('objetivos')}
            >
              Canjear ahora
            </button>
          )}
          <button
            type="button"
            className={`btn${objetivo ? '' : ' p'}`}
            data-fi="ver"
            onClick={() => ir('historial')}
          >
            Ver mis puntos
          </button>
          <button type="button" className="btn" data-close>
            ¡Genial, gracias!
          </button>
        </div>
        {f.motivo === 'consumo' && (
          <p className="fi-duda">
            ¿Algo no coincide?{' '}
            <a
              href={`https://wa.me/${WA_ESTACION}?text=${encodeURIComponent(FIESTA.consulta(f))}`}
              target="_blank"
              rel="noopener"
            >
              Escríbenos y lo revisamos
            </a>
          </p>
        )}
      </div>
    </>
  );
}
