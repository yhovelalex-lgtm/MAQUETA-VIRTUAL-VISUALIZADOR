/**
 * arController.js — Módulo Integral de Cámara AR sobre Mesa Vacía (Lote 2)
 * - Android Chrome: WebXR 'immersive-ar' con 'hit-test' + 'dom-overlay', retícula editorial
 *   en #C5A47E, blindaje 'beforexrselect', sombra de contacto en mesa, escalas 1:50..1:500,
 *   rotación 0°..360°, REUBICAR, SALIR AR y sincronización de cortes con maquetteRoot.matrixWorld.
 * - iPhone / iPad Safari: Respaldo nativo AR Quick Look exportando en memoria los THREE.Mesh
 *   visibles (excluyendo LineSegments y mallas BackSide) mediante USDZExporter (<a rel="ar">).
 * - WebViews integrados (WhatsApp/Instagram/Facebook/Messenger/TikTok) y Escritorio PC:
 *   Modales editoriales con COPIAR ENLACE y código QR directo del visor actual.
 */

import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';

const GOLD_HEX = 0xC5A47E;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const VALID_SCALES = [50, 100, 200, 500];

export function isInAppWebView(ua = navigator.userAgent || '') {
  if (/FBAN|FBAV|Instagram|Messenger|WhatsApp|BytedanceWebview|TikTok|Musical\.ly|Line\/|LinkedInApp|Snapchat/i.test(ua)) {
    return true;
  }
  // Android WebView embebido (; wv)
  if (/Android/i.test(ua) && /;\s*wv\)/i.test(ua)) {
    return true;
  }
  return false;
}

export function isIOSDevice(
  ua = navigator.userAgent || '',
  platform = navigator.platform || '',
  maxTouchPoints = navigator.maxTouchPoints || 0
) {
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  // iPadOS 13+ reporta MacIntel con pantalla multitáctil
  if (platform === 'MacIntel' && maxTouchPoints > 1) return true;
  return false;
}

