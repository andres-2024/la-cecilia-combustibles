/*
 * LLUVIA DE PAPELITOS para los festejos. Se dibuja en un <canvas> encima de todo, no recibe clics
 * y se detiene sola. No aparece si la persona pidió "reducir movimiento" en su dispositivo.
 */
import { useEffect, useRef } from 'react';

const COLORES = ['#10b981', '#34d399', '#a7f3d0', '#fbbf24', '#fde68a', '#ef4444', '#ffffff'];
// Cuánto cae cada papelito por cuadro, cada vez más rápido, y cuánto lo frena el aire.
const GRAVEDAD = 0.16;
const AIRE = 0.985;
const azar = (a, b) => a + Math.random() * (b - a);

/** rafagas: cuántas explosiones (una para puntos, varias para un objetivo). */
export default function Confeti({ rafagas = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const c = cv.getContext?.('2d');
    if (!c || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Se usa el tamaño de la pantalla: la ventana que lo contiene todavía no se abrió y mide 0.
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    c.scale(dpr, dpr);

    let papeles = [];
    // Dos cañones, desde las esquinas de abajo hacia el centro.
    const explotar = () => {
      const cuantos = W < 600 ? 45 : 80;
      for (const lado of [0, 1])
        for (let i = 0; i < cuantos; i++)
          papeles.push({
            x: lado ? W : 0,
            y: H * 0.85,
            vx: (lado ? -1 : 1) * azar(2, 6 + W / 110),
            vy: -azar(6, 8 + H / 75),
            ancho: azar(6, 11),
            alto: azar(8, 15),
            giro: azar(0, 6.28),
            vg: azar(-0.2, 0.2),
            color: COLORES[Math.floor(azar(0, COLORES.length))]
          });
    };
    explotar();
    const esperas = Array.from({ length: rafagas - 1 }, (_, i) =>
      setTimeout(explotar, 650 * (i + 1))
    );

    let cuadro = 0;
    let antes = performance.now();
    const dibujar = ahora => {
      // "k" compensa la velocidad de la pantalla: cae igual a 60 que a 120 cuadros por segundo.
      const k = Math.min((ahora - antes) / 16.7, 3);
      antes = ahora;
      c.clearRect(0, 0, W, H);
      for (const p of papeles) {
        p.vy += GRAVEDAD * k;
        p.vx *= AIRE ** k;
        p.vy *= AIRE ** k;
        p.x += p.vx * k;
        p.y += p.vy * k;
        p.giro += p.vg * k;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.giro);
        c.scale(1, Math.cos(p.giro * 2)); // simula que el papel da vueltas
        c.fillStyle = p.color;
        c.fillRect(-p.ancho / 2, -p.alto / 2, p.ancho, p.alto);
        c.restore();
      }
      papeles = papeles.filter(p => p.y < H + 30);
      if (papeles.length) cuadro = requestAnimationFrame(dibujar);
      else cuadro = 0;
    };
    cuadro = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(cuadro);
      esperas.forEach(clearTimeout);
    };
  }, [rafagas]);
  return <canvas className="fi-papel" ref={ref} aria-hidden="true" />;
}
