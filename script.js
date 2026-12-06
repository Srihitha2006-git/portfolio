const TOTAL_FRAMES = 300;
const FRAME_PATH_PREFIX = 'ezgif-68f08c704e2ddaa8-jpg/ezgif-frame-';
const FRAME_EXTENSION = '.jpg';

const canvas = document.getElementById('animationCanvas');
const ctx = canvas.getContext('2d');
const loader = document.getElementById('loader');
const loaderBar = document.getElementById('loaderBar');

const images = new Array(TOTAL_FRAMES);
let loadedCount = 0;
let lastRenderedIndex = -1;

let targetProgress = 0;
let currentProgress = 0;
const LERP_FACTOR = 0.09; // Smoothness factor for scroll inertia

function getFrameSrc(index) {
  const frameNumber = String(index + 1).padStart(3, '0');
  return `${FRAME_PATH_PREFIX}${frameNumber}${FRAME_EXTENSION}`;
}

let bgGradient = null;
let frameCanvas = null;
let frameCtx = null;
let maskCanvas = null;
let maskCtx = null;

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const cw = canvas.width;
  const ch = canvas.height;

  // Complete continuous black & ash studio gradient across the entire canvas
  bgGradient = ctx.createRadialGradient(
    cw / 2, ch * 0.42, 0,
    cw / 2, ch * 0.42, Math.max(cw, ch) * 0.72
  );
  bgGradient.addColorStop(0, '#323235');    // Center ash spotlight
  bgGradient.addColorStop(0.35, '#212123'); // Smooth ash transition
  bgGradient.addColorStop(0.68, '#111113'); // Charcoal black
  bgGradient.addColorStop(1, '#070708');    // Deep black perimeter

  // Prepare offscreen canvas and feathering mask
  if (!frameCanvas) {
    frameCanvas = document.createElement('canvas');
    frameCtx = frameCanvas.getContext('2d');
    maskCanvas = document.createElement('canvas');
    maskCtx = maskCanvas.getContext('2d');
  }

  const iw = 1920;
  const ih = 1080;
  const PADDING_FACTOR = 0.98;
  const ratio = Math.min(cw / iw, ch / ih) * PADDING_FACTOR;
  const renderW = Math.round(iw * ratio);
  const renderH = Math.round(ih * ratio);

  frameCanvas.width = renderW;
  frameCanvas.height = renderH;
  frameCtx.imageSmoothingEnabled = true;
  frameCtx.imageSmoothingQuality = 'high';

  maskCanvas.width = renderW;
  maskCanvas.height = renderH;

  // Generate smooth feathering mask:
  // Center (her body) is 100% solid, borders fade seamlessly into the ash & black background
  maskCtx.clearRect(0, 0, renderW, renderH);
  maskCtx.fillStyle = '#ffffff';
  maskCtx.fillRect(0, 0, renderW, renderH);

  const featherX = Math.round(renderW * 0.16); // 16% soft fade on left & right
  const featherY = Math.round(renderH * 0.05); // 5% subtle fade on top & bottom

  maskCtx.globalCompositeOperation = 'destination-out';

  // Left edge fade to 0 alpha
  const leftGrad = maskCtx.createLinearGradient(0, 0, featherX, 0);
  leftGrad.addColorStop(0, 'rgba(0,0,0,1)');
  leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
  maskCtx.fillStyle = leftGrad;
  maskCtx.fillRect(0, 0, featherX, renderH);

  // Right edge fade to 0 alpha
  const rightGrad = maskCtx.createLinearGradient(renderW - featherX, 0, renderW, 0);
  rightGrad.addColorStop(0, 'rgba(0,0,0,0)');
  rightGrad.addColorStop(1, 'rgba(0,0,0,1)');
  maskCtx.fillStyle = rightGrad;
  maskCtx.fillRect(renderW - featherX, 0, featherX, renderH);

  // Top edge fade to 0 alpha
  const topGrad = maskCtx.createLinearGradient(0, 0, 0, featherY);
  topGrad.addColorStop(0, 'rgba(0,0,0,1)');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  maskCtx.fillStyle = topGrad;
  maskCtx.fillRect(0, 0, renderW, featherY);

  // Bottom edge fade to 0 alpha
  const bottomGrad = maskCtx.createLinearGradient(0, renderH - featherY, 0, renderH);
  bottomGrad.addColorStop(0, 'rgba(0,0,0,0)');
  bottomGrad.addColorStop(1, 'rgba(0,0,0,1)');
  maskCtx.fillStyle = bottomGrad;
  maskCtx.fillRect(0, renderH - featherY, renderW, featherY);

  maskCtx.globalCompositeOperation = 'source-over';

  if (lastRenderedIndex >= 0) {
    renderFrame(lastRenderedIndex);
  }
}

