/**
 * toolsController.js — Controlador de Estilos Visuales, Cortes Macizos X/Y/Z y Despiece
 * 1. Estilos:
 *    - 'clay' (MAQUETA BLANCA): #F2EFE9 mate (roughness 0.9, metalness 0.04) + aristas.
 *    - 'specialty' (ESPECIALIDAD): color según manifest.json + modo fantasma en ARQ
 *      (opacity: ghostOpacity, depthWrite: false) cuando EST o MEP están visibles.
 *    - 'textures' (TEXTURAS): restaura userData.originalMaterial y oculta aristas.
 * 2. Cortes dinámicos X, Y (Planta), Z:
 *    - 3 THREE.Plane en renderer.clippingPlanes interpolados en mundo con margen +2% al 100%.
 *    - Sincroniza visibilidad del segundo pase BackSide (#1D1D1D) para lectura maciza.
 * 3. Despiece vertical según explodeOrder + chips de visibilidad por vínculo.
 */

import * as THREE from 'three';

export function createToolsController({
  renderer,
  maquetteRoot,
  modelContainer,
  disciplineRecords
}) {
  const rootAnchor = maquetteRoot || modelContainer.parent || modelContainer;
  // Materiales compartidos para estilo Maqueta Blanca (Clay)
  const claySolidMaterial = new THREE.MeshStandardMaterial({
    color: 0xF2EFE9,
    roughness: 0.9,
    metalness: 0.04
  });

  const clayGlassMaterial = new THREE.MeshStandardMaterial({
    color: 0xECEAE2,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });

  // Materiales por especialidad (sólido y fantasma) pre-instanciados según manifest.json
  const specialtyMaterials = new Map();
  disciplineRecords.forEach((rec) => {
    const baseColor = new THREE.Color(rec.color || '#EAE4DA');
    const ghostAlpha = typeof rec.ghostOpacity === 'number' ? rec.ghostOpacity : 1.0;

    specialtyMaterials.set(rec.code, {
      solid: new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.78,
        metalness: 0.06
      }),
      ghost: new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.72,
        metalness: 0.04,
        transparent: true,
        opacity: ghostAlpha,
        depthWrite: false
      }),
      glass: new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.2,
        metalness: 0.08,
        transparent: true,
        opacity: Math.min(ghostAlpha, 0.28),
        depthWrite: false
      })
    });
  });

  // Calcular cajas locales base por especialidad en el espacio de modelContainer
  modelContainer.updateMatrixWorld(true);
  const invContainerMatrix = modelContainer.matrixWorld.clone().invert();

  disciplineRecords.forEach((rec) => {
    const localBox = new THREE.Box3();
    rec.meshes.forEach((mesh) => {
      if (!mesh.geometry) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const meshBox = mesh.geometry.boundingBox.clone();
      const relMatrix = new THREE.Matrix4().multiplyMatrices(invContainerMatrix, mesh.matrixWorld);
      meshBox.applyMatrix4(relMatrix);
      localBox.union(meshBox);
    });
    rec.localBaseBox = localBox;
  });

  const baseLocalUnion = new THREE.Box3();
  disciplineRecords.forEach((rec) => {
    if (!rec.localBaseBox.isEmpty()) {
      baseLocalUnion.union(rec.localBaseBox);
    }
  });
  const baseHeight = Math.max(baseLocalUnion.max.y - baseLocalUnion.min.y, 1.0);

  // Planos de corte locales y de mundo (X, Y Planta, Z)
  const localPlanes = {
    x: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
    y: new THREE.Plane(new THREE.Vector3(0, -1, 0), 100),
    z: new THREE.Plane(new THREE.Vector3(0, 0, -1), 100)
  };

  const worldPlanes = {
    x: new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100),
    y: new THREE.Plane(new THREE.Vector3(0, -1, 0), 100),
    z: new THREE.Plane(new THREE.Vector3(0, 0, -1), 100)
  };

  renderer.clippingPlanes = [worldPlanes.x, worldPlanes.y, worldPlanes.z];

  const state = {
    style: 'clay', // 'clay' | 'specialty' | 'textures'
    cuts: { x: 1.0, y: 1.0, z: 1.0 }, // 0.0 a 1.0 (1.0 = 100% sin recortar)
    explode: 0.0 // 0.0 a 1.0
  };

  function shouldDisciplineGhost(rec) {
    if (state.style !== 'specialty') return false;
    const ghostOpacity = typeof rec.ghostOpacity === 'number' ? rec.ghostOpacity : 1.0;
    if (ghostOpacity >= 0.999) return false;

    // Cuando EST o MEP (o cualquier vínculo técnico no fantasma) esté visible, ARQ entra en modo fantasma
    return disciplineRecords.some(
      (other) => other.code !== rec.code && other.visible && (other.ghostOpacity ?? 1.0) >= 0.999
    );
  }

  function syncBackCapsVisibility() {
    const anyCutActive =
      state.cuts.x < 0.998 || state.cuts.y < 0.998 || state.cuts.z < 0.998;

    disciplineRecords.forEach((rec) => {
      const isGhosted = shouldDisciplineGhost(rec);
      rec.meshes.forEach((mesh) => {
        if (!mesh.userData.backCapMesh) return;
        const isGlass = Boolean(mesh.userData.isGlass);
        mesh.userData.backCapMesh.visible = anyCutActive && !isGhosted && !isGlass;
      });
    });
  }

  function applyStyle(styleName = state.style) {
    state.style = styleName;

    disciplineRecords.forEach((rec) => {
      const specMats = specialtyMaterials.get(rec.code);
      const isGhosted = shouldDisciplineGhost(rec);

      rec.meshes.forEach((mesh) => {
        const isGlass = Boolean(mesh.userData.isGlass);

        if (styleName === 'clay') {
          mesh.material = isGlass ? clayGlassMaterial : claySolidMaterial;
        } else if (styleName === 'specialty') {
          if (isGlass) {
            mesh.material = specMats.glass;
          } else {
            mesh.material = isGhosted ? specMats.ghost : specMats.solid;
          }
        } else {
          // 'textures': restaura el material original de carga / procedural
          mesh.material = mesh.userData.originalMaterial;
        }

        // En modo fantasma de ARQ desactivar sombra proyectada opaca para no oscurecer EST/MEP
        mesh.castShadow = !isGlass && !isGhosted;

        if (mesh.userData.edgeLines) {
          if (styleName === 'textures') {
            mesh.userData.edgeLines.visible = false;
          } else {
            mesh.userData.edgeLines.visible = true;
          }
        }
      });
    });

    syncBackCapsVisibility();
  }

  function updateClippingPlanes() {
    rootAnchor.updateMatrixWorld(true);

    // 1. Calcular caja actual en el espacio local de modelContainer (incluyendo DESPIECE)
    const currentContainerBox = new THREE.Box3();
    disciplineRecords.forEach((rec) => {
      if (rec.localBaseBox.isEmpty()) return;
      const offsetY = rec.group.position.y - rec.baseY;
      const shifted = rec.localBaseBox.clone();
      shifted.min.y += offsetY;
      shifted.max.y += offsetY;
      currentContainerBox.union(shifted);
    });

    if (currentContainerBox.isEmpty()) return;

    // 2. Pasar al espacio local de maquetteRoot (incorpora el centrado único masterBox)
    const currentRootLocalBox =
      rootAnchor === modelContainer
        ? currentContainerBox
        : currentContainerBox.clone().applyMatrix4(modelContainer.matrix);

    const size = currentRootLocalBox.getSize(new THREE.Vector3());

    // Interpolación con margen +2% al 100% para evitar cortes residuales en bordes exteriores
    const marginX = Math.max(size.x * 0.02, 0.05);
    const marginY = Math.max(size.y * 0.02, 0.05);
    const marginZ = Math.max(size.z * 0.02, 0.05);

    const constX = THREE.MathUtils.lerp(
      currentRootLocalBox.min.x - marginX * 0.4,
      currentRootLocalBox.max.x + marginX,
      state.cuts.x
    );
    const constY = THREE.MathUtils.lerp(
      currentRootLocalBox.min.y - marginY * 0.4,
      currentRootLocalBox.max.y + marginY,
      state.cuts.y
    );
    const constZ = THREE.MathUtils.lerp(
      currentRootLocalBox.min.z - marginZ * 0.4,
      currentRootLocalBox.max.z + marginZ,
      state.cuts.z
    );

    localPlanes.x.setComponents(-1, 0, 0, constX);
    localPlanes.y.setComponents(0, -1, 0, constY);
    localPlanes.z.setComponents(0, 0, -1, constZ);

    // 3. Transformar por maquetteRoot.matrixWorld (alineación exacta tras posar, escalar y rotar en mesa AR)
    worldPlanes.x.copy(localPlanes.x).applyMatrix4(rootAnchor.matrixWorld);
    worldPlanes.y.copy(localPlanes.y).applyMatrix4(rootAnchor.matrixWorld);
    worldPlanes.z.copy(localPlanes.z).applyMatrix4(rootAnchor.matrixWorld);

    syncBackCapsVisibility();
  }

  function setCut(axis, normalizedValue) {
    if (!['x', 'y', 'z'].includes(axis)) return;
    state.cuts[axis] = THREE.MathUtils.clamp(normalizedValue, 0, 1);
    updateClippingPlanes();
  }

  function resetCuts() {
    state.cuts.x = 1.0;
    state.cuts.y = 1.0;
    state.cuts.z = 1.0;
    updateClippingPlanes();
  }

  function setExplode(normalizedValue) {
    state.explode = THREE.MathUtils.clamp(normalizedValue, 0, 1);
    const stepDistance = baseHeight * 0.86;

    disciplineRecords.forEach((rec) => {
      const order = typeof rec.explodeOrder === 'number' ? rec.explodeOrder : 0;
      rec.group.position.y = rec.baseY + state.explode * order * stepDistance;
    });

    updateClippingPlanes();
  }

  function setDisciplineVisibility(code, isVisible) {
    const target = disciplineRecords.find((rec) => rec.code === code);
    if (!target) return false;
    target.visible = Boolean(isVisible);
    target.group.visible = target.visible;

    // Reevaluar modo fantasma de ARQ si estamos en estilo ESPECIALIDAD
    if (state.style === 'specialty') {
      applyStyle('specialty');
    } else {
      syncBackCapsVisibility();
    }
    return target.visible;
  }

  function toggleDiscipline(code) {
    const target = disciplineRecords.find((rec) => rec.code === code);
    if (!target) return false;
    return setDisciplineVisibility(code, !target.visible);
  }

  // Inicializar en estilo Maqueta Blanca (Clay) y cortes al 100%
  applyStyle('clay');
  updateClippingPlanes();

  return {
    getState: () => ({ ...state, cuts: { ...state.cuts } }),
    applyStyle,
    setCut,
    resetCuts,
    setExplode,
    setDisciplineVisibility,
    toggleDiscipline,
    updateClippingPlanes
  };
}
