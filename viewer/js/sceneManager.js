/**
 * sceneManager.js — Escena Three.js v0.170.0, Iluminación de Estudio y Cámaras
 * Administra WebGLRenderer (localClipping + sombras suaves), maquetteRoot,
 * shadowFloor en Y=0, cámara inicial Ortográfica Isométrica real (1,1,1),
 * conmutación limpia ISO / PERSP conservando controls.target y vistas rápidas.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const BG_COLOR_3D = 0x272727;
const ISO_DIRECTION = new THREE.Vector3(1, 1, 1).normalize();

export function createSceneManager(containerEl) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_COLOR_3D);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(containerEl.clientWidth, containerEl.clientHeight);
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.xr.enabled = true;

  containerEl.appendChild(renderer.domElement);

  // Jerarquía compatible con Lote 2 (WebXR): maquetteRoot -> [shadowFloor, modelContainer]
  const maquetteRoot = new THREE.Group();
  maquetteRoot.name = 'maquetteRoot';
  scene.add(maquetteRoot);

  const modelContainer = new THREE.Group();
  modelContainer.name = 'modelContainer';
  maquetteRoot.add(modelContainer);

  // Plano receptor de sombra de contacto apoyado exactamente en Y = 0
  const floorGeo = new THREE.PlaneGeometry(140, 140);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.ShadowMaterial({
    color: 0x000000,
    opacity: 0.34
  });
  floorMat.depthWrite = false;

  const shadowFloor = new THREE.Mesh(floorGeo, floorMat);
  shadowFloor.name = 'shadowFloor';
  shadowFloor.position.y = 0;
  shadowFloor.receiveShadow = true;
  maquetteRoot.add(shadowFloor);

  // Iluminación de estudio de maqueta arquitectónica
  const hemiLight = new THREE.HemisphereLight(0xFFFDF8, 0x38383D, 1.18);
  hemiLight.position.set(0, 30, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xFFF7EC, 1.85);
  keyLight.position.set(16, 26, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 2.5;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight(0xD8E2EE, 0.58);
  fillLight.position.set(-18, 14, -15);
  scene.add(fillLight);

  // Cámaras: Ortográfica Isométrica (inicial obligatoria) + Perspectiva
  const initialAspect = Math.max(containerEl.clientWidth, 1) / Math.max(containerEl.clientHeight, 1);
  const orthoCamera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 400);
  const perspCamera = new THREE.PerspectiveCamera(42, initialAspect, 0.1, 400);

  let activeMode = 'iso'; // 'iso' | 'persp'
  let activeCamera = orthoCamera;
  let baseRadius = 11;
  let cameraOrbitDistance = 48;
  const defaultTarget = new THREE.Vector3(0, 3.2, 0);

  const controls = new OrbitControls(activeCamera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.screenSpacePanning = true;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 2;
  controls.maxDistance = 180;
  controls.minZoom = 0.35;
  controls.maxZoom = 8;

  function updateOrthoFrustum(aspect) {
    const frustumExtent = baseRadius * 1.24;
    let halfW;
    let halfH;

    if (aspect >= 1) {
      halfH = frustumExtent;
      halfW = frustumExtent * aspect;
    } else {
      // En pantallas móviles verticales garantiza que el ancho completo de la maqueta entre holgado
      halfW = frustumExtent * 1.04;
      halfH = halfW / Math.max(aspect, 0.35);
    }

    orthoCamera.left = -halfW;
    orthoCamera.right = halfW;
    orthoCamera.top = halfH;
    orthoCamera.bottom = -halfH;
    orthoCamera.near = -cameraOrbitDistance * 3;
    orthoCamera.far = cameraOrbitDistance * 5;
    orthoCamera.updateProjectionMatrix();
  }

  function frameToMasterBox(masterBox) {
    const sphere = masterBox.getBoundingSphere(new THREE.Sphere());
    baseRadius = Math.max(sphere.radius, 1.5);
    cameraOrbitDistance = baseRadius * 4.2;

    defaultTarget.copy(sphere.center);
    // Ligero ajuste óptico hacia la mitad inferior para lectura arquitectónica equilibrada
    defaultTarget.y = masterBox.min.y + (masterBox.max.y - masterBox.min.y) * 0.44;

    // Ajustar frustum de sombras exactamente al volumen de la maqueta + despiece potencial
    const shadowSpan = baseRadius * 2.4;
    keyLight.position.set(baseRadius * 1.7, baseRadius * 2.8, baseRadius * 1.5);
    keyLight.target.position.set(0, 0, 0);
    keyLight.shadow.camera.left = -shadowSpan;
    keyLight.shadow.camera.right = shadowSpan;
    keyLight.shadow.camera.top = shadowSpan * 1.6;
    keyLight.shadow.camera.bottom = -shadowSpan;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = baseRadius * 8;
    keyLight.shadow.camera.updateProjectionMatrix();

    const aspect = Math.max(containerEl.clientWidth, 1) / Math.max(containerEl.clientHeight, 1);
    updateOrthoFrustum(aspect);

    perspCamera.aspect = aspect;
    perspCamera.near = Math.max(0.08, baseRadius * 0.02);
    perspCamera.far = baseRadius * 25;
    perspCamera.updateProjectionMatrix();

    // Posición inicial obligatoria: Isométrica Ortográfica real en dirección (1, 1, 1)
    activeMode = 'iso';
    activeCamera = orthoCamera;
    orthoCamera.zoom = 1;
    orthoCamera.position.copy(defaultTarget).addScaledVector(ISO_DIRECTION, cameraOrbitDistance);
    orthoCamera.lookAt(defaultTarget);
    orthoCamera.updateProjectionMatrix();

    controls.object = orthoCamera;
    controls.target.copy(defaultTarget);
    controls.update();
  }

  function setProjectionMode(mode) {
    if (mode !== 'iso' && mode !== 'persp') return activeMode;
    if (mode === activeMode) return activeMode;

    const currentTarget = controls.target.clone();
    const viewDir = new THREE.Vector3()
      .subVectors(activeCamera.position, currentTarget)
      .normalize();

    if (viewDir.lengthSq() < 0.0001) {
      viewDir.copy(ISO_DIRECTION);
    }

    const halfFovRad = THREE.MathUtils.degToRad(perspCamera.fov * 0.5);

    if (mode === 'persp') {
      const visibleHeight = (orthoCamera.top - orthoCamera.bottom) / orthoCamera.zoom;
      const equivDist = (visibleHeight * 0.5) / Math.tan(halfFovRad);

      perspCamera.position.copy(currentTarget).addScaledVector(viewDir, equivDist);
      perspCamera.up.set(0, 1, 0);
      perspCamera.lookAt(currentTarget);
      perspCamera.updateProjectionMatrix();

      activeCamera = perspCamera;
      activeMode = 'persp';
    } else {
      const currentDist = perspCamera.position.distanceTo(currentTarget);
      const visibleHeight = 2 * currentDist * Math.tan(halfFovRad);
      const fullOrthoHeight = orthoCamera.top - orthoCamera.bottom;

      orthoCamera.zoom = THREE.MathUtils.clamp(fullOrthoHeight / Math.max(visibleHeight, 0.1), 0.35, 8);
      orthoCamera.position.copy(currentTarget).addScaledVector(viewDir, cameraOrbitDistance);
      orthoCamera.up.set(0, 1, 0);
      orthoCamera.lookAt(currentTarget);
      orthoCamera.updateProjectionMatrix();

      activeCamera = orthoCamera;
      activeMode = 'iso';
    }

    controls.object = activeCamera;
    controls.target.copy(currentTarget);
    controls.update();
    return activeMode;
  }

  function setPresetView(preset) {
    if (preset === 'reset') {
      if (activeMode !== 'iso') {
        setProjectionMode('iso');
      }
      controls.target.copy(defaultTarget);
      orthoCamera.zoom = 1;
      orthoCamera.position.copy(defaultTarget).addScaledVector(ISO_DIRECTION, cameraOrbitDistance);
      orthoCamera.up.set(0, 1, 0);
      orthoCamera.lookAt(defaultTarget);
      orthoCamera.updateProjectionMatrix();
      controls.update();
      return activeMode;
    }

    const dir = new THREE.Vector3();
    if (preset === 'iso') {
      dir.copy(ISO_DIRECTION);
    } else if (preset === 'top') {
      // Epsilon en Z evita bloqueo polar en OrbitControls manteniendo lectura de planta pura
      dir.set(0, 1, 0.0012).normalize();
    } else if (preset === 'front') {
      dir.set(0, 0.02, 1).normalize();
    } else {
      dir.copy(ISO_DIRECTION);
    }

    const dist =
      activeMode === 'persp'
        ? Math.max(activeCamera.position.distanceTo(controls.target), baseRadius * 2.4)
        : cameraOrbitDistance;

    controls.target.copy(defaultTarget);
    activeCamera.position.copy(defaultTarget).addScaledVector(dir, dist);
    activeCamera.up.set(0, 1, 0);
    activeCamera.lookAt(defaultTarget);
    if (activeMode === 'iso') {
      orthoCamera.updateProjectionMatrix();
    }
    controls.update();
    return activeMode;
  }

  function restoreStudioShadow() {
    const shadowSpan = baseRadius * 2.4;
    keyLight.position.set(baseRadius * 1.7, baseRadius * 2.8, baseRadius * 1.5);
    keyLight.target.position.set(0, 0, 0);
    keyLight.target.updateMatrixWorld();
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.camera.left = -shadowSpan;
    keyLight.shadow.camera.right = shadowSpan;
    keyLight.shadow.camera.top = shadowSpan * 1.6;
    keyLight.shadow.camera.bottom = -shadowSpan;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = baseRadius * 8;
    keyLight.shadow.camera.updateProjectionMatrix();
  }

  function updateShadowForAR({ isAR, anchorPosition, scaleFactor = 1 }) {
    if (!isAR || !anchorPosition) {
      restoreStudioShadow();
      return;
    }

    const s = Math.max(scaleFactor, 0.0005);
    const arRadius = Math.max(baseRadius * s, 0.015);
    const arSpan = Math.max(arRadius * 2.5, 0.04);

    keyLight.target.position.copy(anchorPosition);
    keyLight.target.updateMatrixWorld();
    keyLight.position.set(
      anchorPosition.x + arRadius * 1.7,
      anchorPosition.y + arRadius * 2.8,
      anchorPosition.z + arRadius * 1.5
    );
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = Math.max(0.02 * s, 0.00005);
    keyLight.shadow.camera.left = -arSpan;
    keyLight.shadow.camera.right = arSpan;
    keyLight.shadow.camera.top = arSpan * 1.6;
    keyLight.shadow.camera.bottom = -arSpan;
    keyLight.shadow.camera.near = Math.max(arRadius * 0.1, 0.005);
    keyLight.shadow.camera.far = Math.max(arRadius * 8.5, 0.5);
    keyLight.shadow.camera.updateProjectionMatrix();
  }

  function setARBackgroundMode(isAR) {
    if (isAR) {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      renderer.setClearAlpha(0);
      controls.enabled = false;
    } else {
      renderer.setClearColor(BG_COLOR_3D, 1);
      renderer.setClearAlpha(1);
      scene.background = new THREE.Color(BG_COLOR_3D);
      controls.enabled = true;
      controls.update();
      restoreStudioShadow();
    }
  }

  function handleResize() {
    if (renderer.xr.isPresenting) return;
    const width = Math.max(containerEl.clientWidth, 1);
    const height = Math.max(containerEl.clientHeight, 1);
    const aspect = width / height;

    renderer.setSize(width, height);
    updateOrthoFrustum(aspect);

    perspCamera.aspect = aspect;
    perspCamera.updateProjectionMatrix();
  }

  window.addEventListener('resize', handleResize);

  const renderCallbacks = new Set();

  renderer.setAnimationLoop((timestamp, xrFrame) => {
    if (!renderer.xr.isPresenting) {
      controls.update();
    }
    renderCallbacks.forEach((cb) => cb(timestamp, xrFrame));
    renderer.render(scene, activeCamera);
  });

  return {
    scene,
    renderer,
    maquetteRoot,
    modelContainer,
    shadowFloor,
    controls,
    getActiveCamera: () => activeCamera,
    getProjectionMode: () => activeMode,
    frameToMasterBox,
    setProjectionMode,
    setPresetView,
    setARBackgroundMode,
    updateShadowForAR,
    onTick: (cb) => renderCallbacks.add(cb),
    offTick: (cb) => renderCallbacks.delete(cb),
    dispose: () => {
      window.removeEventListener('resize', handleResize);
      renderer.setAnimationLoop(null);
      controls.dispose();
      renderer.dispose();
    }
  };
}
