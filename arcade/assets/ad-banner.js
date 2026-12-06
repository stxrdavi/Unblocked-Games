(() => {
  const banner = document.getElementById('ad-banner');
  const slot = document.getElementById('ad-banner-slot');
  const consent = document.getElementById('ad-banner-consent');
  const preferences = document.getElementById('ad-preferences');
  const home = document.getElementById('home');
  if (!banner || !slot || !consent || !preferences || !home) return;

  const infoDialog = document.getElementById('ad-info-dialog');
  const infoClose = document.getElementById('ad-info-close');
  let infoTrigger;
  const openInfo = event => {
    if (!infoDialog || infoDialog.open) return;
    infoTrigger = event.currentTarget;
    infoDialog.showModal();
  };
  document.getElementById('ad-info-open')?.addEventListener('click', openInfo);
  document.getElementById('ad-info-footer')?.addEventListener('click', openInfo);
  infoClose?.addEventListener('click', () => infoDialog.close());
  infoDialog?.addEventListener('close', () => {
    if (infoTrigger?.getClientRects().length) infoTrigger.focus({preventScroll:true});
    else document.querySelector('.brand')?.focus({preventScroll:true});
  });

  // The publisher reports Adsterra approval for the site's about:blank launcher.
  // Allow that same-origin launcher while excluding unrelated embedding sites.
  if (window.self !== window.top) {
    try {
      const topURL = new URL(window.top.location.href);
      if (topURL.href !== 'about:blank' && topURL.origin !== window.location.origin) return;
    } catch { return; }
  }

  const consentKey = 'arcade-adsterra-consent-v1';
  const units = {
    desktop: {key:'fac6bc52af5affd2f96bcfb43c6bab47', format:'iframe', height:90, width:728, params:{}},
    mobile: {key:'02c974818e2730c0a4d7c927e70eef0d', format:'iframe', height:50, width:320, params:{}}
  };
  let choice = '';
  try { choice = localStorage.getItem(consentKey) || ''; } catch {}
  const closeDuration = 210000; // 3 minutes 30 seconds; retain the existing ad.
  let reopenTimer;
  let dismissed = false;
  let loaded = false;
  let failed = false;
  let activeUnit;
  const save = value => {
    choice = value;
    try { localStorage.setItem(consentKey, value); } catch {}
  };
  const measure = () => document.body.style.setProperty('--ad-clearance', `${banner.getBoundingClientRect().height + 28}px`);
  const update = () => {
    const width = document.documentElement.clientWidth;
    // Never scale, crop or swap a live advertisement on resize.
    const fits = width >= (activeUnit?.width === 728 ? 776 : 320);
    banner.hidden = dismissed || failed || home.hidden || !fits || choice === 'rejected' || !!document.fullscreenElement;
    if (banner.hidden) return;
    const format = activeUnit ? (activeUnit.width === 728 ? 'desktop' : 'mobile') : (width >= 800 ? 'desktop' : 'mobile');
    banner.dataset.format = format;
    consent.hidden = choice === 'accepted';
    slot.hidden = choice !== 'accepted';
    if (choice === 'accepted' && !loaded) {
      activeUnit = units[format];
      loaded = true;
      window.atOptions = {...activeUnit, params:{}};
      const script = document.createElement('script');
      script.setAttribute('data-cfasync', 'false');
      script.src = `https://bauval.org/22/${activeUnit.key}`;
      script.onerror = () => { failed = true; banner.hidden = true; slot.replaceChildren(); };
      slot.append(script);
    }
    measure();
  };
  preferences.hidden = false;
  document.getElementById('ad-banner-close').addEventListener('click', () => {
    dismissed = true;
    banner.hidden = true;
    clearTimeout(reopenTimer);
    if (choice === 'accepted') {
      reopenTimer = setTimeout(() => { dismissed = false; update(); }, closeDuration);
    } else {
      save('rejected');
    }
    document.querySelector('.brand')?.focus({preventScroll:true});
  });
  document.getElementById('ad-banner-accept').addEventListener('click', () => { save('accepted'); update(); document.getElementById('ad-banner-close').focus({preventScroll:true}); });
  document.getElementById('ad-banner-reject').addEventListener('click', () => { save('rejected'); update(); });
  preferences.addEventListener('click', () => {
    // Reloading after a changed choice removes the already loaded third-party code.
    try { localStorage.removeItem(consentKey); } catch {}
    if (loaded) { location.reload(); return; }
    clearTimeout(reopenTimer);
    choice = ''; dismissed = false; failed = false; update();
    document.getElementById('ad-banner-accept').focus({preventScroll:true});
  });
  new MutationObserver(update).observe(home, {attributes:true, attributeFilter:['hidden']});
  new ResizeObserver(measure).observe(banner);
  window.addEventListener('resize', update);
  document.addEventListener('fullscreenchange', update);
  update();
})();
