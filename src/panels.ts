// Side panels with the full text and pictures. They are <dialog> elements already in the page.
// Opening one adds a history entry, so the phone's Back button closes the panel, not the site.
export function setupPanels() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const from = new Map<string, { link: HTMLElement; y: number }>(); // for each panel, the link that opened it and where the page was
  // going back makes the browser jump to the chapter's top; undo that before anything else on the page reacts to the scroll
  let place = -1;
  const stay = () => { if (place >= 0 && Math.abs(scrollY - place) > 1) scrollTo({ top: place, behavior: 'instant' }); };
  addEventListener('scroll', stay);
  const show = (id: string) => {
    const panel = document.getElementById(id);
    if (!(panel instanceof HTMLDialogElement) || panel.open) return;
    panel.showModal(); panel.scrollTop = 0;
    if (!calm.matches) panel.querySelectorAll<HTMLVideoElement>('[data-clip]').forEach(v => { v.play().catch(() => {}); });
  };
  const shut = (panel: HTMLDialogElement) => {
    panel.querySelectorAll<HTMLVideoElement>('video').forEach(v => v.pause());
    panel.querySelectorAll('iframe').forEach(f => { f.replaceWith(f.previousPlace!); });
    panel.close();
  };

  document.addEventListener('click', e => {
    const target = e.target as Element, opener = target.closest<HTMLAnchorElement>('[data-open]'), closer = target.closest('[data-close]'), video = target.closest<HTMLAnchorElement>('[data-youtube]');
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (opener) {
      e.preventDefault();
      const id = opener.hash.slice(1);
      from.set(id, { link: opener, y: scrollY });
      history.pushState({ panel: id }, '');
      show(id); // from inside another panel, it lies on top of that one
      if ('play' in opener.dataset) document.querySelector<HTMLElement>('dialog[open] [data-youtube]')?.click(); // "Watch" was the press on play
    }
    if (closer || target instanceof HTMLDialogElement) { e.preventDefault(); history.back(); }
    if (video) { // YouTube is only contacted once the visitor presses play
      e.preventDefault();
      const frame = document.createElement('iframe');
      frame.src = `https://www.youtube-nocookie.com/embed/${video.dataset.youtube}?autoplay=1&rel=0`;
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.title = video.textContent!; frame.previousPlace = video;
      video.replaceWith(frame); frame.focus();
    }
  });
  document.addEventListener('cancel', e => { if (e.target instanceof HTMLDialogElement) { e.preventDefault(); history.back(); } }, true); // Escape key
  document.addEventListener('close', e => { if (e.target instanceof HTMLDialogElement && history.state?.panel === e.target.id) history.back(); }, true); // closed some other way
  addEventListener('popstate', () => {
    const wanted: string | undefined = history.state?.panel;
    for (const panel of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) if (panel.id !== wanted) {
      shut(panel);
      // it also clears the focus once this event is over; then return it to the link that opened the panel
      const was = from.get(panel.id), opener = was && !was.link.hasAttribute('tabindex') ? was.link : document.querySelector<HTMLElement>(`[data-open][href="#${panel.id}"]:not([tabindex])`);
      if (was) place = was.y;
      setTimeout(() => { stay(); opener?.focus({ preventScroll: true }); setTimeout(() => { place = -1; }, 60); });
    }
    if (wanted) show(wanted);
  });

  if (location.hash.startsWith('#d-')) { // a panel's own address: put its chapter behind it, so closing works
    const id = location.hash.slice(1), chapter = document.getElementById(id)?.querySelector<HTMLAnchorElement>('[data-close]')?.hash;
    if (chapter) { document.querySelector(chapter)!.scrollIntoView(); history.replaceState(null, '', chapter); history.pushState({ panel: id }, ''); show(id); }
  } else if (history.state?.panel) show(history.state.panel); // page reloaded with a panel open
}
declare global { interface HTMLIFrameElement { previousPlace?: Element } }
