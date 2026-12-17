/**
 * portal.js — Controlador del Portal Editorial (estilo go.arch) y Modal QR PNG
 * - Consume ./models/catalog.json manteniendo intacto el contrato JSON maestro.
 * - Cuando catalog.json tiene < 4 proyectos (ej. demo-pabellon), despliega las 4 láminas
 *   verticales altas de borde a borde (General, Vínculo ARQ, Vínculo EST, Vínculo MEP)
 *   para el slider Hero y la tira PROYECTOS, apuntando todas al proyecto oficial.
 */

const state = {
  catalogProjects: [],
  slides: [],
  activeIndex: 0,
  modalProject: null,
  toastTimer: null
};

const dom = {
  railCurrent: document.getElementById('rail-index-current'),
  railTotal: document.getElementById('rail-index-total'),
  railMiniCurrent: document.getElementById('rail-mini-current'),
  railMiniTotal: document.getElementById('rail-mini-total'),
  railQuickVisor: document.getElementById('rail-quick-visor'),
  railQuickQr: document.getElementById('rail-quick-qr'),

  heroBackdropImg: document.getElementById('hero-backdrop-img'),
  heroMetaLead: document.getElementById('hero-meta-lead'),
  heroTitle: document.getElementById('hero-project-title'),
  heroSubtitle: document.getElementById('hero-project-subtitle'),
  heroExploreBtn: document.getElementById('hero-btn-explore'),
  heroQrBtn: document.getElementById('hero-btn-qr'),
  heroPrevBtn: document.getElementById('hero-prev-btn'),
  heroNextBtn: document.getElementById('hero-next-btn'),
  navQrTrigger: document.getElementById('nav-qr-trigger'),
  aboutQrBtn: document.getElementById('about-qr-btn'),

  projectsGrid: document.getElementById('projects-grid'),

  qrModal: document.getElementById('qr-modal'),
  qrModalClose: document.getElementById('qr-modal-close'),
  qrModalEyebrow: document.getElementById('qr-modal-eyebrow'),
  qrModalTitle: document.getElementById('qr-modal-project-title'),
  qrCanvasContainer: document.getElementById('qr-canvas-container'),
  qrTargetUrl: document.getElementById('qr-target-url'),
  btnDownloadQr: document.getElementById('btn-download-qr'),
  btnCopyQrUrl: document.getElementById('btn-copy-qr-url'),

  toast: document.getElementById('portal-toast'),
  toastTitle: document.getElementById('portal-toast-title'),
  toastBody: document.getElementById('portal-toast-body')
};

function showToast(title, message) {
  if (!dom.toast) return;
  dom.toastTitle.textContent = title;
  dom.toastBody.textContent = message;
  dom.toast.classList.add('is-visible');

  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.classList.remove('is-visible');
  }, 3200);
}

function buildCanonicalViewerAbsoluteUrl(projectId) {
  return new URL(`./visor.html?p=${encodeURIComponent(projectId)}`, window.location.href).href;
}

/**
 * Construye las 4 láminas editoriales para el Hero y la tira vertical PROYECTOS.
 * Si catalog.json tiene múltiples proyectos, los prioriza; si tiene 1 (demo-pabellon),
 * despliega sus 4 láminas arquitectónicas (Maqueta General + 3 Especialidades BIM).
 */