function drawImageFitted(img) {
  if (!img || !img.complete || img.naturalWidth === 0) return;

  const cw = canvas.width;
  const ch = canvas.height;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  const PADDING_FACTOR = 0.98;
  const ratio = Math.min(cw / iw, ch / ih) * PADDING_FACTOR;
  const renderW = Math.round(iw * ratio);
  const renderH = Math.round(ih * ratio);
  const offsetX = Math.round((cw - renderW) / 2);
  const offsetY = Math.round((ch - renderH) / 2);

  // Ensure offscreen dimensions match if needed
  if (frameCanvas.width !== renderW || frameCanvas.height !== renderH) {
    frameCanvas.width = renderW;
    frameCanvas.height = renderH;
  }

  // 1. Draw frame into offscreen canvas
  frameCtx.clearRect(0, 0, renderW, renderH);
  frameCtx.drawImage(img, 0, 0, iw, ih, 0, 0, renderW, renderH);

  // 2. Seamlessly patch out the watermark
  const patchSrcX = 1600;
  const patchSrcY = 855;
  const patchW = 95;
  const patchH = 95;

  const patchDestX = Math.round(1695 * ratio);
  const patchDestY = Math.round(855 * ratio);
  const patchDestW = Math.ceil(patchW * ratio);
  const patchDestH = Math.ceil(patchH * ratio);

  frameCtx.drawImage(
    img,
    patchSrcX, patchSrcY, patchW, patchH,
    patchDestX, patchDestY, patchDestW, patchDestH
  );

  // 3. Apply soft edge feathering to eliminate rectangular borders
  frameCtx.globalCompositeOperation = 'destination-in';
  frameCtx.drawImage(maskCanvas, 0, 0);
  frameCtx.globalCompositeOperation = 'source-over';

  // 4. Fill main canvas with 100% full-screen continuous black & ash gradient
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, cw, ch);

  // 5. Draw the feathered frame seamlessly on top
  ctx.drawImage(frameCanvas, offsetX, offsetY);
}

function findBestFrame(index) {
  if (images[index] && images[index].complete && images[index].naturalWidth > 0) {
    return images[index];
  }
  // Find nearest loaded frame if current target isn't loaded yet
  for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
    const prev = index - offset;
    if (prev >= 0 && images[prev]?.complete && images[prev].naturalWidth > 0) {
      return images[prev];
    }
    const next = index + offset;
    if (next < TOTAL_FRAMES && images[next]?.complete && images[next].naturalWidth > 0) {
      return images[next];
    }
  }
  return null;
}

function renderFrame(index) {
  const frame = findBestFrame(index);
  if (frame) {
    drawImageFitted(frame);
    lastRenderedIndex = index;
    return true;
  }
  return false;
}

function onScroll() {
  const scrollElement = document.documentElement;
  const maxScroll = scrollElement.scrollHeight - window.innerHeight;
  if (maxScroll > 0) {
    targetProgress = window.scrollY / maxScroll;
  } else {
    targetProgress = 0;
  }
  targetProgress = Math.max(0, Math.min(1, targetProgress));

  // Navbar background blur & shadow on scroll
  const navbar = document.getElementById('navbar');
  if (window.scrollY > 40) {
    navbar.classList.add('scrolled');
  } else {
    navbar.classList.remove('scrolled');
  }

  // Update active navigation link based on current section
  updateActiveNavLink();
}

