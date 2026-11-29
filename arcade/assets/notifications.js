const arcadeNotices = (() => {
  'use strict';
  const box = get('arcade-notice');
  const title = get('notice-title');
  const detail = get('notice-detail');
  const ignore = get('notice-ignore');
  const reply = get('notice-reply');
  const nativePopover = typeof box.showPopover === 'function';
  const queue = [];
  let active;
  let timer;
  let incoming = new Set();

  function present() {
    const stage = get('player-stage');
    const fullscreen = document.fullscreenElement === stage;
    const host = fullscreen ? stage : document.body;
    if (box.parentElement !== host) {
      if (nativePopover && box.matches(':popover-open')) box.hidePopover();
      host.append(box);
    }
    // A regular fixed toast outside fullscreen does not depend on the
    // browser's popover state. Fullscreen needs the top layer above the game.
    if (!fullscreen || !nativePopover) {
      if (nativePopover && box.matches(':popover-open')) box.hidePopover();
      box.removeAttribute('popover');
    } else {
      box.setAttribute('popover', 'manual');
    }
    box.hidden = !active;
    if (active && fullscreen && nativePopover && !box.matches(':popover-open')) {
      try { box.showPopover(); }
      catch { box.removeAttribute('popover'); }
    }
  }

  function show() {
    while (!active && queue.length) {
      const notice = queue.shift();
      if (notice.suppressed?.()) continue;
      active = notice;
      title.textContent = notice.title;
      detail.textContent = notice.detail;
      const preview = get('notice-preview');
      preview.textContent = String(notice.body || '').slice(0, 500);
      preview.hidden = !notice.body;
      present();
      timer = setTimeout(dismiss, 8000);
    }
  }

  function dismiss(advance = true) {
    clearTimeout(timer);
    active = undefined;
    if (nativePopover && box.matches(':popover-open')) box.hidePopover();
    box.hidden = true;
    if (advance) show();
  }

  function push(notice) {
    if (notice.suppressed?.()) return;
    if (queue.length >= 20) queue.shift();
    queue.push(notice);
    show();
  }

  function recheck() {
    if (active?.suppressed?.()) dismiss();
  }

  ignore.onclick = () => dismiss();
  reply.onclick = async () => {
    if (!active) return;
    const notice = active;
    const session = profileSession;
    dismiss(false);
    try {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      if (session === profileSession && !document.fullscreenElement) notice.reply();
    } finally {
      show();
    }
  };

  document.addEventListener('fullscreenchange', present);
  present();
  window.addEventListener('arcade-session-change', () => {
    incoming = new Set();
    queue.length = 0;
    dismiss();
  });
  window.addEventListener('arcade-friends-updated', event => {
    const requests = event.detail.filter(person => person.relationship === 'incoming');
    const previous = incoming;
    incoming = new Set(requests.map(person => person.username));
    recheck();
    for (const person of requests) {
      if (previous.has(person.username)) continue;
      push({
        title:'Richiesta di amicizia', detail:person.username,
        suppressed:() => !incoming.has(person.username),
        reply:() => get('public-profile').dispatchEvent(new CustomEvent('arcade-open-player', {detail:person}))
      });
    }
  });

  return {push, recheck};
})();
