/**
 * modelLoader.js — Cargador BIM GLB Draco + Maqueta Demo Procedural
 * - Si discipline.file termina en '.glb': carga con GLTFLoader + DRACOLoader desde CDN.
 * - Si discipline.file === 'procedural': genera un pabellón arquitectónico contemporáneo
 *   de 2 niveles (~14m x 10m x 7m) separado en EST, ARQ y MEP.
 * - Aplica UNA SOLA alineación global masterBox sobre modelContainer (X/Z centrados en 0,
 *   min.y apoyado exactamente en 0).
 * - Genera EdgesGeometry (28°, #1D1D1D, opacidad 0.24) si totalTriangles < 150000 y
 *   pase interior BackSide (#1D1D1D, roughness 1) para secciones de corte macizas.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const DRACO_DECODER_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';
const MAX_TRIANGLES_FOR_EDGES = 150000;

function addBox(parent, w, h, d, x, y, z, material, extraUserData = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  Object.assign(mesh.userData, extraUserData);
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radius, length, x, y, z, material, axis = 'y', extraUserData = {}) {
  const geo = new THREE.CylinderGeometry(radius, radius, length, 16);
  const mesh = new THREE.Mesh(geo, material);
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  Object.assign(mesh.userData, extraUserData);
  parent.add(mesh);
  return mesh;
}

/**
 * Construye las 3 especialidades coordinadas del Pabellón Modular Demo (~14m x 10m x 7m)
 * en coordenadas compartidas de proyecto (cota 0.00 = N.P.T. Planta Baja, zapatas hasta -0.75m).
 */