function buildEditorialPlates(projects) {
  if (projects.length >= 4) {
    const fallbackImages = [
      './assets/plate-general.jpg',
      './assets/plate-arq.jpg',
      './assets/plate-est.jpg',
      './assets/plate-mep.jpg'
    ];
    return projects.map((proj, idx) => ({
      project: proj,
      index: proj.index || String(idx + 1).padStart(2, '0'),
      heroTitle: proj.title,
      cardTitle: proj.title,
      subtitle: proj.subtitle || '',
      metaLead: `${(proj.location || 'BIM').toUpperCase()}  ·  ESCALA ${proj.scale || '1:100'}`,
      cardMeta: `ESC ${proj.scale || '1:100'} · ${proj.location || ''}`,
      category: proj.category || 'ARQUITECTURA',
      heroImage: proj.heroImage || (idx === 0 ? './assets/hero-pavilion.jpg' : fallbackImages[idx % 4]),
      cardImage: proj.cardImage || fallbackImages[idx % 4],
      viewerHref: `./visor.html?p=${encodeURIComponent(proj.id)}`
    }));
  }

  const base = projects[0];
  const baseHref = `./visor.html?p=${encodeURIComponent(base.id)}`;

  return [
    {
      project: base,
      index: '01',
      heroTitle: base.title,
      cardTitle: `${base.title}\nMAQUETA INTEGRAL`,
      subtitle:
        base.subtitle ||
        'Maqueta interactiva de validación por especialidades BIM publicada desde vínculos de Revit.',
      metaLead: `${(base.location || 'PUNO, PERÚ').toUpperCase()}  ·  ESCALA ${base.scale || '1:100'}`,
      cardMeta: `ESC ${base.scale || '1:100'} · ${(base.disciplines || []).join(' · ')}`,
      category: base.category || 'ARQUITECTURA',
      heroImage: './assets/hero-pavilion.jpg',
      cardImage: './assets/plate-general.jpg',
      viewerHref: baseHref
    },
    {
      project: base,
      index: '02',
      heroTitle: 'ENVOLVENTE Y CIRCULACIÓN',
      cardTitle: 'ENVOLVENTE Y LUZ\nESCALERA Y VOLADIZO',
      subtitle:
        'Vínculo de Arquitectura (ARQ): cerramientos en travertino, escalera interior de doble tramo, galería en voladizo con celosías y lucernario central.',
      metaLead: `VÍNCULO REVIT · ARQ  ·  ESCALA ${base.scale || '1:100'}`,
      cardMeta: `ESPECIALIDAD ARQ · ${base.scale || '1:100'}`,
      category: 'ARQUITECTURA',
      heroImage: './assets/plate-arq.jpg',
      cardImage: './assets/plate-arq.jpg',
      viewerHref: `${baseHref}&style=textures&only=ARQ`
    },
    {
      project: base,
      index: '03',
      heroTitle: 'SISTEMA ESTRUCTURAL BIM',
      cardTitle: 'GRILLA APORTICADA\nZAPATAS Y LOSAS',
      subtitle:
        'Vínculo de Estructuras (EST): 12 zapatas aisladas, grilla de columnas de hormigón armado, vigas en voladizo y diafragmas con vanos exactos.',
      metaLead: `VÍNCULO REVIT · EST  ·  ESCALA ${base.scale || '1:100'}`,
      cardMeta: `ESPECIALIDAD EST · ${base.scale || '1:100'}`,
      category: 'ESTRUCTURAS',
      heroImage: './assets/plate-est.jpg',
      cardImage: './assets/plate-est.jpg',
      viewerHref: `${baseHref}&style=specialty&only=EST`
    },
    {
      project: base,
      index: '04',
      heroTitle: 'COORDINACIÓN DE REDES MEP',
      cardTitle: 'REDES TÉCNICAS\nCLIMA Y BANDEJAS',
      subtitle:
        'Vínculo de Instalaciones (MEP): lectura en rayos X y despiece vertical de ductos HVAC bajo losa, montantes sanitarias y bandejas eléctricas.',
      metaLead: `VÍNCULO REVIT · MEP  ·  ESCALA ${base.scale || '1:100'}`,
      cardMeta: `DESPIECE MEP · ${base.scale || '1:100'}`,
      category: 'INSTALACIONES',
      heroImage: './assets/plate-mep.jpg',
      cardImage: './assets/plate-mep.jpg',
      viewerHref: `${baseHref}&style=specialty&explode=72`
    }
  ];
}

function renderHero(index) {
  if (!state.slides.length) return;
  const total = state.slides.length;
  state.activeIndex = ((index % total) + total) % total;
  const slide = state.slides[state.activeIndex];

  const paddedTotal = `/ ${String(total).padStart(2, '0')}`;

  dom.railCurrent.textContent = slide.index;
  dom.railTotal.textContent = paddedTotal;
  if (dom.railMiniCurrent) dom.railMiniCurrent.textContent = slide.index;
  if (dom.railMiniTotal) dom.railMiniTotal.textContent = paddedTotal;

  if (dom.heroBackdropImg && dom.heroBackdropImg.getAttribute('src') !== slide.heroImage) {
    dom.heroBackdropImg.style.opacity = '0.35';
    setTimeout(() => {
      dom.heroBackdropImg.setAttribute('src', slide.heroImage);
      dom.heroBackdropImg.style.opacity = '1';
    }, 130);
  }

  dom.heroMetaLead.textContent = slide.metaLead;
  dom.heroTitle.textContent = slide.heroTitle;
  dom.heroSubtitle.textContent = slide.subtitle;
  dom.heroExploreBtn.setAttribute('href', slide.viewerHref);
  if (dom.railQuickVisor) {
    dom.railQuickVisor.setAttribute('href', `./visor.html?p=${encodeURIComponent(slide.project.id)}`);
  }
}

function renderProjectsStrip() {
  dom.projectsGrid.innerHTML = '';

  state.slides.forEach((slide, idx) => {
    const card = document.createElement('article');
    card.className = 'project-card';

    card.innerHTML = `
      <img
        src="${slide.cardImage}"
        alt="${slide.heroTitle}"
        class="project-card-bg"
        loading="lazy"
      />
      <div class="project-card-veil" aria-hidden="true"></div>

      <div class="project-card-top">
        <h3 class="project-card-title">${slide.cardTitle}</h3>
        <p class="project-card-meta">${slide.index} · ${slide.cardMeta}</p>
      </div>

      <div class="project-card-bottom">
        <span class="project-card-category">${slide.category}</span>
        <div class="project-card-actions">
          <button
            type="button"
            class="btn-card-qr js-open-qr"
            data-slide-index="${idx}"
            id="card-qr-${slide.index}"
          >
            QR
          </button>
          <a
            href="${slide.viewerHref}"
            class="btn-pill-gold btn-card-open"
            id="card-open-${slide.index}"
          >
            ABRIR VISOR →
          </a>
        </div>
      </div>
    `;

    dom.projectsGrid.appendChild(card);
  });

  dom.projectsGrid.querySelectorAll('.js-open-qr').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-slide-index') || 0);
      const slide = state.slides[idx] || state.slides[0];
      if (slide) openQrModal(slide.project);
    });
  });
}

