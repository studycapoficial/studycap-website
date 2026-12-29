(() => {
  'use strict';

  const CONSENT_KEY = 'studycap_cookie_consent';
  const scriptEl = document.currentScript;
  const scriptSrc = scriptEl ? scriptEl.src : '';
  const assetsBase = scriptSrc ? scriptSrc.replace(/capy-cookie\.js(?:\?.*)?$/, '') : './assets/';
  const siteRoot = assetsBase.replace(/assets\/$/, '');

  function getSavedConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY);
    } catch {
      return null;
    }
  }

  function saveConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function enableAnalyticsIfAccepted() {
    if (typeof window.__studycapEnableAnalytics === 'function') {
      window.__studycapEnableAnalytics();
    }
  }

  function mountBanner() {
    const saved = getSavedConsent();
    if (saved === 'accepted') {
      enableAnalyticsIfAccepted();
      return;
    }
    if (saved === 'declined') {
      return;
    }

    const toast = document.createElement('div');
    toast.className = 'capy-cookie-toast';
    toast.setAttribute('role', 'dialog');
    toast.setAttribute('aria-label', 'Aviso de cookies');

    const privacyHref = `${siteRoot}privacidade/`;
    const cookieSheetSrc = `${assetsBase}capy-cookie-sheet.webp`;

    toast.innerHTML = `
      <div class="capy-cookie-art" aria-hidden="true">
        <div class="capy-cookie-sprite" style="background-image: url('${cookieSheetSrc}');"></div>
        <div class="capy-cookie-crumbs"><i></i><i></i><i></i></div>
      </div>
      <div class="capy-cookie-body">
        <p class="capy-cookie-title">Um lanchinho antes de estudar? 🍪</p>
        <p class="capy-cookie-text">
          Usamos cookies do Firebase Analytics para entender como o site é usado e melhorar o StudyCap.
          Veja nossa <a href="${privacyHref}">Política de Privacidade</a>.
        </p>
        <div class="capy-cookie-actions">
          <button type="button" class="capy-cookie-btn capy-cookie-btn--accept">Aceitar</button>
          <button type="button" class="capy-cookie-btn capy-cookie-btn--decline">Recusar</button>
        </div>
      </div>
    `;

    function closeToast(choice) {
      saveConsent(choice);
      if (choice === 'accepted') {
        enableAnalyticsIfAccepted();
      }
      toast.setAttribute('data-closing', 'true');
      setTimeout(() => toast.remove(), 220);
    }

    toast.querySelector('.capy-cookie-btn--accept').addEventListener('click', () => closeToast('accepted'));
    toast.querySelector('.capy-cookie-btn--decline').addEventListener('click', () => closeToast('declined'));

    document.body.appendChild(toast);
  }

  // Proteção básica contra arraste e clique direito direto em imagens
  document.addEventListener('dragstart', (e) => {
    if (e.target && e.target.tagName === 'IMG') {
      e.preventDefault();
    }
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.target && e.target.tagName === 'IMG') {
      e.preventDefault();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBanner, { once: true });
  } else {
    mountBanner();
  }
})();
