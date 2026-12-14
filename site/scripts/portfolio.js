(() => {
  const narrowScreen = window.matchMedia('(max-width: 720px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  setupPortfolioSky();
  const plainClick = (event) => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  const presses = new WeakMap();
  const showPress = (event) => {
    if (!plainClick(event)) return;
    const control = event.target.closest?.('.project-control:not(:disabled), [data-filter]');
    if (!control) return;
    control.classList.add('is-pressing');
    clearTimeout(presses.get(control));
    const duration = control.hasAttribute('data-filter') ? 130 : 360;
    presses.set(control, setTimeout(() => control.classList.remove('is-pressing'), duration));
  };
  document.addEventListener('pointerdown', showPress, { capture: true, passive: true });
  document.addEventListener('click', showPress, { capture: true });

  const imageDecodes = new WeakMap();
  const updateImageState = (image) => {
    const frame = image.parentElement;
    imageDecodes.delete(image);
    if (!image.hasAttribute('src')) {
      delete frame.dataset.imageState;
    } else if (!image.complete) {
      if (frame.dataset.imageState !== 'ready') frame.dataset.imageState = 'loading';
    } else if (!image.naturalWidth) {
      frame.dataset.imageState = 'error';
    } else {
      const decoding = image.decode();
      imageDecodes.set(image, decoding);
      // A lightbox image can be dismissed or replaced before decoding finishes.
      const finish = () => {
        if (imageDecodes.get(image) !== decoding) return;
        frame.dataset.imageState = image.naturalWidth ? 'ready' : 'error';
        imageDecodes.delete(image);
      };
      decoding.then(finish, finish);
    }
  };
  const visibleImages = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.toggleAttribute('data-image-visible', entry.isIntersecting);
  });
  for (const frame of document.querySelectorAll('[data-image-frame]')) {
    const image = frame.querySelector('img');
    image.addEventListener('load', () => updateImageState(image));
    image.addEventListener('error', () => updateImageState(image));
    updateImageState(image);
    visibleImages.observe(frame);
  }

  const hoverCopy = window.matchMedia('(hover: hover) and (pointer: fine)');
  for (const copy of document.querySelectorAll('[data-copy-flip]')) {
    const front = copy.querySelector('[data-copy-front]');
    const back = copy.querySelector('[data-copy-back]');
    const toggle = copy.querySelector('[data-copy-toggle]');
    const label = toggle.querySelector('span');
    let hovered = false;
    let selected;
    const updateLanguage = () => {
      const english = selected ?? hovered;
      copy.dataset.language = english ? 'en' : 'zh';
      const active = english ? back : front;
      const inactive = english ? front : back;
      active.inert = false;
      active.setAttribute('aria-hidden', 'false');
      if (inactive.contains(document.activeElement)) {
        (active.querySelector('[data-preview-trigger]') || toggle).focus({ preventScroll: true });
      }
      inactive.inert = true;
      inactive.setAttribute('aria-hidden', 'true');
      label.lang = selected ? 'zh-CN' : 'en';
      label.textContent = selected ? '中文' : 'English';
    };
    copy.addEventListener('pointerenter', (event) => {
      if (!hoverCopy.matches || event.pointerType !== 'mouse' || event.buttons) return;
      hovered = true;
      updateLanguage();
    });
    copy.addEventListener('pointerleave', () => {
      hovered = false;
      if (selected === false) selected = undefined;
      updateLanguage();
    });
    toggle.addEventListener('click', () => {
      selected = selected !== true;
      updateLanguage();
    });
    back.hidden = false;
    toggle.hidden = false;
    updateLanguage();
  }

  function setupPortfolioSky() {
    const stage = document.querySelector('[data-portfolio-sky]');
    if (!stage) return;
    const canvas = stage.querySelector('canvas');
    const context = canvas.getContext('2d');
    const dialog = document.querySelector('[data-warp-entry]');
    const enter = dialog?.querySelector('.warp-entry__button');
    const hint = dialog?.querySelector('#warp-hint');
    const ring = dialog?.querySelector('.warp-entry__charge');
    const replay = document.querySelector('[data-intro-replay]');
    const entryKey = 'starry-sky-warp-entered';
    const palette = getComputedStyle(document.documentElement);
    const blue = palette.getPropertyValue('--theme-blue').trim();
    const pink = palette.getPropertyValue('--theme-red').trim();
    const orange = palette.getPropertyValue('--theme-orange').trim();
    const white = palette.getPropertyValue('--sky-white').trim();
    const wordmarkY = parseFloat(palette.getPropertyValue('--wordmark-y')) / 100;

    const introDuration = 1740;
    const burstDuration = 1660;
    const chargeDuration = 900;
    const landingRest = { speed: .014, stretch: .025 };
    const detailDrift = .022;
    const random = (min, max) => min + Math.random() * (max - min);
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const mix = (start, end, amount) => start + (end - start) * amount;
    const hasMotion = () => Boolean(context) && !reducedMotion.matches;
    const smooth = (start, end, value) => {
      const t = clamp((value - start) / (end - start), 0, 1);
      return t * t * (3 - 2 * t);
    };

    let width, height, span;
    let landingField, detailField;
    let landingMotion = landingRest;
    let entryMotion = landingRest;
    let detailFromWarp = false;
    let meteors = [];
    let nextMeteor = 0;
    let phase = 'detail';
    let focusAfterEntry;
    let phaseStart = 0;
    let clock = 0;
    let previousFrame;
    let frameId;
    let activeInput;
    let releasedCharge = 0;

    function makeStar(field, progress) {
      const { originX, originY, inward } = field;
      const dx = random(-originX, width - originX);
      const dy = random(-originY, height - originY);
      const distance = Math.hypot(dx, dy);
      const tint = Math.random();
      const star = {
        x: distance ? dx / distance : 1,
        y: distance ? dy / distance : 0,
        distance: distance || 1,
        size: random(.48, 1.74),
        opacity: random(.34, .92),
        flicker: random(0, Math.PI * 2),
        tint: tint < .68 ? blue : tint < .91 ? pink : orange,
        pace: random(.79, 1.16),
      };
      if (inward) {
        const edgeX = star.x < 0 ? originX : width - originX;
        const edgeY = star.y < 0 ? originY : height - originY;
        star.edge = Math.min(edgeX / Math.abs(star.x), edgeY / Math.abs(star.y));
        star.progress = progress ?? Math.random();
      }
      return star;
    }

    function makeStarField(originX, originY, inward = false) {
      const count = clamp(Math.round(width * height * .00026), 108, 360);
      const field = { originX, originY, inward };
      field.stars = Array.from({ length: count }, () => makeStar(field));
      return field;
    }

    function fitCanvas() {
      if (!context) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      span = Math.hypot(width, height);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.lineCap = 'round';
      if (dialog) landingField = makeStarField(width * .5, height * wordmarkY, true);
      detailField = makeStarField(width * (width >= 700 ? .75 : .69), height * .45);
      if (phase === 'detail') seedMeteors();
      if (reducedMotion.matches) paint(0);
    }

    function drawWarp(field, step, speed, stretch, alpha = 1) {
      const { originX, originY, inward, stars } = field;
      const direction = inward ? -1 : 1;
      const energy = clamp(stretch, 0, 1);
      for (const star of stars) {
        if (inward) {
          // Each ray starts at a different point in its journey so the field keeps flowing through the peak.
          star.progress += speed * star.pace * step;
          if (star.progress >= 1) Object.assign(star, makeStar(field, star.progress % 1));
          star.distance = mix(star.edge, span * .014, star.progress);
        } else {
          star.distance *= Math.exp(speed * star.pace * step);
          const x = originX + star.x * star.distance;
          const y = originY + star.y * star.distance;
          if (x < -25 || x > width + 25 || y < -25 || y > height + 25) {
            Object.assign(star, makeStar(field));
          }
        }

        const x = originX + star.x * star.distance;
        const y = originY + star.y * star.distance;
        const twinkle = .79 + .21 * Math.sin(clock * .0018 + star.flicker);
        const visibility = inward ? smooth(0, .13, star.progress) * (1 - smooth(.78, 1, star.progress)) : 1;
        const strength = inward ? 1 + .29 * energy : 1;
        const opacity = alpha * visibility * Math.min(1, star.opacity * (.68 * twinkle + .32 * energy) * strength);
        const maxLength = inward ? span * .43 : star.distance * .65;
        const length = Math.min(maxLength, stretch * (12 + star.distance * .39) * star.pace);
        if (length < 2) {
          context.globalAlpha = opacity;
          context.fillStyle = star.size > 1.1 ? white : star.tint;
          context.beginPath();
          context.arc(x, y, star.size * .68, 0, Math.PI * 2);
          context.fill();
          continue;
        }

        const tailX = x - direction * star.x * length;
        const tailY = y - direction * star.y * length;
        const trail = context.createLinearGradient(tailX, tailY, x, y);
        trail.addColorStop(0, `${star.tint}00`);
        trail.addColorStop(.68, star.tint);
        trail.addColorStop(1, white);
        context.beginPath();
        context.moveTo(tailX, tailY);
        context.lineTo(x, y);
        context.strokeStyle = trail;
        context.globalAlpha = opacity * (.14 + (inward ? .06 * energy : 0));
        context.lineWidth = star.size * 3.4;
        context.stroke();
        context.globalAlpha = opacity;
        context.lineWidth = star.size * (1 + (inward ? .44 : .30) * energy);
        context.stroke();
      }
    }

    function makeMeteor(x, y, tint, age = 0) {
      const angle = random(.42, .64);
      return {
        x: width * x,
        y: height * y,
        vx: -Math.cos(angle),
        vy: Math.sin(angle),
        life: random(940, 1580),
        speed: span * random(.36, .53),
        length: clamp(span * random(.12, .21), 72, 270),
        size: random(.9, 1.8),
        tint,
        age,
      };
    }

    function spawnMeteors(inProgress = false) {
      const count = Math.floor(random(1, 4));
      for (let index = 0; index < count; index++) {
        const tint = Math.random() < .69 ? blue : pink;
        const y = .04 + .51 * (index + random(.28, .87)) / count;
        const x = inProgress ? random(.66, .90) : random(.54, 1.09);
        const age = inProgress ? random(155, 280) : 0;
        meteors.push(makeMeteor(x, y, tint, age));
      }
    }

    function seedMeteors() {
      meteors = [];
      spawnMeteors(true);
      nextMeteor = clock + 1100;
    }

    function drawMeteors(step, alpha) {
      if (!reducedMotion.matches && clock >= nextMeteor) {
        spawnMeteors();
        nextMeteor = clock + random(780, 1670);
      }
      meteors = meteors.filter((meteor) => meteor.age < meteor.life);

      for (const meteor of meteors) {
        meteor.age += step * 1000;
        meteor.x += meteor.vx * meteor.speed * step;
        meteor.y += meteor.vy * meteor.speed * step;

        const fade = alpha * smooth(0, 170, meteor.age) * (1 - smooth(meteor.life * .53, meteor.life, meteor.age));
        const length = meteor.length * (.33 + .67 * smooth(0, 380, meteor.age));
        const tailX = meteor.x - meteor.vx * length;
        const tailY = meteor.y - meteor.vy * length;
        const trail = context.createLinearGradient(tailX, tailY, meteor.x, meteor.y);
        trail.addColorStop(0, `${meteor.tint}00`);
        trail.addColorStop(.76, meteor.tint);
        trail.addColorStop(1, white);

        context.beginPath();
        context.moveTo(tailX, tailY);
        context.lineTo(meteor.x, meteor.y);
        context.strokeStyle = trail;
        context.globalAlpha = fade * .18;
        context.lineWidth = meteor.size * 4.6;
        context.stroke();
        context.globalAlpha = fade * .92;
        context.lineWidth = meteor.size;
        context.stroke();
        context.fillStyle = white;
        context.beginPath();
        context.arc(meteor.x, meteor.y, meteor.size * 1.07, 0, Math.PI * 2);
        context.fill();
      }
    }

    function setPhase(value) {
      stage.dataset.phase = phase = value;
      if (dialog) dialog.dataset.phase = value;
      phaseStart = clock;
      entryMotion = landingMotion;
    }

    function showEntry(focusTarget) {
      if (dialog.open || typeof dialog.showModal !== 'function') return;
      focusAfterEntry = focusTarget;
      window.scrollTo({ top: 0, behavior: 'instant' });
      landingMotion = landingRest;
      dialog.toggleAttribute('data-ready', !hasMotion());
      setPhase(hasMotion() ? 'intro' : 'idle');
      document.documentElement.setAttribute('data-warp-active', '');
      dialog.showModal();
      fitCanvas();
    }

    function showPortfolio(entered = true) {
      if (!dialog?.open) return;
      if (entered) {
        try { sessionStorage.setItem(entryKey, 'yes'); } catch { /* Continue without storage. */ }
      }
      const handoff = entered && phase === 'burst' && hasMotion();
      clearCharge();
      detailFromWarp = handoff;
      setPhase('detail');
      document.documentElement.removeAttribute('data-warp-active');
      dialog.close();
      if (context) {
        seedMeteors();
        if (reducedMotion.matches) paint(0);
      }
      if (entered) focusAfterEntry?.focus({ preventScroll: true });
      focusAfterEntry = undefined;
    }

    function drawLanding(step, speed, stretch) {
      landingMotion = { speed, stretch };
      drawWarp(landingField, step, speed, stretch);
    }

    function paint(step) {
      context.clearRect(0, 0, width, height);
      const elapsed = clock - phaseStart;

      if (phase === 'detail') {
        const blend = detailFromWarp && !reducedMotion.matches ? smooth(0, 420, elapsed) : 1;
        if (blend < 1) drawWarp(landingField, step, landingRest.speed, landingRest.stretch, 1 - blend);
        drawWarp(detailField, step, detailDrift, 0, blend);
        drawMeteors(step, blend);
      } else if (reducedMotion.matches) {
        drawWarp(landingField, 0, 0, 0);
      } else if (phase === 'intro') {
        const stretch = 1.55 * smooth(40, 355, elapsed) * (1 - smooth(560, introDuration, elapsed));
        const speed = 1.28 * smooth(210, 545, elapsed) * (1 - smooth(650, introDuration, elapsed));
        drawLanding(step, landingRest.speed + speed, landingRest.stretch + stretch);
        if (elapsed >= 1110) dialog.setAttribute('data-ready', '');
        if (elapsed >= introDuration) setPhase('idle');
      } else if (phase === 'charging') {
        const charge = smooth(0, chargeDuration, elapsed);
        ring.style.setProperty('--charge', `${charge * 360}deg`);
        const blend = smooth(0, 220, elapsed);
        const speed = mix(entryMotion.speed, landingRest.speed + .085 * charge, blend);
        const stretch = mix(entryMotion.stretch, landingRest.stretch + .67 * charge, blend);
        drawLanding(step, speed, stretch);
      } else if (phase === 'burst') {
        const swell = smooth(0, 270, elapsed);
        const acceleration = smooth(145, 540, elapsed);
        const stretchPeak = mix(entryMotion.stretch, 1.65 + .87 * releasedCharge, swell);
        const speedPeak = mix(entryMotion.speed, 1.43 + .62 * releasedCharge, acceleration);
        const stretch = mix(landingRest.stretch, stretchPeak, 1 - smooth(560, burstDuration, elapsed));
        const speed = mix(landingRest.speed, speedPeak, 1 - smooth(640, burstDuration, elapsed));
        drawLanding(step, speed, stretch);
        if (elapsed >= burstDuration) showPortfolio();
      } else {
        const settle = smooth(0, 350, elapsed);
        drawLanding(step, mix(entryMotion.speed, landingRest.speed, settle), mix(entryMotion.stretch, landingRest.stretch, settle));
      }
      context.globalAlpha = 1;
    }

    function frame(now) {
      const step = previousFrame === undefined ? 0 : Math.min(now - previousFrame, 47);
      previousFrame = now;
      clock += step;
      paint(step / 1000);
      frameId = requestAnimationFrame(frame);
    }

    function updateMotion() {
      if (replay) replay.hidden = !hasMotion() || typeof dialog.showModal !== 'function';
      if (dialog) updateHint();
      if (!context) return;
      cancelAnimationFrame(frameId);
      previousFrame = undefined;
      if (reducedMotion.matches) {
        if (phase === 'burst') showPortfolio();
        if (phase === 'intro') {
          dialog.setAttribute('data-ready', '');
          setPhase('idle');
        }
        paint(0);
      } else {
        frameId = requestAnimationFrame(frame);
      }
    }

    function updateHint() {
      const isHolding = activeInput !== undefined;
      if (hasMotion()) {
        hint.textContent = isHolding ? '松手穿越' : '点击进入 · 长按蓄力';
      } else {
        hint.textContent = isHolding ? '松手进入' : '点击进入';
      }
    }

    function startCharge(input) {
      if (activeInput !== undefined || phase === 'burst' || phase === 'detail') return false;
      activeInput = input;
      dialog.setAttribute('data-ready', '');
      setPhase('charging');
      updateHint();
      return true;
    }

    function clearCharge() {
      const input = activeInput;
      activeInput = undefined;
      if (typeof input === 'number' && enter.hasPointerCapture(input)) enter.releasePointerCapture(input);
      updateHint();
      ring.style.removeProperty('--charge');
    }

    function cancelCharge() {
      if (activeInput === undefined) return;
      clearCharge();
      setPhase('idle');
    }

    function release() {
      releasedCharge = phase === 'charging' ? smooth(0, chargeDuration, clock - phaseStart) : 0;
      clearCharge();
      if (hasMotion()) {
        startBurst();
      } else {
        showPortfolio();
      }
    }

    function startBurst() {
      dialog.setAttribute('data-ready', '');
      setPhase('burst');
    }

    if (dialog) {
      enter.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        if (startCharge(event.pointerId)) enter.setPointerCapture(event.pointerId);
      });
      enter.addEventListener('pointerup', (event) => {
        if (activeInput === event.pointerId) release();
      });
      for (const name of ['pointercancel', 'lostpointercapture']) {
        enter.addEventListener(name, (event) => {
          if (activeInput === event.pointerId) cancelCharge();
        });
      }
      enter.addEventListener('contextmenu', (event) => event.preventDefault());

      enter.addEventListener('keydown', (event) => {
        if (event.code === 'Enter' || event.code === 'Space') {
          event.preventDefault();
          if (!event.repeat) startCharge(event.code);
        } else if (event.key === 'Escape' && activeInput !== undefined) {
          event.preventDefault();
          cancelCharge();
        }
      });
      enter.addEventListener('keyup', (event) => {
        if (activeInput === event.code) {
          event.preventDefault();
          release();
        }
      });
      enter.addEventListener('click', (event) => {
        if (event.detail === 0 && (phase === 'idle' || phase === 'intro')) release();
      });

      enter.addEventListener('blur', cancelCharge);
      addEventListener('blur', cancelCharge);

      dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        showPortfolio();
      });
      addEventListener('hashchange', () => { if (location.hash) showPortfolio(false); });
      replay.addEventListener('click', () => showEntry(document.querySelector('[data-about-trigger]')));
      let entered = false;
      try { entered = sessionStorage.getItem(entryKey) === 'yes'; } catch { /* Entry still works without storage. */ }
      if (!location.hash && !entered) showEntry(document.querySelector('[data-index]'));
    }

    if (context) {
      if (width === undefined) fitCanvas();
      new ResizeObserver(() => {
        if (canvas.clientWidth !== width || canvas.clientHeight !== height) fitCanvas();
      }).observe(canvas);
      addEventListener('resize', () => {
        if (Math.round(width * Math.min(devicePixelRatio || 1, 2)) !== canvas.width) fitCanvas();
      });
      document.addEventListener('visibilitychange', () => { previousFrame = undefined; });
    }
    reducedMotion.addEventListener('change', updateMotion);
    updateMotion();
  }

  const index = document.querySelector('[data-index]');
  const indexScale = () => (index && Number.parseFloat(getComputedStyle(index).zoom)) || 1;
  const galleries = new Map();
  for (const gallery of document.querySelectorAll('[data-gallery]')) {
    const track = gallery.querySelector('.gallery-track');
    const items = Array.from(track.querySelectorAll('.gallery-item'));
    const previous = gallery.querySelector('[data-prev]');
    const next = gallery.querySelector('[data-next]');
    const counter = gallery.querySelector('[data-gallery-count]');
    if (items.length < 2) continue;

    let activeSlide;
    const compactRail = gallery.classList.contains('gallery-compact');
    const usesCenteredRail = () => compactRail && !narrowScreen.matches;
    const offsets = () => {
      if (!usesCenteredRail()) return items.map((item) => item.offsetLeft);
      const limit = track.scrollWidth - track.clientWidth;
      return items.map((item) => {
        const center = item.offsetLeft - (track.clientWidth - item.offsetWidth) / 2;
        return Math.max(0, Math.min(center, limit));
      });
    };
    const nearest = () => {
      const positions = offsets();
      return positions.reduce((best, position, i) => Math.abs(position - track.scrollLeft) < Math.abs(positions[best] - track.scrollLeft) ? i : best, 0);
    };
    const showPosition = () => {
      const index = nearest();
      if (activeSlide !== items[index]) {
        const captionHadFocus = compactRail && activeSlide?.querySelector('figcaption')?.contains(document.activeElement);
        if (captionHadFocus) track.focus({ preventScroll: true });
        activeSlide?.removeAttribute('data-gallery-current');
        activeSlide = items[index];
        activeSlide.setAttribute('data-gallery-current', '');
        gallery.dataset.galleryActive = String(index);
      }
      previous.disabled = usesCenteredRail() ? track.scrollLeft <= 1 : index === 0;
      next.disabled = usesCenteredRail() ? track.scrollWidth - track.clientWidth - track.scrollLeft <= 1 : index === items.length - 1;
      const label = `${String(index + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
      if (counter.textContent !== label) counter.textContent = label;
    };
    const jump = (index, instantly = false) => {
      if (index < 0 || index >= items.length) return;
      track.scrollTo({ left: offsets()[index], behavior: instantly || reducedMotion.matches ? 'instant' : 'smooth' });
    };
    const step = (direction) => {
      if (!usesCenteredRail()) {
        jump(nearest() + direction);
        return;
      }
      const positions = offsets();
      const left = track.scrollLeft;
      const target = direction > 0
        ? positions.findIndex((position) => position > left + 1)
        : positions.findLastIndex((position) => position < left - 1);
      jump(target);
    };
    galleries.set(track, { nearest, jump, usesCenteredRail });

    previous.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    let frame = 0;
    track.addEventListener('scroll', () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; showPosition(); });
    }, { passive: true });
    track.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      const target = { Home: 0, End: items.length - 1 }[event.key];
      if (direction === undefined && target === undefined) return;
      event.preventDefault();
      if (direction !== undefined) step(direction);
      else jump(target);
    });
    new ResizeObserver(showPosition).observe(track);
    gallery.querySelector('[data-gallery-controls]').hidden = false;
    showPosition();

    let drag;
    let ignoreClick = false;
    track.addEventListener('dragstart', (event) => event.preventDefault());
    track.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || !plainClick(event) || !event.target.closest('.gallery-photo')) return;
      ignoreClick = false;
      drag = {
        id: event.pointerId, x: event.clientX, y: event.clientY, left: track.scrollLeft, moved: false,
        slide: nearest(),
        lastX: event.clientX, time: performance.now(), velocity: 0, scale: indexScale(),
      };
    });
    track.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId) return;
      const shift = event.clientX - drag.x;
      if (!drag.moved) {
        if (Math.abs(shift) < 9 || Math.abs(shift) <= Math.abs(event.clientY - drag.y)) return;
        drag.moved = true;
        track.setPointerCapture(event.pointerId);
        track.classList.add('is-dragging');
      }
      event.preventDefault();
      track.scrollLeft = drag.left - shift / drag.scale;
      const now = performance.now();
      const velocity = (event.clientX - drag.lastX) / Math.max(1, now - drag.time);
      drag.velocity = .55 * drag.velocity + .45 * velocity;
      drag.lastX = event.clientX;
      drag.time = now;
    });
    const endDrag = (event) => {
      if (drag?.id !== event.pointerId) return;
      if (drag.moved) {
        ignoreClick = true;
        track.classList.remove('is-dragging');
        if (!usesCenteredRail()) {
          const shift = (drag.x - drag.lastX) / drag.scale;
          const passed = Math.abs(shift) > Math.min(72, track.clientWidth * .16);
          jump(passed ? drag.slide + Math.sign(shift) : drag.slide);
        } else if (!reducedMotion.matches && performance.now() - drag.time < 90) {
          const glide = Math.max(-220, Math.min(220, -drag.velocity * 140));
          if (Math.abs(glide) > 12) track.scrollTo({ left: track.scrollLeft + glide / drag.scale, behavior: 'smooth' });
        }
      }
      drag = null;
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('pointerleave', (event) => { if (!drag?.moved) endDrag(event); });
    track.addEventListener('wheel', (event) => {
      if (!event.shiftKey || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const movement = event.deltaY * (event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? track.clientWidth : 1 / indexScale());
      const target = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, track.scrollLeft + movement));
      if (Math.abs(target - track.scrollLeft) < 1) return;
      event.preventDefault();
      if (!usesCenteredRail()) jump(nearest() + Math.sign(movement));
      else track.scrollLeft = target;
    }, { passive: false });
    track.addEventListener('click', (event) => {
      if (!ignoreClick || event.detail === 0) return;
      ignoreClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }

  if (index) {
    const toolbar = document.querySelector('[data-index-controls]');
    const header = toolbar.closest('.site-header');
    const filters = Array.from(toolbar.querySelectorAll('[data-filter]'));
    const projects = Array.from(index.querySelectorAll('[data-project]'));
    const count = toolbar.querySelector('[data-project-count]');
    const feed = index.querySelector('[data-project-feed]');
    const feedWindow = index.querySelector('[data-feed-window]');

    const read = () => {
      const state = new URLSearchParams(location.hash.slice(1));
      const type = state.get('type');
      return {
        type: filters.some((filter) => filter.dataset.filter === type) ? type : 'all',
        project: state.get('project'),
        scroll: Number(state.get('at')) || 0,
        slide: Number(state.get('slide')) || 0,
        rail: Number(state.get('rail')) || 0,
        railWidth: Number(state.get('rail-width')) || 0,
      };
    };
    const write = (type, project, target) => {
      const params = new URLSearchParams();
      if (type !== 'all') params.set('type', type);
      if (project) params.set('project', project);
      history.replaceState(null, '', `#${params}`);
      if (target) transitionPreview(target, Boolean(project));
      else refresh();
    };

    const render = () => {
      const { type, project, slide, rail, railWidth } = read();
      let visible = 0;
      for (const row of projects) {
        const matches = type === 'all' || row.dataset.categories.split(' ').includes(type);
        const open = matches && row.dataset.project === project;
        const preview = row.querySelector('[data-project-preview]');
        const changed = open === preview.hidden;
        row.hidden = !matches;
        row.dataset.expanded = String(open);
        if (matches) visible += 1;
        for (const trigger of row.querySelectorAll('[data-preview-trigger]')) trigger.setAttribute('aria-expanded', String(open));
        preview.hidden = !open;
        row.querySelector('[data-project-details]').hidden = !open;
        row.querySelector('[data-project-cover]').hidden = open;
        if (open && changed) {
          const track = preview.querySelector('.gallery-track');
          const gallery = galleries.get(track);
          if (railWidth === track.clientWidth) {
            track.scrollLeft = rail;
            // Older links may store offsets from the full-width slide layout.
            if (gallery?.usesCenteredRail() && gallery.nearest() !== slide) gallery.jump(slide, true);
          } else gallery?.jump(slide, true);
        }
      }
      for (const filter of filters) filter.setAttribute('aria-pressed', String(filter.dataset.filter === type));
      count.textContent = `${visible} 个项目`;
      count.hidden = visible === 0;
    };

    let previewMotion = [];
    let travelingCover;
    const stopPreviewMotion = () => {
      for (const animation of previewMotion) animation.cancel();
      previewMotion = [];
      travelingCover?.remove();
      travelingCover = undefined;
      delete feed.dataset.transitioning;
    };
    const refresh = () => {
      stopPreviewMotion();
      render();
    };
    const interruptPreview = () => {
      if (previewMotion.length) stopPreviewMotion();
    };
    const visibleTitle = (identity) =>
      identity.querySelector('.project-identity-copy [aria-hidden="false"] h2 a') || identity.querySelector('h2 a');

    const transitionPreview = (row, opening) => {
      stopPreviewMotion();
      const canAnimate = !reducedMotion.matches && typeof row.animate === 'function';
      const identity = row.querySelector('[data-project-identity]');
      const titleAnchor = () => row.dataset.expanded === 'true'
        ? visibleTitle(identity)
        : identity.querySelector('h2 a');
      const cover = row.querySelector('.project-cover-image');
      const firstPhoto = row.querySelector('.gallery-item-cover .gallery-photo');
      const source = opening ? cover : firstPhoto;
      const destination = opening ? firstPhoto : cover;
      const before = source.getBoundingClientRect();
      const image = source.querySelector('img');
      const sameFrame = opening || row.querySelector('.gallery-track').scrollLeft < 2;
      const rowTop = row.getBoundingClientRect().top;
      const startZoom = indexScale();
      const positions = new Map();
      if (canAnimate) {
        positions.set(identity, titleAnchor().getBoundingClientRect());
        for (const other of projects) {
          if (other === row || other.hidden) continue;
          const rect = other.getBoundingClientRect();
          if (rect.bottom >= 0 && rect.top <= innerHeight) positions.set(other, rect);
        }
      }

      feed.dataset.transitioning = '';
      resetFlow();
      render();
      const underHeader = header.offsetHeight;
      const top = opening ? underHeader : Math.max(underHeader, rowTop);
      window.scrollBy({ top: row.getBoundingClientRect().top - top, behavior: 'instant' });
      if (!canAnimate) {
        delete feed.dataset.transitioning;
        return;
      }

      const timing = { duration: 580, easing: 'cubic-bezier(.24, .72, .22, 1)' };
      const motion = [];
      const move = (x, y) => `translate(${x}px, ${y}px)`;
      const zoom = indexScale();
      const startScale = startZoom / zoom;
      for (const [node, start] of positions) {
        const end = (node === identity ? titleAnchor() : node).getBoundingClientRect();
        const x = start.left - end.left;
        const y = start.top - end.top;
        if (Math.abs(x) < 1 && Math.abs(y) < 1 && startScale === 1) continue;
        const transformOrigin = 'left top';
        motion.push(node.animate([
          { transform: `${move(x / zoom, y / zoom)} scale(${startScale})`, transformOrigin },
          { transform: 'none', transformOrigin },
        ], timing));
      }
      if (sameFrame && before.width && image.complete && image.naturalWidth) {
        const end = destination.getBoundingClientRect();
        const thumbnail = document.createElement('img');
        thumbnail.src = image.currentSrc || image.src;
        thumbnail.alt = '';
        travelingCover = document.createElement('div');
        travelingCover.className = 'project-transition-cover';
        const imageStyle = getComputedStyle(destination.querySelector('img'));
        thumbnail.style.objectPosition = imageStyle.objectPosition;
        thumbnail.style.objectFit = imageStyle.objectFit;
        travelingCover.setAttribute('aria-hidden', 'true');
        Object.assign(travelingCover.style, {
          width: `${end.width}px`, height: `${end.height}px`,
          backgroundColor: getComputedStyle(destination).backgroundColor,
        });
        travelingCover.append(thumbnail);
        document.body.append(travelingCover);
        const start = `${move(before.left, before.top)} scale(${before.width / end.width}, ${before.height / end.height})`;
        motion.push(travelingCover.animate([{ transform: start }, { transform: move(end.left, end.top) }], timing));
        motion.push(destination.animate([{ opacity: 0 }, { opacity: 0 }], timing));
      }
      if (opening) {
        const reveals = row.querySelectorAll('.project-summary, .project-actions, .gallery-controls');
        for (const node of reveals) {
          motion.push(node.animate([
            { opacity: 0, transform: 'translateY(.4rem)', offset: 0 },
            { opacity: 0, transform: 'translateY(.4rem)', offset: .47 },
            { opacity: 1, transform: 'none', offset: 1 },
          ], { duration: timing.duration, easing: 'linear' }));
        }
      }
      previewMotion = motion;
      Promise.allSettled(motion.map((animation) => animation.finished)).then(() => {
        if (previewMotion === motion) stopPreviewMotion();
      });
    };

    for (const filter of filters) filter.addEventListener('click', () => write(filter.dataset.filter, null));

    for (const row of projects) {
      const identity = row.querySelector('[data-project-identity]');
      const nameTrigger = identity.querySelector('a');
      const preview = row.querySelector('[data-project-preview]');
      const controls = `${preview.id} ${row.querySelector('[data-project-details]').id}`;
      row.querySelector('[data-project-cover]').setAttribute('aria-label', `展开${nameTrigger.textContent}预览`);
      const togglePreview = () => {
        const { type, project } = read();
        write(type, project === row.dataset.project ? null : row.dataset.project, row);
        (row.dataset.expanded === 'true' ? visibleTitle(identity) : nameTrigger).focus({ preventScroll: true });
      };
      for (const trigger of row.querySelectorAll('[data-preview-trigger]')) {
        trigger.setAttribute('role', 'button');
        trigger.setAttribute('aria-controls', controls);
        trigger.addEventListener('click', (event) => {
          if (!plainClick(event)) return;
          event.preventDefault();
          togglePreview();
        });
        trigger.addEventListener('keydown', (event) => {
          if (event.key !== ' ') return;
          event.preventDefault();
          if (!event.repeat) togglePreview();
        });
      }
      row.querySelector('[data-preview-close]').addEventListener('click', togglePreview);
      row.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || preview.hidden || document.querySelector('[data-lightbox-dialog]')?.open) return;
        togglePreview();
      });
      for (const link of row.querySelectorAll('[data-detail-link]')) {
        const address = link.getAttribute('href');
        link.addEventListener('click', (event) => {
          if (event.defaultPrevented || !plainClick(event)) return;
          const { type, project } = read();
          const back = new URLSearchParams({ type });
          if (project) {
            back.set('project', project);
            const openRow = projects.find((candidate) => candidate.dataset.project === project);
            const track = openRow?.querySelector('.gallery-track');
            const slide = galleries.get(track)?.nearest();
            if (slide > 0) back.set('slide', String(slide));
            if (track?.clientWidth && track.scrollLeft) {
              back.set('rail', String(Math.round(track.scrollLeft)));
              back.set('rail-width', String(track.clientWidth));
            }
          }
          // Save the unscaled index position so it also works with older share links.
          if (window.scrollY > 0) back.set('at', String(Math.round(window.scrollY / indexScale())));
          history.replaceState(null, '', `#${back}`);
          link.href = `${address}?from=${encodeURIComponent(back.toString())}`;
        });
      }
    }
    toolbar.hidden = false;
    window.addEventListener('hashchange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('resize', stopPreviewMotion);
    window.addEventListener('pointerdown', interruptPreview, { capture: true });
    window.addEventListener('keydown', interruptPreview, { capture: true });
    window.addEventListener('wheel', interruptPreview, { passive: true });
    window.addEventListener('touchmove', interruptPreview, { passive: true });
    reducedMotion.addEventListener('change', stopPreviewMotion);
    render();

    for (const anchor of document.querySelectorAll('.skip-link, a.top-link')) {
      anchor.addEventListener('click', (event) => {
        if (!plainClick(event)) return;
        event.preventDefault();
        index.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      });
    }

    const scroll = read().scroll;
    if (scroll > 0) {
      const restore = () => window.scrollTo(0, scroll * indexScale());
      if (document.readyState === 'complete') restore();
      else window.addEventListener('load', restore, { once: true });
    } else {
      const expanded = index.querySelector('[data-expanded="true"] .gallery-single-slide')?.closest('[data-project]');
      if (expanded) window.scrollBy(0, expanded.getBoundingClientRect().top - header.offsetHeight);
    }

    let lastPosition = window.scrollY;
    let lastScroll = performance.now();
    let lastFrame = 0;
    let frame = 0;
    let scale = 1;
    let targetScale = 1;
    const hasOpenPreview = () => feed.querySelector('.project-inline[data-expanded="true"]') !== null;

    const resetFlow = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      scale = targetScale = 1;
      lastFrame = 0;
      feed.style.removeProperty('transform');
      feed.style.removeProperty('transform-origin');
      delete feed.dataset.scrolling;
    };

    const drawFlow = (time) => {
      if (hasOpenPreview()) {
        resetFlow();
        return;
      }
      if (time - lastScroll > 130) targetScale = 1;
      const elapsed = lastFrame ? Math.min(45, time - lastFrame) : 16;
      lastFrame = time;
      scale += (targetScale - scale) * (1 - Math.exp(-elapsed / (targetScale < scale ? 74 : 110)));
      if (targetScale === 1 && Math.abs(1 - scale) < .002) {
        resetFlow();
        return;
      }
      const viewportOffset = window.innerHeight * .28 - feedWindow.getBoundingClientRect().top;
      const origin = Math.max(0, Math.min(feed.offsetHeight, viewportOffset / indexScale()));
      feed.style.transformOrigin = `50% ${origin}px`;
      feed.style.transform = `scale(${scale.toFixed(4)})`;
      feed.dataset.scrolling = '';
      frame = requestAnimationFrame(drawFlow);
    };

    window.addEventListener('scroll', () => {
      const position = window.scrollY;
      const now = performance.now();
      const speed = Math.abs(position - lastPosition) / Math.min(50, Math.max(12, now - lastScroll));
      lastPosition = position;
      lastScroll = now;
      if (feed.hasAttribute('data-transitioning') || hasOpenPreview() || reducedMotion.matches) return;
      targetScale = 1 - Math.min(.23, speed * .05);
      if (frame || targetScale > .98) return;
      frame = requestAnimationFrame(drawFlow);
    }, { passive: true });
    narrowScreen.addEventListener('change', resetFlow);
    reducedMotion.addEventListener('change', resetFlow);
  }

  if (document.querySelector('[data-detail]')) {
    const from = new URLSearchParams(location.search).get('from');
    if (from) {
      const incoming = new URLSearchParams(from);
      const destination = new URLSearchParams();
      for (const key of ['type', 'project', 'slide', 'rail', 'rail-width', 'at']) {
        if (incoming.has(key)) destination.set(key, incoming.get(key));
      }
      for (const link of document.querySelectorAll('[data-index-link]')) link.href = `../index.html#${destination}`;
    }
  }

  const lightbox = document.querySelector('[data-lightbox-dialog]');
  if (lightbox?.showModal) {
    const image = lightbox.querySelector('[data-lightbox-image]');
    const caption = lightbox.querySelector('[data-lightbox-caption]');
    const close = lightbox.querySelector('[data-lightbox-close]');
    let opener;
    for (const link of document.querySelectorAll('[data-lightbox]')) {
      link.addEventListener('click', (event) => {
        if (!plainClick(event)) return;
        event.preventDefault();
        opener = link;
        lightbox.dataset.theme = link.closest('[data-theme]')?.dataset.theme ?? 'blue';
        image.src = link.href;
        updateImageState(image);
        image.alt = link.querySelector('img').alt;
        caption.textContent = link.dataset.caption;
        lightbox.showModal();
        close.focus();
      });
    }
    close.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', (event) => { if (event.target === lightbox) lightbox.close(); });
    lightbox.addEventListener('close', () => {
      image.removeAttribute('src');
      updateImageState(image);
      opener?.focus({ preventScroll: true });
    });
  }
})();
