/*
 * CÓDIGO QR (tarjeta de socio y vouchers).
 * useMemo guarda el dibujo ya calculado: solo se rehace si cambia el texto.
 */
import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/**
 * Código QR en SVG. La librería solo calcula los módulos; el dibujo lo hace React (sin insertar HTML).
 * Si por algún motivo no se puede generar, se muestra el texto.
 */
export default function Qr({ texto }) {
  const dibujo = useMemo(() => {
    try {
      const q = qrcode(0, 'M');
      q.addData(String(texto));
      q.make();
      // n = cuadraditos por lado. "margen" es el borde blanco que necesitan los lectores.
      const n = q.getModuleCount();
      const margen = 2;
      let d = '';
      // Por cada cuadradito oscuro se agrega un cuadrado de 1×1 al dibujo (r = fila, c =
      // columna).
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++) {
          if (q.isDark(r, c)) d += `M${c + margen} ${r + margen}h1v1h-1z`;
        }
      return { n: n + margen * 2, d };
    } catch {
      return null;
    }
  }, [texto]);

  if (!dibujo) return <div className="qr-txt">{texto}</div>;
  return (
    <svg
      viewBox={`0 0 ${dibujo.n} ${dibujo.n}`}
      role="img"
      aria-label={`Código QR ${texto}`}
      shapeRendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width={dibujo.n} height={dibujo.n} fill="#fff" />
      <path d={dibujo.d} fill="#000" />
    </svg>
  );
}