function buildProceduralPavilionGroups() {
  // Materiales originales realistas para el modo TEXTURAS
  const mats = {
    concreteFooting: new THREE.MeshStandardMaterial({ color: 0x6D7278, roughness: 0.92, metalness: 0.05 }),
    concreteStruct: new THREE.MeshStandardMaterial({ color: 0x8A9096, roughness: 0.84, metalness: 0.06 }),
    concreteSlab: new THREE.MeshStandardMaterial({ color: 0x999EA3, roughness: 0.86, metalness: 0.04 }),

    travertineWall: new THREE.MeshStandardMaterial({ color: 0xDFD7C8, roughness: 0.78, metalness: 0.03 }),
    plasterInterior: new THREE.MeshStandardMaterial({ color: 0xECE8DF, roughness: 0.85, metalness: 0.02 }),
    darkMullion: new THREE.MeshStandardMaterial({ color: 0x2D3033, roughness: 0.45, metalness: 0.65 }),
    warmTimber: new THREE.MeshStandardMaterial({ color: 0xA97C50, roughness: 0.65, metalness: 0.06 }),
    archGlass: new THREE.MeshStandardMaterial({
      color: 0xB9D2DC,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    }),

    hvacSteel: new THREE.MeshStandardMaterial({ color: 0xAEB6BE, roughness: 0.36, metalness: 0.72 }),
    sanitaryPipe: new THREE.MeshStandardMaterial({ color: 0x4F7C96, roughness: 0.45, metalness: 0.25 }),
    cableTrayGold: new THREE.MeshStandardMaterial({ color: 0xC59B5F, roughness: 0.42, metalness: 0.58 })
  };

  const groups = {
    EST: new THREE.Group(),
    ARQ: new THREE.Group(),
    MEP: new THREE.Group()
  };

  // Grilla estructural 4 x 3 = 12 columnas (+ voladizo en +X hasta +7.6m -> ~14m totales)
  const gridX = [-5.4, -1.8, 1.8, 5.4];
  const gridZ = [-4.0, 0.0, 4.0];

  // =========================================================================
  // 1. ESTRUCTURAS (EST): Zapatas, 12 columnas, vigas y losas con vanos
  // =========================================================================
  const est = groups.EST;

  // 12 Zapatas aisladas + pedestales + 12 columnas de 2 niveles
  gridX.forEach((gx) => {
    gridZ.forEach((gz) => {
      // Zapata aislada (-0.75 a -0.35)
      addBox(est, 1.35, 0.4, 1.35, gx, -0.55, gz, mats.concreteFooting);
      // Pedestal / dado (-0.35 a 0.00)
      addBox(est, 0.56, 0.35, 0.56, gx, -0.175, gz, mats.concreteFooting);
      // Columna continua de hormigón armado (0.00 a 6.40)
      addBox(est, 0.34, 6.4, 0.34, gx, 3.2, gz, mats.concreteStruct);
    });
  });

  // Losa de cimentación / piso Planta Baja (-0.02 a +0.20) — ~12.4m x 9.6m
  addBox(est, 12.4, 0.22, 9.6, 0.0, 0.09, 0.0, mats.concreteSlab);

  // Vigas longitudinales (eje X) Nivel Entrepiso (Y=3.02) incluyendo voladizo +2.1m al Este
  gridZ.forEach((gz) => {
    addBox(est, 13.3, 0.36, 0.28, 0.95, 3.02, gz, mats.concreteStruct);
  });
  // Vigas transversales (eje Z) Nivel Entrepiso + viga de borde de voladizo en X = 7.45
  [...gridX, 7.45].forEach((gx) => {
    addBox(est, 0.28, 0.36, 8.3, gx, 3.02, 0.0, mats.concreteStruct);
  });

  // Losa estructural Nivel 2 (Y = 3.20 a 3.42) con VANO DE ESCALERA en X:[-1.6, 1.6], Z:[-3.8, -0.6]
  // Franja Sur completa (Z: -0.6 a +4.6, incluye voladizo hasta X = +7.75)
  addBox(est, 13.75, 0.22, 5.2, 0.875, 3.31, 2.0, mats.concreteSlab);
  // Paño Noroeste (X: -6.0 a -1.6, Z: -4.6 a -0.6)
  addBox(est, 4.4, 0.22, 4.0, -3.8, 3.31, -2.6, mats.concreteSlab);
  // Paño Noreste + voladizo (X: +1.6 a +7.75, Z: -4.6 a -0.6)
  addBox(est, 6.15, 0.22, 4.0, 4.675, 3.31, -2.6, mats.concreteSlab);
  // Franja borde Norte tras escalera (X: -1.6 a +1.6, Z: -4.6 a -3.8)
  addBox(est, 3.2, 0.22, 0.8, 0.0, 3.31, -4.2, mats.concreteSlab);

  // Vigas de Cubierta (Y = 6.22)
  gridZ.forEach((gz) => {
    addBox(est, 11.4, 0.34, 0.28, 0.0, 6.22, gz, mats.concreteStruct);
  });
  gridX.forEach((gx) => {
    addBox(est, 0.28, 0.34, 8.3, gx, 6.22, 0.0, mats.concreteStruct);
  });

  // Losa estructural de Cubierta (Y = 6.40 a 6.62) con VANO DE LUCERNARIO central X:[-1.5, 2.2], Z:[-1.6, 1.6]
  // Franja Norte cubierta (Z: -4.65 a -1.6)
  addBox(est, 12.1, 0.22, 3.05, 0.05, 6.51, -3.125, mats.concreteSlab);
  // Franja Sur cubierta (Z: +1.6 a +4.65)
  addBox(est, 12.1, 0.22, 3.05, 0.05, 6.51, 3.125, mats.concreteSlab);
  // Paño Oeste lucernario (X: -6.0 a -1.5, Z: -1.6 a +1.6)
  addBox(est, 4.5, 0.22, 3.2, -3.75, 6.51, 0.0, mats.concreteSlab);
  // Paño Este lucernario (X: +2.2 a +6.1, Z: -1.6 a +1.6)
  addBox(est, 3.9, 0.22, 3.2, 4.15, 6.51, 0.0, mats.concreteSlab);

  // =========================================================================
  // 2. ARQUITECTURA (ARQ): Muros con vanos, escalera, voladizo, lucernario y vidrio
  // =========================================================================
  const arq = groups.ARQ;

  // --- Planta Baja (Y = 0.20 a 3.20) ---
  // Muro Oeste ciego arquitectónico con rasgado superior
  addBox(arq, 0.24, 2.35, 8.6, -5.65, 1.375, 0.0, mats.travertineWall);
  addBox(arq, 0.18, 0.65, 8.4, -5.65, 2.875, 0.0, mats.archGlass, { isGlass: true });

  // Fachada Norte PB: tramos macizos + gran ventanal corrido central
  addBox(arq, 3.4, 3.0, 0.24, -4.05, 1.7, -4.3, mats.travertineWall);
  addBox(arq, 3.2, 3.0, 0.24, 4.15, 1.7, -4.3, mats.travertineWall);
  // Antepecho y dintel ventanal Norte PB
  addBox(arq, 5.1, 0.75, 0.24, 0.1, 0.575, -4.3, mats.travertineWall);
  addBox(arq, 5.1, 0.45, 0.24, 0.1, 2.975, -4.3, mats.travertineWall);
  addBox(arq, 5.0, 1.8, 0.08, 0.1, 1.85, -4.3, mats.archGlass, { isGlass: true });

  // Fachada Sur PB: pórtico de acceso + paño vidriado de galería
  addBox(arq, 3.8, 3.0, 0.24, -3.85, 1.7, 4.3, mats.travertineWall);
  addBox(arq, 7.6, 0.42, 0.24, 1.85, 2.99, 4.3, mats.travertineWall); // dintel corrido
  addBox(arq, 5.2, 2.58, 0.08, 3.0, 1.49, 4.3, mats.archGlass, { isGlass: true });
  // Carpinterías verticales fachada Sur PB
  [-0.2, 1.4, 3.0, 4.6].forEach((mx) => {
    addBox(arq, 0.07, 2.58, 0.12, mx, 1.49, 4.3, mats.darkMullion);
  });

  // Fachada Este PB (retranqueada bajo el gran voladizo superior)
  addBox(arq, 0.24, 3.0, 2.8, 5.55, 1.7, -2.9, mats.travertineWall);
  addBox(arq, 0.08, 2.6, 5.6, 5.55, 1.5, 1.3, mats.archGlass, { isGlass: true });
  addBox(arq, 0.24, 0.4, 5.8, 5.55, 3.0, 1.3, mats.travertineWall);

  // Tabiquería interior PB (núcleo húmedo/técnico en cuadrante Noroeste con vano de puerta)
  addBox(arq, 0.18, 3.0, 3.5, -2.25, 1.7, -2.45, mats.plasterInterior);
  addBox(arq, 1.9, 3.0, 0.18, -4.6, 1.7, -0.75, mats.plasterInterior);
  addBox(arq, 1.3, 0.75, 0.18, -2.9, 2.825, -0.75, mats.plasterInterior); // dintel puerta núcleo

  // --- Escalera Interior de 2 tramos con descanso (X: -1.4 a +1.4, Z: -3.55 a -0.95) ---
  // Descanso intermedio a Y = 1.80
  addBox(arq, 1.25, 0.14, 2.3, 0.85, 1.8, -2.25, mats.warmTimber);
  // Zancas estructurales metálicas y 7 peldaños tramo 1 (sube hacia +X)
  addBox(arq, 2.1, 0.14, 0.1, -0.65, 0.98, -2.95, mats.darkMullion);
  for (let i = 0; i < 7; i += 1) {
    const stepX = -1.45 + i * 0.28;
    const stepY = 0.4 + i * 0.2;
    addBox(arq, 0.28, 0.07, 1.0, stepX, stepY, -2.85, mats.warmTimber);
  }
  // Tramo 2 (regresa desde descanso hacia -X hasta Y = 3.40)
  addBox(arq, 2.1, 0.14, 0.1, -0.65, 2.58, -1.55, mats.darkMullion);
  for (let i = 0; i < 7; i += 1) {
    const stepX = 0.15 - i * 0.28;
    const stepY = 2.02 + i * 0.2;
    addBox(arq, 0.28, 0.07, 1.0, stepX, stepY, -1.65, mats.warmTimber);
  }
  // Baranda interior minimalista alrededor del vano
  addBox(arq, 3.1, 0.95, 0.06, 0.0, 3.9, -0.58, mats.archGlass, { isGlass: true });
  addBox(arq, 3.15, 0.06, 0.08, 0.0, 4.38, -0.58, mats.darkMullion);

  // --- Nivel 2 + Volumen en Voladizo (Y = 3.42 a 6.40) ---
  // Muros Nivel 2 Oeste, Norte y Sur
  addBox(arq, 0.24, 2.98, 9.0, -5.65, 4.91, 0.0, mats.travertineWall);
  addBox(arq, 11.4, 2.98, 0.24, 0.05, 4.91, -4.45, mats.travertineWall);

  // Muro Sur Nivel 2 con ventana apaisada continua
  addBox(arq, 11.2, 0.95, 0.24, -0.05, 3.895, 4.45, mats.travertineWall);
  addBox(arq, 11.2, 0.58, 0.24, -0.05, 6.11, 4.45, mats.travertineWall);
  addBox(arq, 11.0, 1.45, 0.08, -0.05, 5.095, 4.45, mats.archGlass, { isGlass: true });

  // Galería en Voladizo Nivel 2 (X = +5.65 a +7.75): faldón, baranda de vidrio y celosías
  // Faldón arquitectónico perimetral del voladizo y cubierta ligera propia del mirador
  addBox(arq, 2.15, 0.36, 9.2, 6.68, 3.34, 0.0, mats.travertineWall);
  addBox(arq, 2.15, 0.24, 9.2, 6.68, 6.5, 0.0, mats.travertineWall);
  // Vidrio frontal panorámico del voladizo Este
  addBox(arq, 0.08, 2.86, 8.8, 7.66, 4.95, 0.0, mats.archGlass, { isGlass: true });
  // Serie de celosías verticales arquitectónicas (brise-soleil de madera) en el voladizo
  for (let lz = -3.8; lz <= 3.8; lz += 0.76) {
    addBox(arq, 0.22, 2.86, 0.07, 7.74, 4.95, lz, mats.warmTimber);
  }

  // Tabiquería interior Nivel 2 (continuidad de núcleo técnico + sala de estudio)
  addBox(arq, 0.18, 2.98, 3.4, -2.25, 4.91, -2.6, mats.plasterInterior);
  addBox(arq, 3.4, 2.98, 0.18, -3.95, 4.91, 0.85, mats.plasterInterior);

  // --- Cubierta: Parapeto Perimetral + Lucernario Central (Y = 6.62 a 7.18) ---
  addBox(arq, 12.1, 0.34, 0.22, 0.05, 6.79, -4.54, mats.travertineWall);
  addBox(arq, 12.1, 0.34, 0.22, 0.05, 6.79, 4.54, mats.travertineWall);
  addBox(arq, 0.22, 0.34, 8.86, -5.89, 6.79, 0.0, mats.travertineWall);

  // Brocal y carpintería del Lucernario (X: -1.55 a +2.25, Z: -1.65 a +1.65)
  addBox(arq, 3.96, 0.36, 0.16, 0.35, 6.8, -1.65, mats.darkMullion);
  addBox(arq, 3.96, 0.36, 0.16, 0.35, 6.8, 1.65, mats.darkMullion);
  addBox(arq, 0.16, 0.36, 3.14, -1.55, 6.8, 0.0, mats.darkMullion);
  addBox(arq, 0.16, 0.36, 3.14, 2.25, 6.8, 0.0, mats.darkMullion);
  // Costillas intermedias y paño superior translúcido del lucernario
  [-0.3, 1.0].forEach((ribX) => {
    addBox(arq, 0.08, 0.12, 3.2, ribX, 7.02, 0.0, mats.darkMullion);
  });
  addBox(arq, 3.84, 0.08, 3.24, 0.35, 7.04, 0.0, mats.archGlass, { isGlass: true });

  // =========================================================================
  // 3. INSTALACIONES (MEP): Ductos HVAC bajo losa, montantes sanitarias y bandejas
  // =========================================================================
  const mep = groups.MEP;

  // Unidad manejadora compacta de climatización en cubierta + pleno vertical en núcleo
  addBox(mep, 1.45, 0.78, 1.15, -3.8, 7.01, -2.9, mats.hvacSteel);
  addBox(mep, 0.52, 6.4, 0.42, -3.1, 3.6, -2.9, mats.hvacSteel);

  // Red horizontal de ductos HVAC bajo losa Planta Baja (Y = 2.68)
  addBox(mep, 8.8, 0.28, 0.46, 1.1, 2.68, 0.9, mats.hvacSteel); // troncal PB
  [-1.2, 1.8, 4.4].forEach((bx) => {
    addBox(mep, 0.34, 0.22, 4.6, bx, 2.68, 1.4, mats.hvacSteel);
    // Difusores inferiores
    addBox(mep, 0.44, 0.08, 0.44, bx, 2.52, 3.2, mats.hvacSteel);
  });

  // Red horizontal de ductos HVAC bajo losa Nivel 2 (Y = 5.88, llega hasta el voladizo)
  addBox(mep, 10.2, 0.28, 0.46, 1.8, 5.88, 1.1, mats.hvacSteel);
  [-0.8, 2.6, 5.8].forEach((bx) => {
    addBox(mep, 0.32, 0.22, 4.4, bx, 5.88, 1.3, mats.hvacSteel);
    addBox(mep, 0.44, 0.08, 0.44, bx, 5.72, 3.1, mats.hvacSteel);
  });

  // Montantes verticales sanitarias y pluviales en núcleo húmedo + colector enterrado
  addCylinder(mep, 0.09, 7.35, -4.65, 3.25, -3.45, mats.sanitaryPipe, 'y');
  addCylinder(mep, 0.075, 7.15, -4.15, 3.15, -3.45, mats.sanitaryPipe, 'y');
  // Colector horizontal inferior (-0.42m) y ramales húmedos por nivel
  addCylinder(mep, 0.095, 5.6, -2.1, -0.42, -3.45, mats.sanitaryPipe, 'x');
  addCylinder(mep, 0.065, 2.9, -4.4, 2.85, -2.1, mats.sanitaryPipe, 'z');
  addCylinder(mep, 0.065, 2.9, -4.4, 6.02, -2.1, mats.sanitaryPipe, 'z');

  // Tablero eléctrico general + bandejas portacables horizontales y montante eléctrica
  addBox(mep, 0.35, 1.45, 0.85, -5.25, 1.25, -1.8, mats.cableTrayGold);
  addBox(mep, 0.16, 4.8, 0.28, -5.1, 3.45, -1.8, mats.cableTrayGold);
  // Bandejas eléctricas principales bajo losa PB y Nivel 2
  addBox(mep, 9.4, 0.07, 0.32, -0.3, 2.74, -0.25, mats.cableTrayGold);
  addBox(mep, 11.2, 0.07, 0.32, 0.6, 5.94, -0.25, mats.cableTrayGold);

  return groups;
}

