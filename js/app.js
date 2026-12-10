/**
 * Avenova Storefront Interactive Logic
 * - Sepete ekle / çıkar / adet artır-azalt (localStorage kalıcılık)
 * - Masaüstü & Mobil canlı sepet rozeti + kayan sepet çekmecesi
 * - Ürün hızlı inceleme penceresi
 * - Favoriler
 * - Ana ekran video oynatıcı kontrolü (assets/hero-video.mp4 hazır slot)
 */

(function () {
  'use strict';

  const CART_KEY = 'avenova_cart_v1';
  const FAV_KEY = 'avenova_favs_v1';

  const products = window.AVENOVA_PRODUCTS || [];
  const productMap = new Map(products.map((p) => [p.id, p]));

  let cart = loadJSON(CART_KEY, []);
  let favs = new Set(loadJSON(FAV_KEY, []));
  let activeModalProductId = null;
  let toastTimer = null;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* ignore storage quota */
    }
  }

  function saveFavs() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(favs)));
    } catch {
      /* ignore storage quota */
    }
  }

  /* ========================================================================
     Cart State Operations
     ======================================================================== */
  function getCartCount() {
    return cart.reduce((sum, item) => sum + item.qty, 0);
  }

  function addToCart(productId, qty = 1, triggerBtn = null) {
    const product = productMap.get(productId);
    if (!product) return;

    const existing = cart.find((item) => item.id === productId);
    if (existing) {
      existing.qty += qty;
    } else {
      cart.push({ id: productId, qty });
    }

    saveCart();
    renderCart(true);

    if (triggerBtn) {
      const originalHTML = triggerBtn.dataset.originalHtml || triggerBtn.innerHTML;
      triggerBtn.dataset.originalHtml = originalHTML;
      triggerBtn.classList.add('is-added');
      triggerBtn.innerHTML = '<span>eklendi ✓</span>';
      clearTimeout(triggerBtn._addedTimer);
      triggerBtn._addedTimer = setTimeout(() => {
        triggerBtn.classList.remove('is-added');
        triggerBtn.innerHTML = originalHTML;
      }, 900);
    }

    showToast(`${product.name} sepete eklendi`, true);
  }

  function updateQty(productId, delta) {
    const idx = cart.findIndex((item) => item.id === productId);
    if (idx === -1) return;

    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) {
      cart.splice(idx, 1);
    }

    saveCart();
    renderCart(false);
  }

  function removeFromCart(productId) {
    cart = cart.filter((item) => item.id !== productId);
    saveCart();
    renderCart(false);
  }

  function clearCart() {
    cart = [];
    saveCart();
    renderCart(false);
    showToast('sepetin temizlendi', false);
  }

  /* ========================================================================
     Render Cart Badges & Drawer
     ======================================================================== */
  function renderCart(animateBadge) {
    const count = getCartCount();

    document.querySelectorAll('[data-cart-badge]').forEach((badge) => {
      badge.textContent = String(count);
      badge.classList.toggle('is-empty', count === 0);
      if (animateBadge) {
        badge.classList.remove('bump');
        void badge.offsetWidth;
        badge.classList.add('bump');
        setTimeout(() => badge.classList.remove('bump'), 220);
      }
    });

    const drawerCount = document.getElementById('cart-drawer-count');
    if (drawerCount) {
      drawerCount.textContent = `sepetim (${count})`;
    }

    const itemsContainer = document.getElementById('cart-items-container');
    const cartFooter = document.getElementById('cart-footer');
    if (!itemsContainer || !cartFooter) return;

    if (cart.length === 0) {
      itemsContainer.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon">
            <span class="material-symbols-outlined" aria-hidden="true">shopping_bag</span>
          </div>
          <h3 class="t-headline-md lowercase">sepetin şimdilik boş :)</h3>
          <p class="t-body-md text-muted">
            yulaf, centella ve yeşil çay özlü avenova ürünlerini keşfet, hemen sepete ekle.
          </p>
          <button type="button" class="btn-primary" id="cart-browse-btn">
            <span>ürünlere göz at</span>
          </button>
        </div>
      `;
      cartFooter.style.display = 'none';

      const browseBtn = document.getElementById('cart-browse-btn');
      if (browseBtn) {
        browseBtn.addEventListener('click', () => {
          closeAllOverlays();
          const target = document.getElementById('temizleyici');
          if (target) target.scrollIntoView({ behavior: 'smooth' });
        });
      }
      return;
    }

    cartFooter.style.display = 'flex';
    itemsContainer.innerHTML = cart
      .map((item) => {
        const p = productMap.get(item.id);
        if (!p) return '';
        return `
          <div class="cart-item-card" data-cart-row="${p.id}">
            <img src="${p.image}" alt="${p.name}" class="cart-item-thumb" />
            <div class="cart-item-info">
              <div class="cart-item-top">
                <div>
                  <div class="t-headline-sm lowercase">${p.name}</div>
                  <div class="t-body-sm" style="opacity:0.7;">${p.size}</div>
                </div>
                <button
                  type="button"
                  class="cart-item-remove"
                  aria-label="Ürünü sepetten çıkar"
                  data-remove-id="${p.id}"
                >
                  <span class="material-symbols-outlined" style="font-size:18px;">delete</span>
                </button>
              </div>
              <div class="cart-item-bottom">
                <div class="qty-stepper" role="group" aria-label="Adet seçimi">
                  <button type="button" class="qty-btn" data-qty-dec="${p.id}" aria-label="Azalt">−</button>
                  <span class="qty-val">${item.qty}</span>
                  <button type="button" class="qty-btn" data-qty-inc="${p.id}" aria-label="Artır">+</button>
                </div>
                <span class="t-body-sm" style="opacity:0.75;">${item.qty} adet</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const totalQtyEl = document.getElementById('cart-total-qty');
    if (totalQtyEl) totalQtyEl.textContent = `${count} adet`;
  }

  /* ========================================================================
     Favorites
     ======================================================================== */
  function syncFavButtons() {
    document.querySelectorAll('[data-fav-id]').forEach((btn) => {
      const id = btn.dataset.favId;
      const icon = btn.querySelector('.material-symbols-outlined');
      if (!icon) return;
      const isFav = favs.has(id);
      icon.classList.toggle('is-filled', isFav);
      btn.setAttribute('aria-pressed', String(isFav));
    });
  }

  function toggleFav(productId) {
    const product = productMap.get(productId);
    if (favs.has(productId)) {
      favs.delete(productId);
      if (product) showToast(`${product.name} favorilerden çıkarıldı`, false);
    } else {
      favs.add(productId);
      if (product) showToast(`${product.name} favorilere eklendi`, false);
    }
    saveFavs();
    syncFavButtons();
  }

  /* ========================================================================
     Drawers & Product Modal
     ======================================================================== */
  const backdrop = document.getElementById('overlay-backdrop');
  const cartDrawer = document.getElementById('cart-drawer');
  const menuDrawer = document.getElementById('menu-drawer');
  const productModal = document.getElementById('product-modal');

  function closeAllOverlays() {
    backdrop?.classList.remove('is-open');
    cartDrawer?.classList.remove('is-open');
    menuDrawer?.classList.remove('is-open');
    productModal?.classList.remove('is-open');
    document.body.classList.remove('drawer-open');
    activeModalProductId = null;
  }

  function openCartDrawer() {
    closeAllOverlays();
    backdrop?.classList.add('is-open');
    cartDrawer?.classList.add('is-open');
    document.body.classList.add('drawer-open');
  }

  function openMenuDrawer() {
    closeAllOverlays();
    backdrop?.classList.add('is-open');
    menuDrawer?.classList.add('is-open');
    document.body.classList.add('drawer-open');
  }

  function openProductModal(productId) {
    const p = productMap.get(productId);
    if (!p || !productModal) return;

    closeAllOverlays();
    activeModalProductId = productId;

    const modalCard = document.getElementById('modal-card');
    if (modalCard) {
      modalCard.className = `modal-card ${p.theme}`;
    }
    const img = document.getElementById('modal-img');
    if (img) {
      img.src = p.image;
      img.alt = p.name;
    }
    setText('modal-badge', p.badge);
    setText('modal-subtitle', `${p.subtitle} • ${p.size}`);
    setText('modal-title', p.name);
    setText('modal-desc', p.description);
    setText('modal-usage', p.howToUse);

    const chipsEl = document.getElementById('modal-ingredients');
    if (chipsEl) {
      chipsEl.innerHTML = p.ingredients
        .map((ing) => `<span class="ingredient-chip">${ing}</span>`)
        .join('');
    }

    backdrop?.classList.add('is-open');
    productModal.classList.add('is-open');
    document.body.classList.add('drawer-open');
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ========================================================================
     Toast Feedback
     ======================================================================== */
  function showToast(message, showCartLink) {
    const toast = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    const actionBtn = document.getElementById('toast-action-btn');
    if (!toast || !msgEl) return;

    msgEl.textContent = message;
    if (actionBtn) {
      actionBtn.style.display = showCartLink ? 'inline-flex' : 'none';
    }

    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  /* ========================================================================
     Hero Silent Video Showcase Controller
     Video stays permanently muted so only Morning Dew plays across the site.
     ======================================================================== */
  function initVideoShowcase() {
    const video = document.getElementById('avenova-hero-video');
    const playBtn = document.getElementById('video-play-btn');

    if (!video) return;

    const enforceSilence = () => {
      if (!video.muted) video.muted = true;
      if (video.volume !== 0) video.volume = 0;
    };

    enforceSilence();
    video.addEventListener('volumechange', enforceSilence);

    const tryPlay = () => {
      enforceSilence();
      video.play().catch(() => {
        /* autoplay policy fallback */
      });
    };

    if (video.readyState >= 2) {
      tryPlay();
    } else {
      video.addEventListener('loadeddata', tryPlay, { once: true });
    }

    playBtn?.addEventListener('click', () => {
      const icon = playBtn.querySelector('.material-symbols-outlined');
      if (video.paused) {
        enforceSilence();
        video.play().catch(() => {});
        if (icon) icon.textContent = 'pause';
        playBtn.setAttribute('aria-label', 'Videoyu duraklat');
      } else {
        video.pause();
        if (icon) icon.textContent = 'play_arrow';
        playBtn.setAttribute('aria-label', 'Videoyu oynat');
      }
    });
  }

  /* ========================================================================
     Background Music Controller (assets/morning-dew.mp3)
     Attempts immediate autoplay on entry; if browser policy blocks sound
     before first gesture, starts automatically on the very first tap/click.
     ======================================================================== */
  function initBackgroundMusic() {
    const audio = document.getElementById('avenova-bg-music');
    const promptPill = document.getElementById('music-prompt-pill');
    const toggleBtns = document.querySelectorAll('[data-music-toggle]');
    if (!audio) return;

    audio.volume = 0.55;
    let userPaused = false;
    let gestureBound = false;

    function syncMusicUI(isPlaying) {
      toggleBtns.forEach((btn) => {
        btn.classList.toggle('is-playing', isPlaying);
        const icon = btn.querySelector('.material-symbols-outlined');
        if (icon) icon.textContent = isPlaying ? 'music_note' : 'music_off';
        btn.setAttribute('aria-label', isPlaying ? 'Müziği durdur' : 'Müziği başlat');
      });
      if (isPlaying) {
        promptPill?.classList.add('is-hidden');
      }
    }

    function unbindGestureUnlock() {
      if (!gestureBound) return;
      gestureBound = false;
      ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
        window.removeEventListener(evt, unlockOnFirstGesture, true);
      });
    }

    function unlockOnFirstGesture(e) {
      if (userPaused) {
        unbindGestureUnlock();
        return;
      }
      // If user clicked the music toggle button itself, let its handler decide
      if (e.target && e.target.closest && e.target.closest('[data-music-toggle]')) {
        unbindGestureUnlock();
        return;
      }
      audio
        .play()
        .then(() => {
          syncMusicUI(true);
          unbindGestureUnlock();
        })
        .catch(() => {
          /* wait for next tap */
        });
    }

    function bindGestureUnlock() {
      if (gestureBound) return;
      gestureBound = true;
      ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
        window.addEventListener(evt, unlockOnFirstGesture, { capture: true, passive: true });
      });
    }

    // Attempt immediate autoplay on page entry
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          syncMusicUI(true);
        })
        .catch(() => {
          syncMusicUI(false);
          promptPill?.classList.remove('is-hidden');
          bindGestureUnlock();
        });
    }

    audio.addEventListener('play', () => syncMusicUI(true));
    audio.addEventListener('pause', () => syncMusicUI(false));

    promptPill?.addEventListener('click', () => {
      userPaused = false;
      audio
        .play()
        .then(() => {
          syncMusicUI(true);
          unbindGestureUnlock();
        })
        .catch(() => {});
    });

    toggleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        if (audio.paused) {
          userPaused = false;
          audio
            .play()
            .then(() => {
              syncMusicUI(true);
              unbindGestureUnlock();
            })
            .catch(() => {});
        } else {
          userPaused = true;
          unbindGestureUnlock();
          audio.pause();
          promptPill?.classList.add('is-hidden');
          syncMusicUI(false);
        }
      });
    });
  }

  /* ========================================================================
     Event Delegation & Wiring
     ======================================================================== */
  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-add-cart]');
    if (addBtn) {
      e.preventDefault();
      addToCart(addBtn.dataset.addCart, 1, addBtn);
      return;
    }

    const favBtn = e.target.closest('[data-fav-id]');
    if (favBtn) {
      e.preventDefault();
      toggleFav(favBtn.dataset.favId);
      return;
    }

    const quickView = e.target.closest('[data-quick-view]');
    if (quickView) {
      e.preventDefault();
      openProductModal(quickView.dataset.quickView);
      return;
    }

    const openCartBtn = e.target.closest('[data-open-cart]');
    if (openCartBtn) {
      e.preventDefault();
      openCartDrawer();
      return;
    }

    const openMenuBtn = e.target.closest('[data-open-menu]');
    if (openMenuBtn) {
      e.preventDefault();
      openMenuDrawer();
      return;
    }

    const closeBtn = e.target.closest('[data-close-overlay]');
    if (closeBtn) {
      e.preventDefault();
      closeAllOverlays();
      return;
    }

    const decBtn = e.target.closest('[data-qty-dec]');
    if (decBtn) {
      updateQty(decBtn.dataset.qtyDec, -1);
      return;
    }

    const incBtn = e.target.closest('[data-qty-inc]');
    if (incBtn) {
      updateQty(incBtn.dataset.qtyInc, 1);
      return;
    }

    const removeBtn = e.target.closest('[data-remove-id]');
    if (removeBtn) {
      removeFromCart(removeBtn.dataset.removeId);
      return;
    }

    const menuLink = e.target.closest('.menu-link');
    if (menuLink) {
      closeAllOverlays();
    }
  });

  backdrop?.addEventListener('click', closeAllOverlays);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAllOverlays();
  });

  document.getElementById('modal-add-btn')?.addEventListener('click', (e) => {
    if (activeModalProductId) {
      addToCart(activeModalProductId, 1, e.currentTarget);
      setTimeout(closeAllOverlays, 320);
    }
  });

  document.getElementById('cart-clear-btn')?.addEventListener('click', clearCart);

  document.getElementById('cart-checkout-btn')?.addEventListener('click', () => {
    showToast('sepetin onaylandı! teşekkürler :)', false);
  });

  document.getElementById('toast-action-btn')?.addEventListener('click', () => {
    openCartDrawer();
  });

  document.getElementById('newsletter-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    e.target.reset();
    showToast('bültenimize kaydın alındı!', false);
  });

  // Initial render
  renderCart(false);
  syncFavButtons();
  initVideoShowcase();
  initBackgroundMusic();
})();
