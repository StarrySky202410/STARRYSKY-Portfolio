// The same sky as the rest of the portfolio. A cylindrical lens array
// resamples it once per size change, independently of the moving stars.
(() => {
  const detail = document.querySelector('[data-project-layout]');
  const scope = detail || document.querySelector('[data-index]');
  const sky = document.querySelector('.portfolio-sky__image');
  if (!scope || !sky) return;

  const reduced = matchMedia('(prefers-reduced-transparency: reduce)');
  const panel = document.createElement('canvas');
  panel.className = 'case-glass';
  panel.setAttribute('aria-hidden', 'true');
  // Keep one continuous, viewport-sized sky behind all rows and their stars.
  sky.after(panel);

  function paint() {
    if (!sky.naturalWidth || !panel.clientWidth || reduced.matches) return;
    const ctx = panel.getContext('2d');
    const source = document.createElement('canvas');
    const plane = source.getContext('2d');
    if (!ctx || !plane) return;

    const w = panel.width = Math.min(2560, Math.ceil(panel.clientWidth * devicePixelRatio));
    const h = panel.height = Math.min(1800, Math.ceil(panel.clientHeight * devicePixelRatio));
    const ribs = Math.max(12, Math.round(panel.clientWidth / 46));
    const pitch = w / ribs;
    const margin = Math.ceil(pitch * 1.5);
    source.width = w + margin * 2;
    source.height = h + margin * 2;
    plane.filter = 'blur(' + Math.round(pitch * .24) + 'px) saturate(1.1) brightness(.985)';
    // Extend only the edges so the bright horizon stays at its source height.
    const overscan = Math.ceil(pitch * .55);
    plane.drawImage(sky, margin - overscan, margin - overscan, w + overscan * 2, h + overscan * 2);
    plane.filter = 'none';

    // A diagonal reflection gives the lens array a continuous line to bend.
    plane.save();
    plane.translate(margin, margin);
    plane.scale(w, h);
    const ray = plane.createLinearGradient(0, 0, .72, 1.18);
    const band = .42;
    ray.addColorStop(0, 'rgba(46,13,182,.12)');
    ray.addColorStop(band - .10, 'rgba(46,13,182,.14)');
    ray.addColorStop(band - .025, 'rgba(46,13,182,.12)');
    ray.addColorStop(band, 'rgba(146,238,255,.13)');
    ray.addColorStop(band + .06, 'rgba(35,168,255,.09)');
    ray.addColorStop(band + .23, 'rgba(107,171,255,0)');
    plane.fillStyle = ray;
    plane.fillRect(-1, -1, 3, 3);
    plane.restore();

    for (let x = 0; x < w; x++) {
      const u = 2 * (((x + .5) / pitch) % 1) - 1;
      const normal = Math.asin(u * .985);
      const bend = normal - Math.asin(Math.sin(normal) / 1.5);
      const dx = Math.tan(bend) * pitch * 1.48;
      const dy = pitch * (.5 * Math.cos(normal) - .23);
      ctx.drawImage(source, margin + x - dx, margin + dy, 1, h, x, 0, 1, h);
    }

    // Focused light, shadow at the join, and a narrow grazing reflection.
    for (let i = 0; i < ribs; i++) {
      const left = i * pitch;
      const caustic = ctx.createLinearGradient(left, 0, left + pitch, 0);
      caustic.addColorStop(0, 'rgba(18,19,75,.18)');
      caustic.addColorStop(.06, 'rgba(30,23,100,.08)');
      caustic.addColorStop(.25, 'rgba(47,31,109,0)');
      caustic.addColorStop(.46, 'rgba(243,249,255,.01)');
      caustic.addColorStop(.76, 'rgba(232,251,255,.105)');
      caustic.addColorStop(.9, 'rgba(251,254,255,.245)');
      caustic.addColorStop(.96, 'rgba(189,210,255,.12)');
      caustic.addColorStop(1, 'rgba(20,26,74,.12)');
      ctx.fillStyle = caustic;
      ctx.fillRect(Math.round(left), 0, Math.round(left + pitch) - Math.round(left), h);
    }
    panel.dataset.ready = '';
  }

  new ResizeObserver(paint).observe(panel);
  sky.addEventListener('load', paint);
  reduced.addEventListener('change', paint);

  // A thickness gradient along the rim bends the background in two axes.
  // The map contains only surface normals. No pixels are read from local images.
  if (!CSS.supports('backdrop-filter', 'url("#lens")')) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  document.body.append(svg);

  function lensMap(width, height, radius) {
    const map = document.createElement('canvas');
    const ctx = map.getContext('2d');
    if (!ctx) return;
    const w = map.width = Math.ceil(width / 2);
    const h = map.height = Math.ceil(height / 2);
    const r = Math.min(radius / 2, w / 2, h / 2);
    const pixels = ctx.createImageData(w, h);
    const edge = Math.min(17, h / 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + .5 - w / 2;
        const py = y + .5 - h / 2;
        const ax = Math.abs(px) - w / 2 + r;
        const ay = Math.abs(py) - h / 2 + r;
        const corner = ax > 0 && ay > 0;
        const length = corner ? Math.hypot(ax, ay) : Math.max(ax, ay);
        const d = Math.min(1, Math.max(0, (r - length) / edge));
        const shift = Math.sin(Math.PI * Math.sqrt(d)) * (1 - d);
        const nx = corner ? ax / length : Number(ax >= ay);
        const ny = corner ? ay / length : Number(ay > ax);
        const p = (y * w + x) * 4;
        // Tangential magnification bends the ribs along the long horizontal
        // rim too. Moving only along the normal leaves vertical lines straight.
        pixels.data[p] = 128 - 40 * px / w - (100 * Math.sign(px) * nx + 210 * px / w) * shift;
        pixels.data[p + 1] = 128 - 48 * py / h - 106 * Math.sign(py) * ny * shift;
        pixels.data[p + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return map.toDataURL();
  }

  const resize = new ResizeObserver(entries => {
    const maps = new Map();
    for (const { target } of entries) {
      const w = target.offsetWidth, h = target.offsetHeight;
      if (!w || !h) continue;
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius);
      const size = `${w}:${h}:${radius}`;
      if (!maps.has(size)) maps.set(size, lensMap(w, h, radius));
      const map = maps.get(size);
      if (!map) continue;
      const id = target.dataset.lens;
      let filter = document.getElementById(id);
      if (!filter) {
        filter = document.createElementNS(ns, 'filter');
        filter.id = id;
        filter.setAttribute('x', '0');
        filter.setAttribute('y', '0');
        filter.setAttribute('width', '100%');
        filter.setAttribute('height', '100%');
        filter.setAttribute('color-interpolation-filters', 'sRGB');
        filter.innerHTML = '<feImage x="0" y="0" preserveAspectRatio="none" result="normal"/>' +
          '<feDisplacementMap in="SourceGraphic" in2="normal" xChannelSelector="R" yChannelSelector="G" scale="76"/>';
        svg.append(filter);
      }
      // Use CSS pixels. Percentage primitive sizes can resolve against the
      // empty SVG viewport when the filter is applied to a CSS backdrop.
      const image = filter.firstElementChild;
      image.setAttribute('width', w);
      image.setAttribute('height', h);
      image.setAttribute('href', map);
      target.style.setProperty('--refraction', 'url("#' + id + '")');
    }
  });
  let lensCount = 0;
  const registerLens = (lens) => {
    if (!lens || lens.dataset.lens) return;
    lens.dataset.lens = 'project-lens-' + lensCount++;
    resize.observe(lens);
  };
  const registerLenses = (project) => {
    for (const lens of project.querySelectorAll('.preview-glass, .bilingual-copy:not(.preview-glass .bilingual-copy)')) {
      registerLens(lens);
    }
  };
  registerLens(document.querySelector('[data-about-drawer]'));
  if (detail) {
    registerLenses(detail);
  } else {
    for (const row of scope.querySelectorAll('[data-expanded="true"]')) registerLenses(row);
    new MutationObserver((entries) => {
      for (const { target } of entries) {
        if (target.dataset.expanded === 'true') registerLenses(target);
      }
    }).observe(scope, { subtree: true, attributes: true, attributeFilter: ['data-expanded'] });
  }
})();
