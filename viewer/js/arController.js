/**
 * arController.js — Contrato Stub de Realidad Aumentada para Lote 1
 * Deja congelada la interfaz exacta que en el Lote 2 activará:
 * - Android / Chrome: WebXR 'immersive-ar' con 'hit-test' + 'dom-overlay' (overlayEl)
 *   posicionando y escalando maquetteRoot sobre la mesa física y disparando onUpdateClipping().
 * - iOS / Safari: Fallback AR Quick Look (.usdz / USDZExporter).
 */

export function initAR({
  renderer,
  scene,
  maquetteRoot,
  modelContainer,
  overlayEl,
  onUpdateClipping
}) {
  let toastTimeout = null;

  const arContext = {
    renderer,
    scene,
    maquetteRoot,
    modelContainer,
    overlayEl,
    onUpdateClipping,
    isStub: true
  };

  const triggerBtn = overlayEl
    ? overlayEl.querySelector('#btn-ar-camera')
    : document.getElementById('btn-ar-camera');

  const toastEl = document.getElementById('visor-toast');
  const toastTitleEl = document.getElementById('visor-toast-title');
  const toastBodyEl = document.getElementById('visor-toast-body');

  function notifyLote2Pending() {
    if (!toastEl || !toastTitleEl || !toastBodyEl) return;

    toastTitleEl.textContent = 'MÓDULO AR · LOTE 2';
    toastBodyEl.textContent =
      'Cámara WebXR Hit-Test y exportación USDZ listas por contrato. Se activarán en el Lote 2.';
    toastEl.classList.add('is-visible');

    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 3800);
  }

  if (triggerBtn) {
    triggerBtn.addEventListener('click', notifyLote2Pending);
  }

  return {
    context: arContext,
    triggerAR: notifyLote2Pending
  };
}
