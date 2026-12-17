/*
 * PREPARACIÓN DE LAS PRUEBAS. Vitest ejecuta este archivo antes de cada archivo *.test.js(x).
 * Las pruebas corren en jsdom, un navegador simulado al que le faltan algunas funciones.
 */
import '@testing-library/jest-dom/vitest';

// jsdom no implementa <dialog>.showModal()/close(): se simulan para poder probar los componentes.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ||= function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ||= function () {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const cerrar = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    cerrar.call(this);
  };
  Object.defineProperty(HTMLDialogElement.prototype, 'open', {
    get() {
      return this.hasAttribute('open');
    },
    set(v) {
      v ? this.setAttribute('open', '') : this.removeAttribute('open');
    },
    configurable: true
  });
}
