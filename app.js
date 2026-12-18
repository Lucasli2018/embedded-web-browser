(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    tabs: $('tabs'), newTab: $('btn-new-tab'), theme: $('btn-theme'), fullscreen: $('btn-fullscreen'),
    back: $('btn-back'), forward: $('btn-forward'), reload: $('btn-reload'), home: $('btn-home'),
    form: $('addr-form'), addr: $('addr'), siteIcon: $('site-icon'), bookmark: $('btn-bookmark'),
    external: $('btn-open-external'), bmList: $('bm-list'), addBm: $('btn-add-bm'),
    progress: $('progress'), viewport: $('viewport'), welcome: $('welcome'),
    errorPage: $('error-page'), errorMsg: $('error-msg'), errorBack: $('btn-error-back'),
    statusText: $('status-text'), statusUrl: $('status-url'), statusDot: $('status-dot'),
    quickGrid: $('quick-grid'),
    find: $('btn-find'), history: $('btn-history'),
    findbar: $('findbar'), findInput: $('find-input'), findCount: $('find-count'),
    findPrev: $('find-prev'), findNext: $('find-next'), findClose: $('find-close'),
    historyPanel: $('history-panel'), historyClose: $('history-close'),
    historyList: $('history-list'), panelMask: $('panel-mask'), toast: $('toast'),
  };

  const ICON = {
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
  };

  const QUICK = [
    { name: 'Example', url: 'https://example.com', icon: 'E' },
    { name: 'Wikipedia', url: 'https://www.wikipedia.org', icon: 'W' },
    { name: '百度', url: 'https://www.baidu.com', icon: '百' },
    { name: 'Hacker News', url: 'https://news.ycombinator.com', icon: 'Y' },
    { name: 'GitHub', url: 'https://github.com', icon: 'G' },
    { name: 'MDN', url: 'https://developer.mozilla.org', icon: 'M' },
  ];
  const DEFAULT_BOOKMARKS = QUICK.slice(0, 4);
  const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads';

  function readStore(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage disabled */ }
  }

  let bookmarks = readStore('wb.bookmarks', DEFAULT_BOOKMARKS);
  let theme = readStore('wb.theme', 'light');
  let tabs = [];
  let activeId = null;
  let seq = 0;
  let progressTimer = null;
  let toastTimer = null;
  let zoom = 1;
  let draggingTabId = null;

  const activeTab = () => tabs.find((t) => t.id === activeId) || null;
  const currentUrl = (tab) => (tab && tab.index >= 0 ? tab.history[tab.index] : '');

  function titleFor(url) {
    if (!url) return '新标签页';
    try {
      const u = new URL(url);
      if (/^www\.bing\.com$/i.test(u.hostname)) {
        return '搜索: ' + (u.searchParams.get('q') || '');
      }
      return u.hostname.replace(/^www\./, '');
    } catch {
      return url.slice(0, 30);
    }
  }

  function ensureFrame(tab) {
    if (tab.frame) return;
    const frame = document.createElement('iframe');
    frame.className = 'page-frame';
    frame.title = '网页内容';
    frame.setAttribute('sandbox', SANDBOX);
    frame.addEventListener('load', () => {
      if (tab.id !== activeId || tab.index < 0) return;
      setStatus('已完成', 'ok');
      setProgress('done');
    });
    els.viewport.insertBefore(frame, els.welcome);
    tab.frame = frame;
  }

  function activateTab(id) {
    activeId = id;
    tabs.forEach((tab) => {
      ensureFrame(tab);
      tab.frame.style.display = tab.id === id ? 'block' : 'none';
    });
    const tab = activeTab();
    if (!tab) return;
    if (currentUrl(tab)) {
      els.welcome.hidden = true;
      els.errorPage.hidden = true;
      els.addr.value = currentUrl(tab);
      els.statusUrl.textContent = currentUrl(tab);
      setSiteIcon(currentUrl(tab));
    } else {
      els.welcome.hidden = false;
      els.errorPage.hidden = true;
      els.addr.value = '';
      els.statusUrl.textContent = '';
      setStatus('就绪', 'ok');
      setProgress('');
      setSiteIcon('');
    }
    updateTabs();
    updateNav();
    updateBookmarkBtn();
  }

  function createTab() {
    const tab = { id: ++seq, history: [], index: -1, frame: null };
    tabs.push(tab);

    const el = document.createElement('div');
    el.className = 'tab';
    el.dataset.id = String(tab.id);
    el.draggable = true;
    el.innerHTML =
      '<span class="tab-favicon">◈</span>' +
      '<span class="tab-title"></span>' +
      '<button class="tab-close" title="关闭标签页" aria-label="关闭标签页">×</button>';
    el.addEventListener('click', (e) => {
      if (!e.target.closest('.tab-close')) activateTab(tab.id);
    });
    el.addEventListener('dragstart', (e) => {
      draggingTabId = tab.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(tab.id));
      requestAnimationFrame(() => el.classList.add('dragging'));
    });
    el.addEventListener('dragend', () => {
      draggingTabId = null;
      el.classList.remove('dragging');
      syncTabOrderFromDOM();
    });
    el.addEventListener('dragover', (e) => {
      if (draggingTabId === null || draggingTabId === tab.id) return;
      e.preventDefault();
      const draggedEl = els.tabs.querySelector(`[data-id="${draggingTabId}"]`);
      if (!draggedEl) return;
      const rect = el.getBoundingClientRect();
      els.tabs.insertBefore(draggedEl, e.clientX < rect.left + rect.width / 2 ? el : el.nextSibling);
      syncTabOrderFromDOM();
    });
    el.querySelector('.tab-close').addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(tab.id);
    });
    els.tabs.appendChild(el);
    activateTab(tab.id);
    return tab;
  }

  function closeTab(id) {
    const i = tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const el = els.tabs.querySelector(`[data-id="${id}"]`);
    if (el) el.remove();
    if (tabs[i].frame) tabs[i].frame.remove();
    tabs.splice(i, 1);
    if (tabs.length === 0) {
      createTab();
    } else if (activeId === id) {
      activateTab(tabs[Math.max(0, i - 1)].id);
    } else {
      updateTabs();
    }
  }

  function updateTabs() {
    Array.from(els.tabs.children).forEach((el) => {
      const tab = tabs.find((t) => t.id === Number(el.dataset.id));
      if (!tab) return;
      el.classList.toggle('active', tab.id === activeId);
      const title = titleFor(currentUrl(tab));
      el.querySelector('.tab-title').textContent = title;
      el.title = title;
    });
  }

  function updateNav() {
    const tab = activeTab();
    els.back.disabled = !tab || tab.index <= 0;
    els.forward.disabled = !tab || tab.index >= tab.history.length - 1;
  }

  function setProgress(state) {
    clearTimeout(progressTimer);
    els.progress.classList.remove('loading', 'done');
    if (state) {
      void els.progress.offsetWidth;
      els.progress.classList.add(state);
    }
    if (state === 'done') {
      progressTimer = setTimeout(() => els.progress.classList.remove('done'), 650);
    }
  }

  function setStatus(text, state = 'ok') {
    els.statusText.textContent = text;
    els.statusDot.classList.toggle('loading', state === 'loading');
    els.statusDot.classList.toggle('error', state === 'error');
  }

  function setSiteIcon(url) {
    if (!url) {
      els.siteIcon.innerHTML = ICON.globe;
      els.siteIcon.className = 'addr-icon';
      els.siteIcon.title = '';
      return;
    }
    const secure = /^https:\/\//i.test(url);
    els.siteIcon.innerHTML = secure ? ICON.lock : ICON.unlock;
    els.siteIcon.className = 'addr-icon' + (secure ? '' : ' insecure');
    els.siteIcon.title = secure ? 'HTTPS 安全连接' : 'HTTP 非安全连接';
  }

  function showToast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 900);
  }

  function applyZoom() {
    tabs.forEach((tab) => {
      if (tab.frame) tab.frame.style.zoom = String(zoom);
    });
    showToast(Math.round(zoom * 100) + '%');
  }

  function changeZoom(delta) {
    zoom = Math.min(2, Math.max(0.5, Math.round((zoom + delta) * 10) / 10));
    applyZoom();
  }

  function openFind() {
    els.findbar.hidden = false;
    els.findInput.focus();
    els.findInput.select();
  }

  function closeFind() {
    els.findbar.hidden = true;
    const tab = activeTab();
    if (tab && tab.frame) {
      try { tab.frame.contentWindow?.focus(); } catch { /* cross-origin guard */ }
    }
  }

  function runFind(backward = false) {
    const query = els.findInput.value;
    const tab = activeTab();
    if (!query || !tab || !tab.frame) return;
    let found = false;
    try {
      const win = tab.frame.contentWindow;
      win.focus();
      found = win.find(query, false, backward, true, false, false);
    } catch { /* find unavailable */ }
    els.findCount.textContent = found ? '已找到' : '无结果';
  }

  function syncTabOrderFromDOM() {
    const order = Array.from(els.tabs.children).map((el) => Number(el.dataset.id));
    tabs.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }

  function openHistory() {
    els.historyPanel.hidden = false;
    els.panelMask.hidden = false;
    renderHistory();
  }

  function closeHistory() {
    els.historyPanel.hidden = true;
    els.panelMask.hidden = true;
  }

  function renderHistory() {
    const tab = activeTab();
    els.historyList.replaceChildren();
    if (!tab || tab.history.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent = '当前标签页暂无访问记录';
      els.historyList.appendChild(empty);
      return;
    }
    for (let i = tab.history.length - 1; i >= 0; i -= 1) {
      const url = tab.history[i];
      const btn = document.createElement('button');
      btn.className = 'history-item' + (i === tab.index ? ' current' : '');
      const title = document.createElement('span');
      title.className = 'history-title';
      title.textContent = titleFor(url);
      const link = document.createElement('span');
      link.className = 'history-url';
      link.textContent = url;
      btn.append(title, link);
      btn.addEventListener('click', () => {
        tab.index = i;
        render(tab, url);
        closeHistory();
      });
      els.historyList.appendChild(btn);
    }
  }

  function showError(message) {
    els.errorMsg.textContent = message || '网址无效或目标站点拒绝访问。';
    els.errorPage.hidden = false;
    els.welcome.hidden = true;
    setStatus('加载失败', 'error');
    setProgress('');
  }

  function normalize(input) {
    const value = String(input || '').trim();
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) {
      try {
        const u = new URL(value);
        return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
      } catch {
        return '';
      }
    }
    if (/^(localhost|\[[^\]]+\]|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:\/.*)?$/i.test(value)) {
      try { return new URL('https://' + value).href; } catch { /* fall through */ }
    }
    return 'https://www.bing.com/search?q=' + encodeURIComponent(value);
  }

  function render(tab, url) {
    ensureFrame(tab);
    els.errorPage.hidden = true;
    els.welcome.hidden = true;
    els.addr.value = url;
    els.statusUrl.textContent = url;
    setSiteIcon(url);
    setStatus('加载中…', 'loading');
    setProgress('loading');
    tab.frame.src = '/api/proxy?url=' + encodeURIComponent(url);
    updateTabs();
    updateNav();
    updateBookmarkBtn();
  }

  function go(input) {
    const url = normalize(input);
    if (!url) {
      showError('请输入有效的网址或搜索词。');
      return;
    }
    const tab = activeTab() || createTab();
    tab.history = tab.history.slice(0, tab.index + 1);
    tab.history.push(url);
    tab.index = tab.history.length - 1;
    render(tab, url);
  }

  function step(delta) {
    const tab = activeTab();
    if (!tab) return;
    const next = tab.index + delta;
    if (next < 0 || next >= tab.history.length) return;
    tab.index = next;
    render(tab, tab.history[next]);
  }

  function reload() {
    const tab = activeTab();
    if (tab && currentUrl(tab)) render(tab, currentUrl(tab));
  }

  function goHome() {
    const tab = activeTab();
    if (!tab) return;
    tab.history = [];
    tab.index = -1;
    if (tab.frame) tab.frame.src = 'about:blank';
    activateTab(tab.id);
  }

  function renderBookmarks() {
    els.bmList.replaceChildren();
    bookmarks.forEach((bm) => {
      const btn = document.createElement('button');
      btn.className = 'bm-item';
      btn.title = bm.url + '（右键移除）';
      const dot = document.createElement('span');
      dot.className = 'bm-dot';
      dot.textContent = bm.icon || '★';
      const label = document.createElement('span');
      label.textContent = bm.name;
      btn.append(dot, label);
      btn.addEventListener('click', () => go(bm.url));
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        bookmarks = bookmarks.filter((b) => b.url !== bm.url);
        writeStore('wb.bookmarks', bookmarks);
        renderBookmarks();
        updateBookmarkBtn();
      });
      els.bmList.appendChild(btn);
    });
  }

  function updateBookmarkBtn() {
    const url = currentUrl(activeTab());
    const saved = !!url && bookmarks.some((b) => b.url === url);
    els.bookmark.classList.toggle('active', saved);
    els.bookmark.innerHTML = ICON.star;
    els.bookmark.title = saved ? '取消收藏' : '收藏当前页';
  }

  function toggleBookmark() {
    const url = currentUrl(activeTab());
    if (!url) return;
    const i = bookmarks.findIndex((b) => b.url === url);
    if (i >= 0) {
      bookmarks.splice(i, 1);
    } else {
      bookmarks.push({ name: titleFor(url), url, icon: '★' });
    }
    writeStore('wb.bookmarks', bookmarks);
    renderBookmarks();
    updateBookmarkBtn();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    els.theme.innerHTML = theme === 'light' ? ICON.moon : ICON.sun;
    els.theme.title = theme === 'light' ? '切换到深色主题' : '切换到浅色主题';
  }

  function initQuick() {
    els.quickGrid.replaceChildren();
    QUICK.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'quick-card';
      const icon = document.createElement('span');
      icon.className = 'quick-icon';
      icon.textContent = item.icon;
      const meta = document.createElement('span');
      meta.className = 'quick-meta';
      const name = document.createElement('span');
      name.className = 'quick-name';
      name.textContent = item.name;
      const url = document.createElement('span');
      url.className = 'quick-url';
      url.textContent = item.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
      meta.append(name, url);
      btn.append(icon, meta);
      btn.addEventListener('click', () => go(item.url));
      els.quickGrid.appendChild(btn);
    });
  }

  function initEvents() {
    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      go(els.addr.value);
      els.addr.blur();
    });
    els.newTab.addEventListener('click', () => createTab());
    els.back.addEventListener('click', () => step(-1));
    els.forward.addEventListener('click', () => step(1));
    els.reload.addEventListener('click', reload);
    els.home.addEventListener('click', goHome);
    els.bookmark.addEventListener('click', toggleBookmark);
    els.addBm.addEventListener('click', toggleBookmark);
    els.errorBack.addEventListener('click', goHome);
    els.external.addEventListener('click', () => {
      const url = currentUrl(activeTab());
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
    });
    els.history.addEventListener('click', openHistory);
    els.historyClose.addEventListener('click', closeHistory);
    els.panelMask.addEventListener('click', closeHistory);

    els.find.addEventListener('click', openFind);
    els.findInput.addEventListener('input', () => runFind(false));
    els.findInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runFind(e.shiftKey); }
    });
    els.findPrev.addEventListener('click', () => runFind(true));
    els.findNext.addEventListener('click', () => runFind(false));
    els.findClose.addEventListener('click', closeFind);

    els.theme.addEventListener('click', () => {
      theme = theme === 'light' ? 'dark' : 'light';
      writeStore('wb.theme', theme);
      applyTheme();
    });
    els.fullscreen.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    });

    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'l') { e.preventDefault(); els.addr.focus(); els.addr.select(); return; }
      if (mod && key === 't') { e.preventDefault(); createTab(); els.addr.focus(); return; }
      if (mod && key === 'w') { e.preventDefault(); if (tabs.length > 1) closeTab(activeId); return; }
      if (mod && key === 'f') { e.preventDefault(); openFind(); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); changeZoom(0.1); return; }
      if (mod && e.key === '-') { e.preventDefault(); changeZoom(-0.1); return; }
      if (mod && e.key === '0') { e.preventDefault(); zoom = 1; applyZoom(); return; }
      if (e.key === 'F5') { e.preventDefault(); reload(); return; }
      if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'Escape') {
        if (!els.findbar.hidden) closeFind();
        else if (!els.historyPanel.hidden) closeHistory();
        else els.addr.blur();
      }
    });
  }

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      setStatus('当前浏览器不支持 Service Worker，部分资源可能无法加载', 'error');
      return;
    }
    navigator.serviceWorker.register('/sw.js').then(() => {
      if (!navigator.serviceWorker.controller && !sessionStorage.getItem('__wb_sw_reloaded')) {
        sessionStorage.setItem('__wb_sw_reloaded', '1');
        location.reload();
      }
    }).catch((err) => console.warn('Service Worker registration failed', err));
  }

  applyTheme();
  initQuick();
  renderBookmarks();
  initEvents();
  initServiceWorker();
  createTab();
})();