function resolveDisciplineGlbUrl(fileValue, manifestUrl) {
  if (/^(https?:)?\/\//i.test(fileValue) || fileValue.startsWith('./') || fileValue.startsWith('../')) {
    return fileValue;
  }
  const baseDir = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
  return `${baseDir}${fileValue}`;
}

function countMeshTriangles(mesh) {
  const geo = mesh.geometry;
  if (!geo) return 0;
  if (geo.index) return Math.floor(geo.index.count / 3);
  const pos = geo.attributes && geo.attributes.position;
  return pos ? Math.floor(pos.count / 3) : 0;
}

export async function loadProjectModels({ manifest, manifestUrl, modelContainer }) {
  // Limpiar cualquier carga previa
  while (modelContainer.children.length > 0) {
    modelContainer.remove(modelContainer.children[0]);
  }
  modelContainer.position.set(0, 0, 0);
  modelContainer.rotation.set(0, 0, 0);
  modelContainer.scale.set(1, 1, 1);

  const disciplines = Array.isArray(manifest.disciplines) ? manifest.disciplines : [];
  const needsProcedural = disciplines.some((d) => d.file === 'procedural');
  const needsGlb = disciplines.some((d) => typeof d.file === 'string' && d.file.toLowerCase().endsWith('.glb'));

  const proceduralGroups = needsProcedural ? buildProceduralPavilionGroups() : null;

  let gltfLoader = null;
  let dracoLoader = null;
  if (needsGlb) {
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_CDN);
    gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);
  }

  const disciplineRecords = [];

  for (const disc of disciplines) {
    let group;

    if (disc.file === 'procedural') {
      group = proceduralGroups[disc.code] || new THREE.Group();
    } else if (typeof disc.file === 'string' && disc.file.toLowerCase().endsWith('.glb')) {
      const glbUrl = resolveDisciplineGlbUrl(disc.file, manifestUrl);
      const gltf = await gltfLoader.loadAsync(glbUrl);
      group = gltf.scene || new THREE.Group();
    } else {
      group = new THREE.Group();
    }

    group.name = `discipline-${disc.code}`;
    group.userData.discipline = disc;
    modelContainer.add(group);

    // Recolectar mallas primarias antes de anexar hijos auxiliares (aristas / BackSide)
    const meshes = [];
    group.traverse((child) => {
      if (child.isMesh) {
        // Detectar materiales translúcidos provenientes de GLB de Revit si existen
        if (child.material && child.material.transparent && child.material.opacity < 0.65) {
          child.userData.isGlass = true;
        }
        meshes.push(child);
      }
    });

    disciplineRecords.push({
      ...disc,
      group,
      meshes,
      visible: true,
      baseY: group.position.y
    });
  }

  if (dracoLoader) {
    dracoLoader.dispose();
  }

  // =========================================================================
  // ALINEACIÓN GLOBAL OBLIGATORIA masterBox (UNA SOLA VEZ SOBRE modelContainer)
  // =========================================================================
  modelContainer.updateMatrixWorld(true);
  const rawMasterBox = new THREE.Box3().setFromObject(modelContainer);

  if (!rawMasterBox.isEmpty()) {
    const rawCenter = rawMasterBox.getCenter(new THREE.Vector3());
    modelContainer.position.set(-rawCenter.x, -rawMasterBox.min.y, -rawCenter.z);
    modelContainer.updateMatrixWorld(true);
  }

  const masterBox = new THREE.Box3().setFromObject(modelContainer);

  // Contabilizar triángulos totales del proyecto
  let totalTriangles = 0;
  disciplineRecords.forEach((rec) => {
    rec.meshes.forEach((mesh) => {
      totalTriangles += countMeshTriangles(mesh);
    });
  });

  const enableEdges = totalTriangles < MAX_TRIANGLES_FOR_EDGES;

  const sharedEdgeMaterial = new THREE.LineBasicMaterial({
    color: 0x1D1D1D,
    transparent: true,
    opacity: 0.24
  });

  // Material interior sólido oscuro (#1D1D1D, roughness: 1) para cortes sin muros huecos
  const sharedBackCapMaterial = new THREE.MeshStandardMaterial({
    color: 0x1D1D1D,
    roughness: 1.0,
    metalness: 0.0,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1
  });

  disciplineRecords.forEach((rec) => {
    rec.meshes.forEach((mesh) => {
      mesh.userData.originalMaterial = mesh.material;
      mesh.userData.disciplineCode = rec.code;

      const isGlass = Boolean(mesh.userData.isGlass);
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = true;

      if (enableEdges && !isGlass && mesh.geometry) {
        const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 28);
        const edgeLines = new THREE.LineSegments(edgesGeo, sharedEdgeMaterial);
        edgeLines.name = 'archEdgeLines';
        edgeLines.userData.isEdgeLine = true;
        edgeLines.raycast = () => {};
        mesh.add(edgeLines);
        mesh.userData.edgeLines = edgeLines;
      }

      if (!isGlass && mesh.geometry) {
        const backCapMesh = new THREE.Mesh(mesh.geometry, sharedBackCapMaterial);
        backCapMesh.name = 'sectionBackCap';
        backCapMesh.userData.isBackCap = true;
        backCapMesh.castShadow = false;
        backCapMesh.receiveShadow = false;
        backCapMesh.visible = false; // Activado dinámicamente por toolsController al cortar
        backCapMesh.raycast = () => {};
        mesh.add(backCapMesh);
        mesh.userData.backCapMesh = backCapMesh;
      }
    });
  });

  return {
    disciplineRecords,
    masterBox,
    totalTriangles,
    edgesEnabled: enableEdges
  };
}