function openQrModal(project) {
  state.modalProject = project;
  const fullUrl = buildCanonicalViewerAbsoluteUrl(project.id);

  dom.qrModalEyebrow.textContent = `MAQUETA MÓVIL · ESCALA ${project.scale || '1:100'}`;
  dom.qrModalTitle.textContent = project.title;
  dom.qrTargetUrl.textContent = fullUrl;
  dom.qrCanvasContainer.innerHTML = '';

  if (typeof window.QRCode !== 'function') {
    showToast('ERROR QR', 'No se pudo inicializar el generador QR desde CDN.');
    return;
  }

  new window.QRCode(dom.qrCanvasContainer, {
    text: fullUrl,
    width: 224,
    height: 224,
    colorDark: '#1D1D1D',
    colorLight: '#FFFFFF',
    correctLevel: window.QRCode.CorrectLevel.H
  });

  dom.qrModal.classList.add('is-open');
  dom.qrModal.setAttribute('aria-hidden', 'false');
}

function closeQrModal() {
  dom.qrModal.classList.remove('is-open');
  dom.qrModal.setAttribute('aria-hidden', 'true');
}

function downloadCurrentQrPng() {
  if (!state.modalProject) return;

  const sourceCanvas = dom.qrCanvasContainer.querySelector('canvas');
  const sourceImg = dom.qrCanvasContainer.querySelector('img');

  const exportSize = 640;
  const quietZone = 56;
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = exportSize;
  exportCanvas.height = exportSize;
  const ctx = exportCanvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, exportSize, exportSize);
  ctx.imageSmoothingEnabled = false;

  const drawAndSave = (drawable) => {
    ctx.drawImage(
      drawable,
      quietZone,
      quietZone,
      exportSize - quietZone * 2,
      exportSize - quietZone * 2
    );

    const dataUrl = exportCanvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `qr-${state.modalProject.id}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();

    showToast('QR DESCARGADO', `Archivo qr-${state.modalProject.id}.png listo para lámina.`);
  };

  if (sourceCanvas) {
    drawAndSave(sourceCanvas);
  } else if (sourceImg && sourceImg.complete) {
    drawAndSave(sourceImg);
  } else {
    showToast('AVISO', 'El código QR aún se está preparando.');
  }
}

async function copyCurrentQrUrl() {
  if (!state.modalProject) return;
  const fullUrl = buildCanonicalViewerAbsoluteUrl(state.modalProject.id);

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(fullUrl);
    } else {
      const tempInput = document.createElement('textarea');
      tempInput.value = fullUrl;
      tempInput.style.position = 'fixed';
      tempInput.style.opacity = '0';
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      tempInput.remove();
    }
    showToast('ENLACE COPIADO', 'URL del visor copiada al portapapeles.');
  } catch (_err) {
    showToast('ENLACE LISTO', fullUrl);
  }
}

function openActiveProjectQr() {
  const activeSlide = state.slides[state.activeIndex];
  if (activeSlide && activeSlide.project) {
    openQrModal(activeSlide.project);
  }
}

function bindEvents() {
  dom.heroPrevBtn.addEventListener('click', () => {
    renderHero(state.activeIndex - 1);
  });

  dom.heroNextBtn.addEventListener('click', () => {
    renderHero(state.activeIndex + 1);
  });

  dom.heroQrBtn.addEventListener('click', openActiveProjectQr);
  if (dom.navQrTrigger) dom.navQrTrigger.addEventListener('click', openActiveProjectQr);
  if (dom.aboutQrBtn) dom.aboutQrBtn.addEventListener('click', openActiveProjectQr);
  if (dom.railQuickQr) dom.railQuickQr.addEventListener('click', openActiveProjectQr);

  dom.qrModalClose.addEventListener('click', closeQrModal);

  dom.qrModal.addEventListener('click', (event) => {
    if (event.target === dom.qrModal) closeQrModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dom.qrModal.classList.contains('is-open')) {
      closeQrModal();
    }
  });

  dom.btnDownloadQr.addEventListener('click', downloadCurrentQrPng);
  dom.btnCopyQrUrl.addEventListener('click', copyCurrentQrUrl);
}

async function initPortal() {
  bindEvents();

  try {
    const response = await fetch('./models/catalog.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const catalog = await response.json();
    state.catalogProjects = Array.isArray(catalog.projects) ? catalog.projects : [];

    if (!state.catalogProjects.length) {
      showToast('CATÁLOGO VACÍO', 'No hay proyectos registrados en catalog.json.');
      return;
    }

    state.slides = buildEditorialPlates(state.catalogProjects);
    renderHero(0);
    renderProjectsStrip();
  } catch (error) {
    console.error('[BIM.AR Portal] Error cargando catalog.json:', error);
    showToast('ERROR DE CARGA', 'No fue posible leer ./models/catalog.json.');
  }
}

initPortal();
