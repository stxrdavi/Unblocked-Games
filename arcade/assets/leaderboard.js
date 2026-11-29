(() => {
  'use strict';
  const dialog = get('leaderboard-dialog');
  const list = get('leaderboard-list');
  const status = get('leaderboard-status');
  const refresh = get('leaderboard-refresh');
  const tabs = [...dialog.querySelectorAll('[data-ranking]')];
  const format = new Intl.NumberFormat('it');
  const categories = {
    players: {title:'Chi gioca di più', unit:'Tempo totale', label:'Classifica ore di gioco', note:'Tempo registrato dagli account, aggiornato ogni 30 secondi di gioco. Gli account bannati sono esclusi.'},
    games: {title:'I giochi più giocati', unit:'Ore complessive', label:'Classifica giochi più giocati', note:'Ordine per tempo totale registrato dagli account. Le partite degli ospiti non sono incluse.'},
    chat: {title:'Le voci della community', unit:'Messaggi', label:'Classifica chat globale', note:'Messaggi presenti nella chat globale, inclusi gli ospiti. Ogni ospite è identificato dal proprio browser.'}
  };
  let category = 'players';
  let data;
  let loadedAt = 0;
  let pending;

  function hours(seconds) {
    const minutes = Math.floor(Math.max(0, Number(seconds) || 0) / 60);
    return minutes < 60 ? format.format(minutes)+' min' : format.format(Math.floor(minutes / 60))+' h '+minutes % 60+' min';
  }

  function render() {
    const config = categories[category];
    get('leaderboard-category').textContent = config.title;
    get('leaderboard-unit').textContent = config.unit;
    get('leaderboard-note').textContent = config.note;
    list.setAttribute('aria-label', config.label);
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.ranking === category)));
    const rows = data?.[category] || [];
    list.replaceChildren(...rows.map((row, index) => {
      const item = document.createElement('li');
      item.className = 'leaderboard-row';
      const rank = document.createElement('span');
      rank.className = 'leaderboard-rank';
      rank.textContent = String(index + 1).padStart(2, '0');
      rank.setAttribute('aria-label', 'Posizione '+(index + 1));
      const identity = document.createElement('div');
      identity.className = 'leaderboard-identity';
      const name = document.createElement('strong');
      const detail = document.createElement('span');
      const value = document.createElement('strong');
      value.className = 'leaderboard-value';
      if (category === 'games') {
        const game = byId.get(row.game);
        name.textContent = game?.title || 'Gioco non più nel catalogo';
        detail.textContent = format.format(row.players)+' '+(Number(row.players) === 1 ? 'giocatore' : 'giocatori');
        value.textContent = hours(row.seconds);
        if (game?.cover) {
          const cover = document.createElement('img');
          cover.src = game.cover;
          cover.alt = '';
          cover.loading = 'lazy';
          cover.decoding = 'async';
          cover.addEventListener('error', () => cover.remove(), {once:true});
          identity.append(cover);
        }
      } else {
        name.textContent = row.username;
        detail.textContent = category === 'players' ? 'Tempo di gioco' : row.is_guest ? 'Ospite' : 'Account Arcade';
        value.textContent = category === 'players' ? hours(row.seconds) : format.format(row.messages);
      }
      const text = document.createElement('div');
      text.append(name, detail);
      identity.append(text);
      item.append(rank, identity, value);
      return item;
    }));
    if (pending) status.textContent = 'Caricamento classifiche…';
    else status.textContent = data && !rows.length ? 'Ancora nessuna attività registrata in questa classifica.' : '';
  }

  async function load(force = false) {
    if (pending) return;
    if (!force && data && Date.now() - loadedAt < 60000) { render(); return; }
    const request = new AbortController();
    pending = request;
    refresh.disabled = true;
    list.setAttribute('aria-busy', 'true');
    render();
    try {
      const response = await fetch(authBase+'/rest/v1/rpc/arcade_leaderboards', {
        method:'POST', headers:{apikey:authKey, 'Content-Type':'application/json'},
        body:'{}', signal:AbortSignal.any([request.signal, AbortSignal.timeout(15000)])
      });
      if (!response.ok) throw new Error('Leaderboard unavailable');
      const result = await response.json();
      if (!result || !Object.keys(categories).every(key => Array.isArray(result[key]) && result[key].every(row => row && typeof row === 'object'))) throw new Error('Invalid leaderboard');
      if (pending !== request) return;
      data = Object.fromEntries(Object.keys(categories).map(key => [key, result[key].slice(0, 50)]));
      loadedAt = Date.now();
      pending = null;
      render();
    } catch {
      if (pending !== request) return;
      pending = null;
      render();
      status.textContent = 'Classifiche al momento non disponibili. Premi Aggiorna per riprovare.';
    } finally {
      if (!pending) {
        refresh.disabled = false;
        list.setAttribute('aria-busy', 'false');
      }
    }
  }

  get('leaderboard-open').addEventListener('click', () => {
    if (!dialog.open) dialog.showModal();
    load();
  });
  get('leaderboard-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    pending?.abort();
    pending = null;
    refresh.disabled = false;
    list.setAttribute('aria-busy', 'false');
  });
  tabs.forEach(tab => tab.addEventListener('click', () => {
    category = tab.dataset.ranking;
    render();
  }));
  refresh.addEventListener('click', () => load(true));
})();