function createEditorialReticle() {
  const reticle = new THREE.Group();
  reticle.name = 'archARReticle';
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;

  const ringMat = new THREE.MeshBasicMaterial({
    color: GOLD_HEX,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const subMat = new THREE.MeshBasicMaterial({
    color: GOLD_HEX,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  // Anillo exterior fino
  const outerGeo = new THREE.RingGeometry(0.082, 0.088, 64);
  outerGeo.rotateX(-Math.PI / 2);
  reticle.add(new THREE.Mesh(outerGeo, ringMat));

  // Anillo interior de precisión
  const innerGeo = new THREE.RingGeometry(0.02, 0.024, 48);
  innerGeo.rotateX(-Math.PI / 2);
  reticle.add(new THREE.Mesh(innerGeo, subMat));

  // Punto central
  const dotGeo = new THREE.CircleGeometry(0.0038, 24);
  dotGeo.rotateX(-Math.PI / 2);
  reticle.add(new THREE.Mesh(dotGeo, ringMat));

  // Cruz axial arquitectónica sobre el plano XZ
  const tickLength = 0.04;
  const tickWidth = 0.0024;
  const tickOffset = 0.052;

  const tickPositions = [
    { x: tickOffset, z: 0, rotY: 0 },
    { x: -tickOffset, z: 0, rotY: 0 },
    { x: 0, z: tickOffset, rotY: Math.PI / 2 },
    { x: 0, z: -tickOffset, rotY: Math.PI / 2 }
  ];

  tickPositions.forEach(({ x, z, rotY }) => {
    const tickGeo = new THREE.PlaneGeometry(tickLength, tickWidth);
    tickGeo.rotateX(-Math.PI / 2);
    if (rotY) tickGeo.rotateY(rotY);
    const tickMesh = new THREE.Mesh(tickGeo, subMat);
    tickMesh.position.set(x, 0.0005, z);
    reticle.add(tickMesh);
  });

  return reticle;
}

function isNodeChainVisible(node, stopParent) {
  let curr = node;
  while (curr && curr !== stopParent) {
    if (!curr.visible) return false;
    curr = curr.parent;
  }
  return stopParent ? stopParent.visible : true;
}

export function initAR({
  renderer,
  scene,
  maquetteRoot,
  modelContainer,
  overlayEl,
  onUpdateClipping,
  sceneMgr = null,
  manifest = null
}) {
  const defaultDenom = VALID_SCALES.includes(Number(manifest?.defaultScale))
    ? Number(manifest.defaultScale)
    : 100;

  const state = {
    isPresenting: false,
    isPlaced: false,
    isScanning: false,
    surfaceDetected: false,
    scaleDenom: defaultDenom,
    userChangedScale: false,
    rotationDeg: 0,
    anchorPosition: new THREE.Vector3(0, 0, 0),
    anchorQuaternion: new THREE.Quaternion(),
    isExportingUSDZ: false,
    lastHudTouchTime: 0
  };

  let xrSession = null;
  let xrHitTestSource = null;
  let savedClippingPlanes = null;
  let toastTimeout = null;
  const yawQuat = new THREE.Quaternion();
  const tempScaleVec = new THREE.Vector3();

  const reticle = createEditorialReticle();
  scene.add(reticle);

  // Referencias DOM dentro del HUD (#visor-overlay)
  const rootOverlay = overlayEl || document.getElementById('visor-overlay');
  const btnTriggerAR = document.getElementById('btn-ar-camera');
  const btnRelocateAR = document.getElementById('btn-ar-relocate');
  const btnExitAR = document.getElementById('btn-ar-exit');
  const statusPillEl = document.getElementById('ar-status-pill');
  const statusTextEl = document.getElementById('ar-status-text');
  const tableControlsEl = document.getElementById('ar-table-controls');
  const scaleButtons = Array.from(document.querySelectorAll('.ar-scale-btn'));
  const rotationSliderEl = document.getElementById('slider-ar-rotation');
  const rotationValueEl = document.getElementById('val-ar-rotation');

  // Modal multipropósito (QR de Escritorio + Aviso WebView)
  const modalBackdropEl = document.getElementById('ar-device-modal');
  const modalCloseBtn = document.getElementById('ar-modal-close');
  const modalEyebrowEl = document.getElementById('ar-modal-eyebrow');
  const modalTitleEl = document.getElementById('ar-modal-title');
  const modalBodyEl = document.getElementById('ar-modal-body');
  const modalQrWrapEl = document.getElementById('ar-modal-qr-wrap');
  const modalQrMountEl = document.getElementById('ar-modal-qr-mount');
  const modalUrlEl = document.getElementById('ar-modal-url');
  const btnCopyModalUrl = document.getElementById('btn-ar-copy-url');

  const toastEl = document.getElementById('visor-toast');
  const toastTitleEl = document.getElementById('visor-toast-title');
  const toastBodyEl = document.getElementById('visor-toast-body');

  function showToast(title, body, durationMs = 3600) {
    if (!toastEl || !toastTitleEl || !toastBodyEl) return;
    toastTitleEl.textContent = title;
    toastBodyEl.textContent = body;
    toastEl.classList.add('is-visible');

    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, durationMs);
  }

  function setStatusPill(message, visible = true) {
    if (!statusPillEl || !statusTextEl) return;
    if (message) statusTextEl.textContent = message;
    statusPillEl.classList.toggle('is-visible', Boolean(visible));
  }

  function syncScaleButtonsUI() {
    scaleButtons.forEach((btn) => {
      const denom = Number(btn.getAttribute('data-scale'));
      btn.classList.toggle('is-active', denom === state.scaleDenom);
    });
  }

  // =========================================================================
  // PROTECCIÓN OBLIGATORIA CONTRA TOQUES ACCIDENTALES EN DOM OVERLAY
  // =========================================================================
  function shieldHudFromXRSelect() {
    if (!rootOverlay) return;

    const markHudTouch = () => {
      state.lastHudTouchTime = performance.now();
    };

    // Bloqueo por delegación en el contenedor raíz DOM Overlay
    rootOverlay.addEventListener('beforexrselect', (event) => {
      const interactive = event.target?.closest?.(
        '.hud-interactive, button, input, a, label, .ar-device-modal-card'
      );
      if (interactive) {
        event.preventDefault();
        markHudTouch();
      }
    });

    // Bloqueo explícito directo en cada panel del HUD
    const panels = rootOverlay.querySelectorAll('.hud-interactive');
    panels.forEach((panel) => {
      panel.addEventListener('beforexrselect', (event) => {
        event.preventDefault();
        event.stopPropagation();
        markHudTouch();
      });
      panel.addEventListener('pointerdown', markHudTouch, { passive: true });
      panel.addEventListener('touchstart', markHudTouch, { passive: true });
    });
  }

  // =========================================================================
  // TRANSFORMACIÓN FÍSICA SOBRE LA MESA (ESCALA 1:N + ROTACIÓN 0°-360°)
  // =========================================================================
  function applyMaquetteTableTransform() {
    const scaleFactor = 1 / state.scaleDenom;
    const yawRad = THREE.MathUtils.degToRad(state.rotationDeg);

    yawQuat.setFromAxisAngle(Y_AXIS, yawRad);

    maquetteRoot.position.copy(state.anchorPosition);
    maquetteRoot.quaternion.copy(state.anchorQuaternion).multiply(yawQuat);
    maquetteRoot.scale.setScalar(scaleFactor);
    maquetteRoot.updateMatrixWorld(true);

    if (sceneMgr?.updateShadowForAR) {
      sceneMgr.updateShadowForAR({
        isAR: true,
        anchorPosition: state.anchorPosition,
        scaleFactor
      });
    }

    if (typeof onUpdateClipping === 'function') {
      onUpdateClipping();
    }
  }

  function setPhysicalScale(denom, fromUser = true) {
    const cleanDenom = Number(denom);
    if (!VALID_SCALES.includes(cleanDenom)) return;
    state.scaleDenom = cleanDenom;
    if (fromUser) state.userChangedScale = true;
    syncScaleButtonsUI();

    if (state.isPresenting && state.isPlaced) {
      applyMaquetteTableTransform();
    }
  }

  function setTableRotation(deg) {
    state.rotationDeg = THREE.MathUtils.clamp(Number(deg) || 0, 0, 360);
    if (rotationValueEl) {
      rotationValueEl.textContent = `${Math.round(state.rotationDeg)}°`;
    }
    if (rotationSliderEl && Number(rotationSliderEl.value) !== state.rotationDeg) {
      rotationSliderEl.value = String(state.rotationDeg);
    }

    if (state.isPresenting && state.isPlaced) {
      applyMaquetteTableTransform();
    }
  }

  // =========================================================================
  // FLUJO A: ANDROID CHROME — WEBXR IMMERSIVE-AR (HIT-TEST + DOM OVERLAY)
  // =========================================================================
  function enterSurfaceScanMode() {
    state.isPlaced = false;
    state.isScanning = true;
    state.surfaceDetected = false;

    maquetteRoot.visible = false;
    reticle.visible = false;

    // Evitar que planos de corte previos oculten la retícula mientras se busca nueva mesa
    if (renderer.clippingPlanes && renderer.clippingPlanes.length > 0) {
      savedClippingPlanes = renderer.clippingPlanes;
      renderer.clippingPlanes = [];
    }

    if (btnRelocateAR) btnRelocateAR.classList.add('is-hidden');
    setStatusPill('Apunta a una mesa iluminada y mueve suavemente el celular', true);
  }

  function onXRSelect() {
    if (!state.isPresenting || !state.isScanning || !reticle.visible) return;
    // Guarda adicional por si un navegador dispara select tras interactuar con un slider HUD
    if (performance.now() - state.lastHudTouchTime < 220) return;

    reticle.matrix.decompose(state.anchorPosition, state.anchorQuaternion, tempScaleVec);

    state.isPlaced = true;
    state.isScanning = false;
    reticle.visible = false;

    if (savedClippingPlanes) {
      renderer.clippingPlanes = savedClippingPlanes;
    }

    maquetteRoot.visible = true;
    applyMaquetteTableTransform();

    setStatusPill('', false);
    if (btnRelocateAR) btnRelocateAR.classList.remove('is-hidden');
  }

  function handleXRFrame(_timestamp, xrFrame) {
    if (!state.isPresenting || !xrSession || !xrFrame || !xrHitTestSource) return;
    if (!state.isScanning) return;

    const referenceSpace = renderer.xr.getReferenceSpace();
    if (!referenceSpace) return;

    const hitTestResults = xrFrame.getHitTestResults(xrHitTestSource);
    if (hitTestResults.length > 0) {
      const hit = hitTestResults[0];
      const pose = hit.getPose(referenceSpace);
      if (pose) {
        reticle.visible = true;
        reticle.matrix.fromArray(pose.transform.matrix);

        if (!state.surfaceDetected) {
          state.surfaceDetected = true;
          setStatusPill('Toca la mesa para posar la maqueta', true);
        }
        return;
      }
    }

    reticle.visible = false;
    if (state.surfaceDetected) {
      state.surfaceDetected = false;
      setStatusPill('Apunta a una mesa iluminada y mueve suavemente el celular', true);
    }
  }

  function cleanupXRSessionState() {
    if (xrHitTestSource) {
      try {
        xrHitTestSource.cancel();
      } catch (_err) {
        // Fuente ya liberada por el navegador
      }
      xrHitTestSource = null;
    }

    xrSession = null;
    state.isPresenting = false;
    state.isPlaced = false;
    state.isScanning = false;
    state.surfaceDetected = false;

    reticle.visible = false;

    if (savedClippingPlanes) {
      renderer.clippingPlanes = savedClippingPlanes;
      savedClippingPlanes = null;
    }

    // Restaurar maquetteRoot al origen y escala 1:1 del visor 3D
    maquetteRoot.visible = true;
    maquetteRoot.position.set(0, 0, 0);
    maquetteRoot.quaternion.identity();
    maquetteRoot.rotation.set(0, 0, 0);
    maquetteRoot.scale.set(1, 1, 1);
    maquetteRoot.updateMatrixWorld(true);

    if (sceneMgr?.setARBackgroundMode) {
      sceneMgr.setARBackgroundMode(false);
    } else {
      renderer.setClearColor(0x272727, 1);
      renderer.setClearAlpha(1);
      scene.background = new THREE.Color(0x272727);
    }

    if (typeof onUpdateClipping === 'function') {
      onUpdateClipping();
    }

    setStatusPill('', false);
    if (btnRelocateAR) btnRelocateAR.classList.add('is-hidden');
    if (rootOverlay) rootOverlay.classList.remove('is-ar-active');
    document.body.classList.remove('is-ar-active');
  }

  async function startWebXRSession() {
    if (xrSession) return;

    const sessionInit = {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay']
    };
    if (rootOverlay) {
      sessionInit.domOverlay = { root: rootOverlay };
    }

    const session = await navigator.xr.requestSession('immersive-ar', sessionInit);
    xrSession = session;
    state.isPresenting = true;

    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');

    // Preparar escena transparente y ocultar maquetteRoot hasta posar en mesa
    if (sceneMgr?.setARBackgroundMode) {
      sceneMgr.setARBackgroundMode(true);
    } else {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      renderer.setClearAlpha(0);
    }

    if (rootOverlay) rootOverlay.classList.add('is-ar-active');
    document.body.classList.add('is-ar-active');
    syncScaleButtonsUI();
    setTableRotation(0);

    session.addEventListener('select', onXRSelect);
    session.addEventListener('end', cleanupXRSessionState, { once: true });

    await renderer.xr.setSession(session);

    const viewerSpace = await session.requestReferenceSpace('viewer');
    xrHitTestSource = await session.requestHitTestSource({ space: viewerSpace });

    enterSurfaceScanMode();
  }

  async function exitWebXRSession() {
    if (!xrSession) return;
    try {
      await xrSession.end();
    } catch (_err) {
      cleanupXRSessionState();
    }
  }

  // Registrar el lector de hit-test en el loop principal de sceneManager
  if (sceneMgr?.onTick) {
    sceneMgr.onTick(handleXRFrame);
  }

  // =========================================================================
  // FLUJO B: IPHONE / IPAD SAFARI — USDZEXPORTER + AR QUICK LOOK (<a rel="ar">)
  // =========================================================================
  async function buildUSDZArrayBuffer() {
    maquetteRoot.updateMatrixWorld(true);
    modelContainer.updateMatrixWorld(true);

    const invMaquetteMatrix = maquetteRoot.matrixWorld.clone().invert();
    const clonedMaterials = [];
    const exportMeshesGroup = new THREE.Group();
    exportMeshesGroup.name = 'BIM_Maqueta_Visible';

    modelContainer.children.forEach((discGroup) => {
      if (!discGroup.visible) return;

      discGroup.traverse((node) => {
        if (!node.isMesh) return;
        if (node.userData.isBackCap || node.userData.isEdgeLine) return;
        if (!node.geometry) return;
        if (!isNodeChainVisible(node, modelContainer)) return;

        const srcMat = Array.isArray(node.material) ? node.material[0] : node.material;
        let usdMat;

        if (srcMat && srcMat.isMeshStandardMaterial) {
          usdMat = srcMat.clone();
          usdMat.side = THREE.FrontSide;
        } else {
          usdMat = new THREE.MeshStandardMaterial({
            color: srcMat?.color ? srcMat.color.clone() : new THREE.Color(0xF2EFE9),
            roughness: 0.86,
            metalness: 0.04,
            transparent: Boolean(srcMat?.transparent),
            opacity: typeof srcMat?.opacity === 'number' ? srcMat.opacity : 1.0
          });
        }
        clonedMaterials.push(usdMat);

        const cleanMesh = new THREE.Mesh(node.geometry, usdMat);
        cleanMesh.name = node.name || `bim_part_${exportMeshesGroup.children.length}`;

        const relMatrix = new THREE.Matrix4().multiplyMatrices(invMaquetteMatrix, node.matrixWorld);
        relMatrix.decompose(cleanMesh.position, cleanMesh.quaternion, cleanMesh.scale);
        exportMeshesGroup.add(cleanMesh);
      });
    });

    if (exportMeshesGroup.children.length === 0) {
      throw new Error('Activa al menos una especialidad visible antes de abrir AR.');
    }

    exportMeshesGroup.updateMatrixWorld(true);
    const unscaledBox = new THREE.Box3().setFromObject(exportMeshesGroup);
    const size = unscaledBox.getSize(new THREE.Vector3());
    const maxHorizontalSpan = Math.max(size.x, size.z, 0.01);

    let targetScale = 1 / state.scaleDenom;
    // Si está en la escala por defecto y el edificio supera ~0.85 m en mesa, autoajustar a ~0.45 m
    if (!state.userChangedScale && maxHorizontalSpan * targetScale > 0.85) {
      targetScale = 0.45 / maxHorizontalSpan;
    }

    const scaledRoot = new THREE.Group();
    scaledRoot.name = 'BIM_AR_QuickLook_Root';
    scaledRoot.add(exportMeshesGroup);
    scaledRoot.scale.setScalar(targetScale);
    scaledRoot.updateMatrixWorld(true);

    try {
      const exporter = new USDZExporter();
      const arraybuffer = await exporter.parseAsync(scaledRoot);
      return arraybuffer;
    } finally {
      clonedMaterials.forEach((mat) => mat.dispose());
      scaledRoot.clear();
      exportMeshesGroup.clear();
    }
  }

  async function launchIOSQuickLook() {
    if (state.isExportingUSDZ) return;
    state.isExportingUSDZ = true;
    showToast('AR QUICK LOOK', 'Preparando maqueta AR para iPhone...', 6000);

    try {
      const usdzBuffer = await buildUSDZArrayBuffer();
      const blob = new Blob([usdzBuffer], { type: 'model/vnd.usdz+zip' });
      const blobUrl = URL.createObjectURL(blob);

      const arLink = document.createElement('a');
      arLink.setAttribute('rel', 'ar');
      arLink.setAttribute('href', blobUrl);
      const slug = manifest?.id || 'maqueta';
      arLink.setAttribute('download', `${slug}.usdz`);
      arLink.style.position = 'fixed';
      arLink.style.opacity = '0';
      arLink.style.pointerEvents = 'none';

      // Safari iOS exige un <img> como primer hijo dentro de <a rel="ar"> para abrir Quick Look directo
      const hiddenImg = document.createElement('img');
      hiddenImg.alt = '';
      hiddenImg.width = 1;
      hiddenImg.height = 1;
      arLink.appendChild(hiddenImg);

      document.body.appendChild(arLink);
      arLink.click();

      setTimeout(() => {
        arLink.remove();
      }, 1200);

      setTimeout(() => {
        URL.revokeObjectURL(blobUrl);
      }, 25000);
    } catch (error) {
      console.error('[BIM.AR USDZ] Error exportando USDZ:', error);
      showToast('ERROR AR iOS', error.message || 'No fue posible preparar la maqueta USDZ.');
    } finally {
      state.isExportingUSDZ = false;
    }
  }

  // =========================================================================
  // FLUJO C: MODALES DE RESPALDO (WEBVIEW INTEGRADO Y ESCRITORIO QR)
  // =========================================================================
  function openDeviceModal(mode) {
    if (!modalBackdropEl) return;
    const currentUrl = window.location.href;

    if (modalUrlEl) modalUrlEl.textContent = currentUrl;

    if (mode === 'webview') {
      if (modalEyebrowEl) modalEyebrowEl.textContent = 'NAVEGADOR INTEGRADO DETECTADO';
      if (modalTitleEl) modalTitleEl.textContent = 'ABRIR EN CHROME O SAFARI';
      if (modalBodyEl) {
        modalBodyEl.textContent =
          'Abre este enlace en Chrome o Safari para activar la cámara AR sobre tu mesa.';
      }
      if (modalQrWrapEl) modalQrWrapEl.classList.add('is-hidden');
    } else {
      // 'desktop-qr'
      if (modalEyebrowEl) modalEyebrowEl.textContent = 'CÁMARA AR MÓVIL · ESCALA EN MESA';
      if (modalTitleEl) modalTitleEl.textContent = 'PROYECTAR EN TU MESA';
      if (modalBodyEl) {
        modalBodyEl.textContent =
          'Escanea desde tu celular para proyectar la maqueta en tu mesa.';
      }
      if (modalQrWrapEl) modalQrWrapEl.classList.remove('is-hidden');

      if (modalQrMountEl) {
        modalQrMountEl.innerHTML = '';
        if (typeof window.QRCode === 'function') {
          new window.QRCode(modalQrMountEl, {
            text: currentUrl,
            width: 196,
            height: 196,
            colorDark: '#1D1D1D',
            colorLight: '#FFFFFF',
            correctLevel: window.QRCode.CorrectLevel.H
          });
        }
      }
    }

    modalBackdropEl.classList.add('is-open');
    modalBackdropEl.setAttribute('aria-hidden', 'false');
  }

  function closeDeviceModal() {
    if (!modalBackdropEl) return;
    modalBackdropEl.classList.remove('is-open');
    modalBackdropEl.setAttribute('aria-hidden', 'true');
  }

  async function copyCurrentVisorUrl() {
    const currentUrl = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentUrl);
      } else {
        const temp = document.createElement('textarea');
        temp.value = currentUrl;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      showToast('ENLACE COPIADO', 'Pégalo en Chrome o Safari para iniciar la cámara AR.');
    } catch (_err) {
      showToast('ENLACE DEL VISOR', currentUrl);
    }
  }

  // =========================================================================
  // ORQUESTADOR AL PULSAR "CÁMARA AR"
  // =========================================================================
  async function handleTriggerAR() {
    if (state.isPresenting) return;

    // 1. Bloqueo temprano si se abrió dentro de WhatsApp, Instagram, Facebook, Messenger o TikTok
    if (isInAppWebView()) {
      openDeviceModal('webview');
      return;
    }

    // 2. Comprobar soporte real de WebXR immersive-ar (Android Chrome sobre HTTPS / localhost)
    let supportsImmersiveAR = false;
    if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      try {
        supportsImmersiveAR = await navigator.xr.isSessionSupported('immersive-ar');
      } catch (_err) {
        supportsImmersiveAR = false;
      }
    }

    if (supportsImmersiveAR) {
      try {
        await startWebXRSession();
      } catch (error) {
        console.error('[BIM.AR WebXR] No se pudo iniciar sesión immersive-ar:', error);
        showToast(
          'CÁMARA AR NO DISPONIBLE',
          'Verifica los permisos de cámara y Google Play Services para AR (HTTPS requerido).'
        );
      }
      return;
    }

    // 3. Respaldo nativo para iPhone / iPad Safari mediante USDZExporter + AR Quick Look
    if (isIOSDevice()) {
      await launchIOSQuickLook();
      return;
    }

    // 4. Escritorio (PC sin WebXR ni iOS): abrir modal QR de invitación móvil
    openDeviceModal('desktop-qr');
  }

  // =========================================================================
  // ENLACE DE EVENTOS UI
  // =========================================================================
  shieldHudFromXRSelect();
  syncScaleButtonsUI();

  if (btnTriggerAR) {
    btnTriggerAR.addEventListener('click', handleTriggerAR);
  }

  if (btnRelocateAR) {
    btnRelocateAR.addEventListener('click', () => {
      if (state.isPresenting) {
        enterSurfaceScanMode();
      }
    });
  }

  if (btnExitAR) {
    btnExitAR.addEventListener('click', exitWebXRSession);
  }

  scaleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const denom = Number(btn.getAttribute('data-scale'));
      setPhysicalScale(denom, true);
    });
  });

  if (rotationSliderEl) {
    rotationSliderEl.addEventListener('input', () => {
      setTableRotation(Number(rotationSliderEl.value));
    });
  }

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', closeDeviceModal);
  }

  if (modalBackdropEl) {
    modalBackdropEl.addEventListener('click', (event) => {
      if (event.target === modalBackdropEl) closeDeviceModal();
    });
  }

  if (btnCopyModalUrl) {
    btnCopyModalUrl.addEventListener('click', copyCurrentVisorUrl);
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalBackdropEl?.classList.contains('is-open')) {
      closeDeviceModal();
    }
  });

  // Si se abre directamente desde un WebView social en móvil, mostrar aviso discreto
  if (isInAppWebView()) {
    setTimeout(() => {
      showToast(
        'MODO NAVEGADOR INTEGRADO',
        'Para usar Cámara AR, abre este enlace en Chrome o Safari.',
        4500
      );
    }, 900);
  }

  return {
    getState: () => ({ ...state }),
    triggerAR: handleTriggerAR,
    setPhysicalScale,
    setTableRotation,
    openDeviceModal,
    closeDeviceModal,
    buildUSDZArrayBuffer,
    exitAR: exitWebXRSession
  };
}