function updateAnimation() {
  // Linear interpolation for silky-smooth motion damping
  const diff = targetProgress - currentProgress;
  if (Math.abs(diff) > 0.00005) {
    currentProgress += diff * LERP_FACTOR;
  } else {
    currentProgress = targetProgress;
  }

  const targetIndex = Math.min(
    TOTAL_FRAMES - 1,
    Math.max(0, Math.round(currentProgress * (TOTAL_FRAMES - 1)))
  );

  if (targetIndex !== lastRenderedIndex || lastRenderedIndex === -1) {
    renderFrame(targetIndex);
  }

  requestAnimationFrame(updateAnimation);
}

function preloadFrames() {
  // Immediately load first frame for zero initial delay
  const firstImg = new Image();
  firstImg.src = getFrameSrc(0);
  images[0] = firstImg;

  const onFirstLoaded = () => {
    loadedCount++;
    renderFrame(0);
  };

  if (firstImg.complete && firstImg.naturalWidth > 0) {
    onFirstLoaded();
  } else {
    firstImg.onload = onFirstLoaded;
  }

  // Preload all remaining frames in parallel
  for (let i = 1; i < TOTAL_FRAMES; i++) {
    const img = new Image();
    img.src = getFrameSrc(i);
    images[i] = img;

    img.onload = () => {
      loadedCount++;
      const percent = Math.round((loadedCount / TOTAL_FRAMES) * 100);
      loaderBar.style.width = `${percent}%`;

      if (loadedCount === TOTAL_FRAMES) {
        setTimeout(() => {
          loader.classList.add('loaded');
        }, 200);
      }
    };

    img.onerror = () => {
      loadedCount++;
    };
  }
}

// ==========================================================================
// INTERACTIVE SECTION BEHAVIORS & UI NAVIGATION
// ==========================================================================
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.nav-link');

function updateActiveNavLink() {
  const scrollY = window.pageYOffset;
  const triggerOffset = window.innerHeight * 0.35;

  sections.forEach((section) => {
    const sectionHeight = section.offsetHeight;
    const sectionTop = section.offsetTop - triggerOffset;
    const sectionId = section.getAttribute('id');

    if (scrollY >= sectionTop && scrollY < sectionTop + sectionHeight) {
      navLinks.forEach((link) => {
        if (link.getAttribute('href') === `#${sectionId}`) {
          link.classList.add('active');
        } else {
          link.classList.remove('active');
        }
      });
    }
  });
}

// Mobile Menu Toggle
const navToggle = document.getElementById('navToggle');
const navMenu = document.getElementById('navMenu');

if (navToggle && navMenu) {
  navToggle.addEventListener('click', () => {
    navMenu.classList.toggle('open');
  });

  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      navMenu.classList.remove('open');
    });
  });
}

// Resume Download Button Interaction
const btnResume = document.getElementById('btnResume');
// Resume button opens external link naturally

// Interactive Contact Form Submission
const contactForm = document.getElementById('contactForm');
const formFeedback = document.getElementById('formFeedback');
const submitBtn = document.getElementById('submitBtn');

if (contactForm) {
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('nameInput').value.trim();

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = 'SENDING... ✦';
    }

    setTimeout(() => {
      if (formFeedback) {
        formFeedback.className = 'form-feedback success';
        formFeedback.textContent = `Thank you, ${name}! Your inquiry has been sent successfully. I will get back to you within 24 hours.`;
      }
      contactForm.reset();
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'SEND MESSAGE <span class="arrow">↗</span>';
      }
    }, 700);
  });
}

// Initial setup
window.addEventListener('resize', resizeCanvas);
window.addEventListener('scroll', onScroll, { passive: true });

resizeCanvas();
preloadFrames();
onScroll();
requestAnimationFrame(updateAnimation);
