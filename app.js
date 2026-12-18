(() => {
  'use strict';

  const frame = document.getElementById('frame');
  const form = document.getElementById('addr-form');
  const addr = document.getElementById('addr');
  const lockIcon = document.getElementById('lock-icon');
  const progress = document.getElementById('progress');
  const welcome = document.getElementById('welcome');
  const errorPage = document.getElementById('error-page');
  const errorMsg = document.getElementById('error-msg');
  const backBtn = document.getElementById('btn-back');
  const forwardBtn = document.getElementById('btn-forward');
  const reloadBtn = document.getElementById('btn-reload');
  const homeBtn = document.getElementById('btn-home');
  const newTabBtn = document.getElementById('btn-newtab');
  const statusText = document.getElementById('status-text');
  const statusUrl = document.getElementById('status-url');
  const errorBack = document.getElementById('btn-error-back');

  const HOME = '';
  let history = [];
  let index = -1;
  let progressTimer = null;

  function normalize(input) {
    let value = String(input || '').trim();
    if (!value) return '';
    if (!/^https?:\/\//i.test(value)) {
      value = /^[\w.-]+(:\d+)?(\/|$)/.test(value) ? 'https://' + value : 'https://' + value;
    }
    try {
      const u = new URL(value);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function setProgress(state) {
    clearTimeout(progressTimer);
    progress.classList.remove('loading', 'done');
    if (state) {
      void progress.offsetWidth;
      progress.classList.add(state);
    }
    if (state === 'done') {
      progressTimer = setTimeout(() => progress.classList.remove('done'), 600);
    }
  }

  function setLock(url) {
    const secure = /^https:\/\//i.test(url);
    lockIcon.textContent = secure ? '\u{1F512}' : '\u{1F513}';
    lockIcon.classList.toggle('insecure', !secure);
    lockIcon.title = secure ? 'HTTPS 安全连接' : 'HTTP 非安全连接';
  }

  function updateNavButtons() {
    backBtn.disabled = index <= 0;
    forwardBtn.disabled = index >= history.length - 1;
  }

  function showError(message) {
    errorMsg.textContent = message || '网址无效或目标站点拒绝访问。';
    errorPage.hidden = false;
    welcome.hidden = true;
    statusText.textContent = '加载失败';
  }

  function render(url) {
    errorPage.hidden = true;
    welcome.hidden = true;
    addr.value = url;
    statusUrl.textContent = url;
    statusText.textContent = '加载中…';
    setLock(url);
    setProgress('loading');
    frame.src = '/api/proxy?url=' + encodeURIComponent(url);
  }

  function go(input, fromHistory = false) {
    const url = normalize(input);
    if (!url) {
      showError('请输入有效的 http(s) 网址。');
      return;
    }
    if (!fromHistory) {
      history = history.slice(0, index + 1);
      history.push(url);
      index = history.length - 1;
    }
    updateNavButtons();
    render(url);
  }

  function back() {
    if (index <= 0) return;
    index -= 1;
    updateNavButtons();
    render(history[index]);
  }

  function forward() {
    if (index >= history.length - 1) return;
    index += 1;
    updateNavButtons();
    render(history[index]);
  }

  function reload() {
    if (index < 0) return;
    render(history[index]);
  }

  function goHome() {
    errorPage.hidden = true;
    welcome.hidden = false;
    frame.src = 'about:blank';
    addr.value = '';
    statusUrl.textContent = '';
    statusText.textContent = '就绪';
    setProgress('');
    index = -1;
    history = [];
    updateNavButtons();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    go(addr.value);
    addr.blur();
  });

  backBtn.addEventListener('click', back);
  forwardBtn.addEventListener('click', forward);
  reloadBtn.addEventListener('click', reload);
  homeBtn.addEventListener('click', goHome);
  errorBack.addEventListener('click', () => {
    errorPage.hidden = true;
    if (index >= 0) welcome.hidden = false;
  });

  newTabBtn.addEventListener('click', () => {
    const url = normalize(addr.value) || (index >= 0 ? history[index] : '');
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  });

  document.querySelectorAll('.quick').forEach((btn) => {
    btn.addEventListener('click', () => go(btn.dataset.url));
  });

  frame.addEventListener('load', () => {
    if (index < 0) return;
    statusText.textContent = '已完成';
    setProgress('done');
  });

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      addr.focus();
      addr.select();
      return;
    }
    if (e.key === 'F5') {
      e.preventDefault();
      reload();
      return;
    }
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); }
    if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); forward(); }
    if (tag !== 'input' && e.key === 'Escape') addr.blur();
  });

  function initServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      statusText.textContent = '当前浏览器不支持 Service Worker，部分资源可能无法加载';
      return;
    }
    navigator.serviceWorker.register('/sw.js').then(() => {
      if (!navigator.serviceWorker.controller && !sessionStorage.getItem('__wb_sw_reloaded')) {
        sessionStorage.setItem('__wb_sw_reloaded', '1');
        location.reload();
      }
    }).catch((err) => {
      console.warn('Service Worker registration failed', err);
    });
  }

  initServiceWorker();
  updateNavButtons();
})();
