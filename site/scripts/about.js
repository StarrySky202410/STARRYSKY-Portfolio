(() => {
  const trigger = document.querySelector('[data-about-trigger]');
  const drawer = document.querySelector('[data-about-drawer]');
  if (!trigger || typeof drawer?.showModal !== 'function') return;
  const scroll = drawer.querySelector('[data-about-scroll]') ?? drawer;

  trigger.addEventListener('click', () => {
    drawer.returnValue = '';
    drawer.showModal();
    scroll.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
  });

  drawer.addEventListener('close', () => {
    trigger.setAttribute('aria-expanded', 'false');
    if (drawer.returnValue !== 'works') trigger.focus({ preventScroll: true });
  });

  drawer.addEventListener('click', (event) => {
    if (event.target !== drawer) return;
    const { left, top, right, bottom } = drawer.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) drawer.close();
  });

  drawer.querySelector('[data-about-works]').addEventListener('click', (event) => {
    const index = document.querySelector('[data-index]');
    if (!index || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    drawer.close('works');
    index.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
})();
