// ============================================================================
// MESÓN DE LA NABARRERÍA — LÓGICA PRINCIPAL EN JAVASCRIPT VANILLA (SIN FRAMEWORKS)
// Firebase Modular SDK v10 por CDN + Tiempo Real Firestore + Carta Bilingüe
// ============================================================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  query,
  orderBy,
  limit,
  getDocs,
  getDoc,
  getDocFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

import { getActiveFirebaseConfig, ADMIN_ALLOWED_EMAILS, GOOGLE_REVIEW_URL } from './firebase-config.js';
import { CATEGORY_DEFINITIONS, INITIAL_PRODUCTS, ENGLISH_PRODUCT_TRANSLATIONS } from './seed-data.js';

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  const isDevHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.startsWith('ais-dev-') ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  navigator.serviceWorker.getRegistrations().then((registrations) => {
    let unregisteredDevSw = false;
    registrations.forEach((reg) => {
      const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
      if (isDevHost || scriptUrl.includes('dev-sw.js')) {
        reg.unregister();
        unregisteredDevSw = true;
      }
    });
    if (unregisteredDevSw && !sessionStorage.getItem('meson_dev_sw_cleaned')) {
      sessionStorage.setItem('meson_dev_sw_cleaned', '1');
      if ('caches' in window) {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => {
          window.location.reload();
        });
      } else {
        window.location.reload();
      }
    }
  }).catch(() => {});

  if (!isDevHost) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshingFromSw = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshingFromSw) return;
      refreshingFromSw = true;
      window.location.reload();
    });
  }
}

// ----------------------------------------------------------------------------
// Error Handling (Canonical FirestoreErrorInfo)
// ----------------------------------------------------------------------------
const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

function handleFirestoreError(error, operationType, path) {
  const user = auth ? auth.currentUser : null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user ? user.uid : null,
      email: user ? user.email : null,
      emailVerified: user ? user.emailVerified : null,
      isAnonymous: user ? user.isAnonymous : null,
      tenantId: user ? user.tenantId : null,
      providerInfo: user && Array.isArray(user.providerData)
        ? user.providerData.map((p) => ({ providerId: p.providerId, email: p.email }))
        : [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return new Error(JSON.stringify(errInfo));
}

// ----------------------------------------------------------------------------
// UI Translations (ES / EU / EN)
// ----------------------------------------------------------------------------
const I18N = {
  es: {
    kicker: 'CASCO ANTIGUO · PAMPLONA',
    heading: 'Nuestra Carta',
    subtitle: 'Selección directa de barra y cocina. Pide desde tu mesa o en la barra.',
    hoursTitle: 'HORARIO DE COCINA',
    medioLabelHours: 'Mediodía',
    medioTime: 'Hasta 15:30h',
    tardeLabelHours: 'Tarde',
    tardeTime: 'Dom-Mié 22:00h · Jue-Sáb 23:00h',
    addBtn: '+ Añadir',
    medioLabel: 'Medio (1/2)',
    enteroLabel: 'Entero',
    medioTag: 'Medio',
    enteroTag: 'Entero',
    chooseSizeHint: 'Selecciona Medio o Entero primero',
    addedToast: (name) => `Añadido: ${name}`,
    orderBar: (count, total) => `Ver mi pedido (${count} ${count === 1 ? 'producto' : 'productos'}) · Total: ${total}`,
    orderPageTitle: 'Tu Pedido',
    orderKicker: 'RESUMEN DE MESA / BARRA',
    orderHeading: 'Tu Pedido',
    orderSubtitle: 'Revisa los productos seleccionados antes de pedir en barra o al camarero.',
    orderEmptyTitle: 'Tu pedido está vacío',
    orderEmptyDesc: 'Añade productos desde la carta para ver aquí el resumen y el importe total.',
    orderEmptyCta: 'Volver a la carta',
    orderItemsCount: 'Productos totales',
    orderTotal: 'Total',
    orderClear: 'Vaciar pedido',
    orderContinue: 'Seguir pidiendo',
    orderClearedToast: 'Pedido vaciado',
    orderRemovedToast: 'Línea eliminada del pedido',
    langSwitchLabel: 'EU',
    productsCount: (n) => `${n} ${n === 1 ? 'producto' : 'productos'}`,
    pwaInstallBtn: 'Acceso directo móvil',
    pwaInstalledToast: 'Acceso directo añadido a tu pantalla de inicio',
    pwaModalTitle: 'Añadir al móvil',
    pwaModalDesc: 'Guarda la carta del Mesón de la Nabarrería en la pantalla de inicio de tu móvil para abrirla en un toque.',
    pwaAndroidSteps: '1. Pulsa el menú <strong>(⋮)</strong> arriba a la derecha.<br />2. Toca <strong>«Añadir a pantalla de inicio»</strong> o <strong>«Instalar aplicación»</strong>.',
    pwaIosSteps: '1. Pulsa el botón <strong>Compartir</strong> abajo en Safari.<br />2. Baja y toca <strong>«Añadir a pantalla de inicio»</strong>.',
    pwaCloseBtn: 'Entendido',
    offlineText: 'Sin conexión · Mostrando carta guardada',
    scrollTopLabel: 'Subir arriba',
    reducedEmptyText: 'La carta reducida no tiene productos seleccionados todavía.',
  },
  eu: {
    heading: 'Eskaria mahaitik',
    subtitle: 'Aukeratu zure fritoak, entsaladak, bokatak, postreak eta ardoak.',
    hoursTitle: 'SUKALDEKO ORDUTEGIA',
    medioLabelHours: 'Eguerdia',
    medioTime: '15:30ak arte',
    tardeLabelHours: 'Arratsaldea',
    tardeTime: 'Ig-As 22:00ak arte · Os-La 23:00ak arte',
    addBtn: '+ Gehitu',
    medioLabel: 'Erdia (1/2)',
    enteroLabel: 'Osoa',
    medioTag: 'Erdia',
    enteroTag: 'Osoa',
    chooseSizeHint: 'Aukeratu Erdia edo Osoa lehenik',
    addedToast: (name) => `Gehituta: ${name}`,
    orderBar: (count, total) => `Ikusi nire eskaria (${count} produktu) · Guztira: ${total}`,
    orderPageTitle: 'Zure Eskaria',
    orderKicker: 'MAHAIA / BARRA LABURPENA',
    orderHeading: 'Zure Eskaria',
    orderSubtitle: 'Berrikusi aukeratutako produktuak barran edo zerbitzariari eskatu aurretik.',
    orderEmptyTitle: 'Zure eskaria hutsik dago',
    orderEmptyDesc: 'Gehitu produktuak kartatik hemen laburpena eta guztirakoa ikusteko.',
    orderEmptyCta: 'Itzuli kartara',
    orderItemsCount: 'Produktu guztiak',
    orderTotal: 'Guztira',
    orderClear: 'Hustu eskaria',
    orderContinue: 'Jarraitu eskatzen',
    orderClearedToast: 'Eskaria hustuta',
    orderRemovedToast: 'Produktua eskaritik kenduta',
    langSwitchLabel: 'ES',
    productsCount: (n) => `${n} produktu`,
    pwaInstallBtn: 'Acceso directo móvil',
    pwaInstalledToast: 'Acceso directo añadido a tu pantalla de inicio',
    pwaModalTitle: 'Añadir al móvil',
    pwaModalDesc: 'Guarda la carta del Mesón de la Nabarrería en la pantalla de inicio de tu móvil para abrirla en un toque.',
    pwaAndroidSteps: '1. Pulsa el menú <strong>(⋮)</strong> arriba a la derecha.<br />2. Toca <strong>«Añadir a pantalla de inicio»</strong> o <strong>«Instalar aplicación»</strong>.',
    pwaIosSteps: '1. Pulsa el botón <strong>Compartir</strong> abajo en Safari.<br />2. Baja y toca <strong>«Añadir a pantalla de inicio»</strong>.',
    pwaCloseBtn: 'Entendido',
    offlineText: 'Sin conexión · Mostrando carta guardada',
    scrollTopLabel: 'Subir arriba',
    reducedEmptyText: 'La carta reducida no tiene productos seleccionados todavía.',
  },
  en: {
    kicker: 'OLD TOWN · PAMPLONA',
    heading: 'Our Menu',
    subtitle: 'Selection straight from our bar & kitchen. Order from your table or at the bar.',
    hoursTitle: 'KITCHEN HOURS',
    medioLabelHours: 'Midday',
    medioTime: 'Until 3:30 PM',
    tardeLabelHours: 'Evening',
    tardeTime: 'Sun-Wed until 10:00 PM · Thu-Sat until 11:00 PM',
    addBtn: '+ Add',
    medioLabel: 'Half (1/2)',
    enteroLabel: 'Whole',
    medioTag: 'Half',
    enteroTag: 'Whole',
    chooseSizeHint: 'Select Half or Whole first',
    addedToast: (name) => `Added: ${name}`,
    orderBar: (count, total) => `View my order (${count} ${count === 1 ? 'item' : 'items'}) · Total: ${total}`,
    orderPageTitle: 'Your Order',
    orderKicker: 'TABLE / BAR SUMMARY',
    orderHeading: 'Your Order',
    orderSubtitle: 'Review your selected items before ordering at the bar or with the waiter.',
    orderEmptyTitle: 'Your order is empty',
    orderEmptyDesc: 'Add items from the menu to see your summary and total amount here.',
    orderEmptyCta: 'Back to menu',
    orderItemsCount: 'Total items',
    orderTotal: 'Total',
    orderClear: 'Clear order',
    orderContinue: 'Continue ordering',
    orderClearedToast: 'Order cleared',
    orderRemovedToast: 'Item removed from order',
    langSwitchLabel: 'EN',
    productsCount: (n) => `${n} ${n === 1 ? 'item' : 'items'}`,
    pwaInstallBtn: 'Mobile shortcut',
    pwaInstalledToast: 'Shortcut added to your home screen',
    pwaModalTitle: 'Add to mobile',
    pwaModalDesc: 'Save Mesón de la Nabarrería menu to your mobile home screen for 1-tap access.',
    pwaAndroidSteps: '1. Tap the menu <strong>(⋮)</strong> top-right.<br />2. Tap <strong>«Add to Home screen»</strong> or <strong>«Install app»</strong>.',
    pwaIosSteps: '1. Tap the <strong>Share</strong> button at bottom in Safari.<br />2. Scroll down and tap <strong>«Add to Home Screen»</strong>.',
    pwaCloseBtn: 'Got it',
    offlineText: 'Offline · Showing cached menu',
    scrollTopLabel: 'Back to top',
    reducedEmptyText: 'The reduced menu has no selected items yet.',
  },
};

function getProductTitle(item, lang) {
  if (!item) return '';
  if (lang === 'en') {
    return (
      item.nombreEn ||
      ENGLISH_PRODUCT_TRANSLATIONS[item.id]?.name ||
      ENGLISH_PRODUCT_TRANSLATIONS[item.nombreEs]?.name ||
      item.nombreEs
    );
  }
  if (lang === 'eu') {
    return item.nombreEu || item.nombreEs;
  }
  return item.nombreEs;
}

function getProductDescription(item, lang) {
  if (!item) return '';
  if (lang === 'en') {
    return (
      item.descripcionEn ||
      ENGLISH_PRODUCT_TRANSLATIONS[item.id]?.desc ||
      ENGLISH_PRODUCT_TRANSLATIONS[item.nombreEs]?.desc ||
      item.descripcionEs ||
      ''
    );
  }
  if (lang === 'eu') {
    return item.descripcionEu || item.descripcionEs || '';
  }
  return item.descripcionEs || '';
}

// ----------------------------------------------------------------------------
// Application State
// ----------------------------------------------------------------------------
const ORDER_STORAGE_KEY = 'nabarreria_order_v2';
const ORDER_TTL_MS = 4 * 60 * 60 * 1000; // 4 horas
const LANG_STORAGE_KEY = 'nabarreria_lang';

function isAllowedAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return ADMIN_ALLOWED_EMAILS.some((allowed) => String(allowed).trim().toLowerCase() === normalized);
}

async function isAuthorizedAdminUser(user) {
  if (!user || !user.emailVerified) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (isAllowedAdminEmail(email)) return true;
  if (db && user.uid) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      return adminSnap.exists();
    } catch {
      return false;
    }
  }
  return false;
}

function showAdminAuthError(message) {
  const errEl = document.getElementById('admin-auth-error');
  if (!errEl) return;
  errEl.textContent = message;
  errEl.classList.remove('hidden');
}

function clearAdminAuthError() {
  const errEl = document.getElementById('admin-auth-error');
  if (!errEl) return;
  errEl.textContent = '';
  errEl.classList.add('hidden');
}

const initialOrderData = loadOrderFromStorage();

const state = {
  view: 'lang', // 'lang' | 'menu' | 'order' | 'admin'
  lang: ['eu', 'en'].includes(localStorage.getItem(LANG_STORAGE_KEY))
    ? localStorage.getItem(LANG_STORAGE_KEY)
    : 'es',
  products: [],
  firestoreEmpty: false,
  firestoreLoaded: false,
  selectedSizes: new Map(), // productId -> 'medio' | 'entero'
  order: initialOrderData.items,
  orderExpiresAt: initialOrderData.expiresAt,
  adminUnlocked: false,
  adminEmail: '',
  adminFilter: 'ALL',
  adminReducedFilter: 'ALL',
  adminTab: 'products', // 'products' | 'reduced'
  menuMode: 'full', // 'full' | 'reduced'
  authReady: false,
  authUser: null,
  isManualConfig: false,
  seedAttempted: false,
  activeMenuNavId: 'fritos',
  syncStatus: 'syncing', // 'syncing' | 'synced' | 'error'
  syncError: '',
};

let db = null;
let auth = null;
let googleProvider = null;
let unsubscribeProducts = null;
let unsubscribeMenuConfig = null;
let toastTimer = null;

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
function formatEuro(num) {
  const val = Number(num || 0);
  return `${val.toFixed(2).replace('.', ',')} €`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');
  if (!toast || !toastMsg) return;

  toastMsg.textContent = message;
  toastIcon.textContent = isError ? 'error' : 'check_circle';
  toast.classList.remove('hidden');
  toast.classList.add('flex');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
    toast.classList.remove('flex');
  }, 2600);
}

function loadOrderFromStorage() {
  try {
    const raw = localStorage.getItem(ORDER_STORAGE_KEY);
    if (!raw) return { items: [], expiresAt: 0 };
    const parsed = JSON.parse(raw);

    // Formato antiguo sin caducidad: limpiarlo para evitar pedidos antiguos atascados
    if (Array.isArray(parsed)) {
      localStorage.removeItem(ORDER_STORAGE_KEY);
      return { items: [], expiresAt: 0 };
    }

    if (
      parsed &&
      Array.isArray(parsed.items) &&
      typeof parsed.expiresAt === 'number' &&
      Date.now() <= parsed.expiresAt
    ) {
      return { items: parsed.items, expiresAt: parsed.expiresAt };
    }

    localStorage.removeItem(ORDER_STORAGE_KEY);
    return { items: [], expiresAt: 0 };
  } catch {
    return { items: [], expiresAt: 0 };
  }
}

function saveOrderToStorage() {
  try {
    if (!state.order || state.order.length === 0) {
      state.orderExpiresAt = 0;
      localStorage.removeItem(ORDER_STORAGE_KEY);
      return;
    }
    const expiresAt = Date.now() + ORDER_TTL_MS;
    state.orderExpiresAt = expiresAt;
    localStorage.setItem(
      ORDER_STORAGE_KEY,
      JSON.stringify({
        items: state.order,
        expiresAt,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function expireOrderIfNeeded() {
  if (state.order.length > 0 && (!state.orderExpiresAt || Date.now() > state.orderExpiresAt)) {
    state.order = [];
    state.orderExpiresAt = 0;
    try {
      localStorage.removeItem(ORDER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    updateOrderBar();
    if (state.view === 'order') {
      renderOrderView();
    }
    return true;
  }
  return false;
}

function getActiveProducts() {
  return state.products.length > 0 ? state.products : INITIAL_PRODUCTS;
}

function generateSlugId(text) {
  const base = String(text || 'prod')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${base || 'prod'}-${rand}`;
}

// ----------------------------------------------------------------------------
// View Routing
// ----------------------------------------------------------------------------
function closeAllLangDropdowns() {
  document.querySelectorAll('[data-lang-dropdown]').forEach((wrap) => {
    const btn = wrap.querySelector('button[aria-haspopup="listbox"]');
    const menu = wrap.querySelector('[role="listbox"]');
    const chevron = wrap.querySelector('[data-lang-chevron]');
    if (menu) menu.classList.add('hidden');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      btn.classList.remove('border-[#DC2626]');
    }
    if (chevron) chevron.classList.remove('rotate-180');
  });
}

function setView(viewName) {
  closeAllLangDropdowns();
  expireOrderIfNeeded();
  state.view = viewName;
  const views = ['lang', 'menu', 'order', 'admin'];
  for (const v of views) {
    const el = document.getElementById(`view-${v}`);
    if (el) el.classList.toggle('hidden', v !== viewName);
  }
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (viewName === 'menu') {
    renderMenu();
  } else if (viewName === 'order') {
    renderOrderView();
  } else if (viewName === 'admin') {
    renderAdminGateOrPanel();
  }
}

function syncLanguageDropdowns() {
  const menuLabel = document.getElementById('menu-lang-toggle-label');
  if (menuLabel) menuLabel.textContent = state.lang.toUpperCase();
  const orderLabel = document.getElementById('order-lang-toggle-label');
  if (orderLabel) orderLabel.textContent = state.lang.toUpperCase();

  document.querySelectorAll('[data-lang-option]').forEach((optionBtn) => {
    const isSelected = optionBtn.dataset.langOption === state.lang;
    optionBtn.setAttribute('aria-selected', String(isSelected));
    optionBtn.classList.toggle('bg-[#DC2626]', isSelected);
    optionBtn.classList.toggle('text-white', isSelected);
    optionBtn.classList.toggle('text-[#EAEAE6]', !isSelected);
    optionBtn.classList.toggle('hover:bg-[#DC2626]/75', !isSelected);
    optionBtn.classList.toggle('hover:text-white', !isSelected);
    const check = optionBtn.querySelector('[data-lang-check]');
    if (check) check.classList.toggle('hidden', !isSelected);
  });
}

function setLanguage(lang) {
  state.lang = (lang === 'eu' || lang === 'en') ? lang : 'es';
  localStorage.setItem(LANG_STORAGE_KEY, state.lang);
  document.documentElement.lang = state.lang;
  syncLanguageDropdowns();
  if (state.view === 'menu') {
    renderMenu();
  } else if (state.view === 'order') {
    renderOrderView();
  }
  updateOrderBar();
  syncPwaInstallUI();
  syncOfflineIndicator();
}

// ----------------------------------------------------------------------------
// Firebase Initialization & Real-time Sync
// ----------------------------------------------------------------------------
async function initFirebase() {
  const cfg = await getActiveFirebaseConfig();
  if (!cfg || !cfg.apiKey || !cfg.projectId) {
    console.warn('Firebase no configurado; usando catálogo local.');
    state.products = [...INITIAL_PRODUCTS];
    setAdminSyncState('error', 'No se pudo conectar con la base de datos (revisa la configuración).');
    renderActiveView();
    return;
  }

  try {
    state.isManualConfig = Boolean(cfg.isManual);
    const app = initializeApp(cfg);
    db = cfg.firestoreDatabaseId
      ? getFirestore(app, cfg.firestoreDatabaseId)
      : getFirestore(app);
    auth = getAuth(app);
    googleProvider = new GoogleAuthProvider();

    await testConnection();

    onAuthStateChanged(auth, async (user) => {
      state.authReady = true;
      if (user) {
        const authorized = await isAuthorizedAdminUser(user);
        if (authorized) {
          state.authUser = user;
          state.adminUnlocked = true;
          state.adminEmail = String(user.email || '').trim().toLowerCase();
          clearAdminAuthError();
        } else {
          const rejectedEmail = user.email || 'seleccionada';
          state.authUser = null;
          state.adminUnlocked = false;
          state.adminEmail = '';
          try {
            await signOut(auth);
          } catch (err) {
            console.error('Error cerrando cuenta no autorizada:', err);
          }
          showAdminAuthError(
            `La cuenta ${rejectedEmail} no tiene permisos de administrador.`
          );
          if (state.view === 'admin') {
            showToast(`Cuenta no autorizada: ${rejectedEmail}`, true);
          }
        }
      } else {
        state.authUser = null;
        state.adminUnlocked = false;
        state.adminEmail = '';
      }

      if (state.view === 'admin') {
        renderAdminGateOrPanel();
      }

      // If admin signed in and Firestore was empty, automatically run initial seed once
      if (state.authUser && state.adminUnlocked && state.firestoreLoaded && state.firestoreEmpty && !state.seedAttempted) {
        await seedInitialProductsIfEmpty(true);
      } else if (state.authUser && state.adminUnlocked && state.firestoreLoaded && !state.firestoreEmpty) {
        await syncPostresSeedIfNeeded();
        await syncVinosSeedIfNeeded();
        await syncRacionesRabasBravasIfNeeded();
      }
    });

    subscribeToProductos();
    subscribeToMenuConfig();
  } catch (err) {
    console.error('Error inicializando Firebase:', err);
    state.products = [...INITIAL_PRODUCTS];
    setAdminSyncState('error', getFriendlySyncErrorMessage(err, 'No se pudo inicializar la conexión con la base de datos.'));
    renderActiveView();
  }
}

function subscribeToMenuConfig() {
  if (!db) return;
  if (unsubscribeMenuConfig) {
    unsubscribeMenuConfig();
    unsubscribeMenuConfig = null;
  }

  unsubscribeMenuConfig = onSnapshot(
    doc(db, 'config', 'menu'),
    (snap) => {
      const data = snap.exists() ? snap.data() : null;
      const mode = data && data.menuMode === 'reduced' ? 'reduced' : 'full';
      state.menuMode = mode;
      state.adminTab = mode === 'reduced' ? 'reduced' : 'products';
      syncAdminTabUI();
      renderActiveView();
    },
    (error) => {
      console.warn('No se pudo leer config/menu:', error && error.message ? error.message : error);
      setAdminSyncState('error', getFriendlySyncErrorMessage(error, 'Error sincronizando la configuración de la carta.'));
    }
  );
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      if (state.firestoreLoaded && state.syncStatus === 'error') {
        setAdminSyncState('synced', '');
      }
    }
  } catch (error) {
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error de conexión con la base de datos.')
    );
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Por favor revisa la configuración de Firebase (the client is offline).');
      showToast('Error de conexión con Firebase. Revisa firebase-config.js', true);
    }
  }
}

function subscribeToProductos() {
  if (!db) return;
  if (unsubscribeProducts) {
    unsubscribeProducts();
    unsubscribeProducts = null;
  }

  const q = query(collection(db, 'productos'), orderBy('orden', 'asc'), limit(250));
  unsubscribeProducts = onSnapshot(
    q,
    (snapshot) => {
      state.firestoreLoaded = true;
      if (snapshot.empty) {
        state.firestoreEmpty = true;
        state.products = [];
        // Try auto-seed if authenticated or using custom manual Firebase config
        if (!state.seedAttempted && (state.authUser || state.isManualConfig)) {
          seedInitialProductsIfEmpty(true);
        }
      } else {
        state.firestoreEmpty = false;
        state.products = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));
        if (!postresSyncChecked && (state.authUser || state.isManualConfig)) {
          syncPostresSeedIfNeeded();
          syncVinosSeedIfNeeded();
          syncRacionesRabasBravasIfNeeded();
        }
      }
      syncOrderPricesWithCatalog();
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setAdminSyncState('error', 'Sin conexión a internet. Mostrando los últimos datos guardados.');
      } else {
        setAdminSyncState('synced', '');
      }
      renderActiveView();
    },
    (error) => {
      const wrapped = handleFirestoreError(error, OperationType.LIST, 'productos');
      setAdminSyncState(
        'error',
        getFriendlySyncErrorMessage(error, 'No se pudo sincronizar la carta con la base de datos.')
      );
      showToast('Error leyendo productos de Firestore', true);
      console.error(wrapped.message);
    }
  );
}

async function seedInitialProductsIfEmpty(silent = false) {
  if (!db || state.seedAttempted) return;
  state.seedAttempted = true;

  try {
    const existingSnap = await getDocs(query(collection(db, 'productos'), limit(1)));
    if (!existingSnap.empty) {
      state.firestoreEmpty = false;
      return;
    }

    const batch = writeBatch(db);
    for (const item of INITIAL_PRODUCTS) {
      const ref = doc(db, 'productos', item.id);
      batch.set(ref, {
        nombreEs: item.nombreEs.slice(0, 160),
        nombreEu: item.nombreEu.slice(0, 160),
        descripcionEs: (item.descripcionEs || '').slice(0, 400),
        descripcionEu: (item.descripcionEu || '').slice(0, 400),
        categoria: item.categoria,
        tieneMedio: Boolean(item.tieneMedio),
        precioEntero: Number(item.precioEntero),
        precioMedio: Number(item.precioMedio || 0),
        unidadPrecio: (item.unidadPrecio || '').slice(0, 16),
        orden: Number(item.orden),
        visible: true,
        visibleReduced: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const metaRef = doc(db, 'meta', 'seed');
    batch.set(metaRef, {
      seeded: true,
      count: INITIAL_PRODUCTS.length,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    state.firestoreEmpty = false;
    if (!silent) {
      showToast(`Carta inicial cargada en Firestore (${INITIAL_PRODUCTS.length} productos)`);
    }
  } catch (error) {
    state.seedAttempted = false;
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
      if (!silent) {
        showToast('Conecta tu cuenta Google de administrador para escribir en Firestore', true);
      }
    } else {
      handleFirestoreError(error, OperationType.WRITE, 'productos');
      if (!silent) showToast('No se pudo cargar la carta inicial', true);
    }
  }
}

let postresSyncChecked = false;
async function syncPostresSeedIfNeeded() {
  if (!db || postresSyncChecked) return;
  postresSyncChecked = true;
  try {
    const metaRef = doc(db, 'meta', 'seed_postres_v2');
    const metaSnap = await getDocFromServer(metaRef).catch(() => null);
    if (metaSnap && metaSnap.exists()) return;

    const existingIds = new Set(state.products.map((p) => p.id));
    const maxOrden = state.products.length > 0
      ? Math.max(...state.products.map((p) => Number(p.orden || 0)))
      : 600;

    const dessertsToAdd = [
      { id: 'pos-queso', nombreEs: 'Tarta de queso', nombreEu: 'Gazta tarta', precioEntero: 5.00, orden: maxOrden + 10 },
      { id: 'pos-brownie', nombreEs: 'Brownie', nombreEu: 'Browniea', precioEntero: 6.00, orden: maxOrden + 20 },
    ].filter((d) => !existingIds.has(d.id));

    const batch = writeBatch(db);
    for (const d of dessertsToAdd) {
      batch.set(doc(db, 'productos', d.id), {
        nombreEs: d.nombreEs,
        nombreEu: d.nombreEu,
        descripcionEs: '',
        descripcionEu: '',
        categoria: 'Postres',
        tieneMedio: false,
        precioEntero: d.precioEntero,
        precioMedio: 0,
        unidadPrecio: '',
        orden: d.orden,
        visible: true,
        visibleReduced: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(metaRef, {
      seeded: true,
      count: 2,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    postresSyncChecked = false;
  }
}

let vinosSyncChecked = false;
async function syncVinosSeedIfNeeded() {
  if (!db || vinosSyncChecked) return;
  vinosSyncChecked = true;
  try {
    const metaRef = doc(db, 'meta', 'seed_vinos_v1');
    const metaSnap = await getDocFromServer(metaRef).catch(() => null);
    if (metaSnap && metaSnap.exists()) return;

    const existingIds = new Set(state.products.map((p) => p.id));
    const maxOrden = state.products.length > 0
      ? Math.max(...state.products.map((p) => Number(p.orden || 0)))
      : 700;

    const vinosToAdd = [
      { id: 'vin-tinto', nombreEs: 'Vino Tinto Crianza D.O. Navarra', nombreEu: 'Nafarroako J.D. Ardo Beltza Onbideratua', precioEntero: 3.50, orden: maxOrden + 10 },
      { id: 'vin-rosado', nombreEs: 'Vino Rosado D.O. Navarra', nombreEu: 'Nafarroako J.D. Ardo Gorria', precioEntero: 3.00, orden: maxOrden + 20 },
      { id: 'vin-blanco', nombreEs: 'Vino Blanco D.O. Navarra', nombreEu: 'Nafarroako J.D. Ardo Zuria', precioEntero: 3.00, orden: maxOrden + 30 },
      { id: 'vin-txakoli', nombreEs: 'Txakoli de Getaria', nombreEu: 'Getariako Txakolina', precioEntero: 3.50, orden: maxOrden + 40 },
    ].filter((d) => !existingIds.has(d.id));

    const batch = writeBatch(db);
    for (const d of vinosToAdd) {
      batch.set(doc(db, 'productos', d.id), {
        nombreEs: d.nombreEs,
        nombreEu: d.nombreEu,
        descripcionEs: '',
        descripcionEu: '',
        categoria: 'Vinos / Ardoak',
        tieneMedio: false,
        precioEntero: d.precioEntero,
        precioMedio: 0,
        unidadPrecio: '',
        orden: d.orden,
        visible: true,
        visibleReduced: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(metaRef, {
      seeded: true,
      count: vinosToAdd.length,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    vinosSyncChecked = false;
  }
}

let racionesRabasSyncChecked = false;
async function syncRacionesRabasBravasIfNeeded() {
  if (!db || racionesRabasSyncChecked) return;
  racionesRabasSyncChecked = true;
  try {
    const metaRef = doc(db, 'meta', 'seed_raciones_v2');
    const metaSnap = await getDocFromServer(metaRef).catch(() => null);
    if (metaSnap && metaSnap.exists()) return;

    const byId = new Map(state.products.map((p) => [p.id, p]));
    const racionesItems = state.products.filter((p) => p.categoria === 'Raciones');
    const existingBravas = byId.get('rac-bravas');
    const existingPollo = byId.get('rac-pollo');
    const baseOrden = existingBravas
      ? Number(existingBravas.orden || 70)
      : existingPollo
        ? Number(existingPollo.orden || 60) + 10
        : racionesItems.length > 0
          ? Math.max(...racionesItems.map((p) => Number(p.orden || 0))) + 10
          : 70;

    const batch = writeBatch(db);

    if (!byId.has('rac-rabas')) {
      batch.set(doc(db, 'productos', 'rac-rabas'), {
        nombreEs: 'Rabas',
        nombreEu: 'Rabak',
        descripcionEs: '',
        descripcionEu: '',
        categoria: 'Raciones',
        tieneMedio: true,
        precioEntero: 9.00,
        precioMedio: 7.50,
        unidadPrecio: '',
        orden: baseOrden - 5,
        visible: true,
        visibleReduced: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (existingBravas) {
      batch.update(doc(db, 'productos', 'rac-bravas'), {
        tieneMedio: true,
        precioEntero: 9.00,
        precioMedio: 7.50,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'productos', 'rac-bravas'), {
        nombreEs: 'Patatas bravas',
        nombreEu: 'Patata minak',
        descripcionEs: '',
        descripcionEu: '',
        categoria: 'Raciones',
        tieneMedio: true,
        precioEntero: 9.00,
        precioMedio: 7.50,
        unidadPrecio: '',
        orden: baseOrden,
        visible: true,
        visibleReduced: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (byId.has('rac-bravas-media')) {
      batch.delete(doc(db, 'productos', 'rac-bravas-media'));
    }

    // Eliminar referencias antiguas a rabas en Fritos si existen en Firestore
    for (const p of state.products) {
      if (
        p.id === 'frito-rabas' ||
        p.id === 'frito-rabas-media' ||
        (p.categoria === 'Fritos' && String(p.nombreEs || '').toLowerCase().includes('rabas'))
      ) {
        batch.delete(doc(db, 'productos', p.id));
      }
    }

    batch.set(metaRef, {
      seeded: true,
      count: 2,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    racionesRabasSyncChecked = false;
  }
}

function renderActiveView() {
  if (state.view === 'menu') renderMenu();
  else if (state.view === 'order') renderOrderView();
  else if (state.view === 'admin' && state.adminUnlocked) {
    renderAdminList();
    renderAdminReducedList();
  }
}

// ----------------------------------------------------------------------------
// Menu Rendering & Bilingual Logic
// ----------------------------------------------------------------------------
function renderMenu() {
  const t = I18N[state.lang];
  document.getElementById('menu-heading').textContent = t.heading;
  document.getElementById('menu-subtitle').textContent = t.subtitle;
  const homeHoursEl = document.getElementById('home-hours-text');
  if (homeHoursEl) {
    homeHoursEl.innerHTML = `
      <p class="text-[#DC2626] font-bold uppercase tracking-wider">HORARIO DE COCINA:</p>
      <p><strong class="text-white">Mediodía:</strong> Hasta 15:30h</p>
      <p><strong class="text-white">Tarde:</strong> Dom-Mié hasta 22:00h · Jue-Sáb hasta 23:00h</p>
    `;
  }
  syncLanguageDropdowns();

  const allProducts = getActiveProducts();
  const products =
    state.menuMode === 'reduced'
      ? allProducts.filter((p) => p.visibleReduced === true)
      : allProducts.filter((p) => p.visible !== false);

  // Build visible category list (hide categories with 0 visible products)
  const visibleCategories = CATEGORY_DEFINITIONS.filter((cat) => {
    if (cat.key === 'Bocatas') {
      return products.some((p) => p.categoria === 'Bocatas Tortillas' || p.categoria === 'Bocatas Otros');
    }
    return products.some((p) => p.categoria === cat.key);
  });

  // Render quick-jump category nav pills (6 buttons in 2x3 grid on mobile)
  const navCategories = visibleCategories.filter((cat) => cat.nav !== false);
  const navEl = document.getElementById('menu-category-nav');
  if (!navCategories.some((c) => c.id === state.activeMenuNavId) && navCategories[0]) {
    state.activeMenuNavId = navCategories[0].id;
  }

  const navActiveCls =
    'block w-full text-center px-1.5 py-1 rounded-full bg-[#DC2626] text-white font-label-md text-[11px] sm:text-xs font-bold leading-tight transition-all duration-150 whitespace-nowrap truncate';
  const navInactiveCls =
    'block w-full text-center px-1.5 py-1 rounded-full bg-[#0B0B0B] border border-[#2e2e2e] text-[#EAEAE6] hover:border-[#DC2626] hover:text-white font-label-md text-[11px] sm:text-xs font-semibold leading-tight transition-all duration-150 whitespace-nowrap truncate';

  navEl.innerHTML = navCategories
    .map((cat) => {
      const label = state.lang === 'eu' ? cat.eu : (state.lang === 'en' ? (cat.en || cat.es) : cat.es);
      const isActive = cat.id === state.activeMenuNavId;
      return `<a href="#sec-${cat.id}" data-nav-cat="${cat.id}" class="${isActive ? navActiveCls : navInactiveCls}">${escapeHtml(label)}</a>`;
    })
    .join('');

  navEl.querySelectorAll('a[data-nav-cat]').forEach((a) => {
    a.addEventListener('click', () => {
      state.activeMenuNavId = a.dataset.navCat;
      navEl.querySelectorAll('a[data-nav-cat]').forEach((el) => {
        const active = el.dataset.navCat === state.activeMenuNavId;
        el.className = active ? navActiveCls : navInactiveCls;
      });
    });
  });

  // Render sections
  const sectionsEl = document.getElementById('menu-sections');
  if (visibleCategories.length === 0) {
    sectionsEl.innerHTML = `
      <div class="py-10 px-4 rounded-DEFAULT bg-[#141414] border border-[#2e2e2e] text-center text-[#eaeae6]/80 font-body-sm">
        ${escapeHtml(t.reducedEmptyText)}
      </div>
    `;
    updateOrderBar();
    return;
  }

  sectionsEl.innerHTML = visibleCategories
    .map((cat) => {
      const title = state.lang === 'eu' ? cat.eu : (state.lang === 'en' ? (cat.en || cat.es) : cat.es);

      if (cat.key === 'Bocatas') {
        const tortillas = products.filter((p) => p.categoria === 'Bocatas Tortillas');
        const otros = products.filter((p) => p.categoria === 'Bocatas Otros');
        const subLabel = state.lang === 'eu' ? cat.subEu : (state.lang === 'en' ? (cat.subEn || cat.subEs) : cat.subEs);
        const sub1 = state.lang === 'eu' ? cat.subcategories[0].eu : (state.lang === 'en' ? (cat.subcategories[0].en || cat.subcategories[0].es) : cat.subcategories[0].es);
        const sub2 = state.lang === 'eu' ? cat.subcategories[1].eu : (state.lang === 'en' ? (cat.subcategories[1].en || cat.subcategories[1].es) : cat.subcategories[1].es);
        return `
          <section id="sec-${cat.id}" class="scroll-mt-[114px] sm:scroll-mt-[104px] space-y-4">
            <div class="flex items-baseline justify-between pb-1.5 border-b-2 border-[#DC2626]">
              <h3 class="font-headline-sm text-base sm:text-lg text-white uppercase tracking-tight">${escapeHtml(title)}</h3>
              <span class="font-label-sm text-[11px] text-[#EAEAE6] uppercase">${escapeHtml(subLabel)}</span>
            </div>
            ${tortillas.length > 0 ? `
              <div class="space-y-2">
                <h4 class="font-label-bilingual text-[11px] text-[#DC2626] uppercase tracking-wider">
                  ${escapeHtml(sub1)}
                </h4>
                ${tortillas.map((item) => renderMenuCard(item)).join('')}
              </div>
            ` : ''}
            ${otros.length > 0 ? `
              <div class="space-y-2 pt-1">
                <h4 class="font-label-bilingual text-[11px] text-[#DC2626] uppercase tracking-wider">
                  ${escapeHtml(sub2)}
                </h4>
                ${otros.map((item) => renderMenuCard(item)).join('')}
              </div>
            ` : ''}
          </section>
        `;
      }

      const catItems = products.filter((p) => p.categoria === cat.key);
      const rightMeta =
        state.lang === 'eu'
          ? t.productsCount(catItems.length)
          : (state.lang === 'en' ? (cat.subEn || cat.subEs) : cat.subEs);

      return `
        <section id="sec-${cat.id}" class="scroll-mt-[114px] sm:scroll-mt-[104px] space-y-2.5">
          <div class="flex items-baseline justify-between pb-1.5 border-b-2 border-[#DC2626]">
            <h3 class="font-headline-sm text-base sm:text-lg text-white uppercase tracking-tight">${escapeHtml(title)}</h3>
            <span class="font-label-sm text-[11px] text-[#EAEAE6] uppercase">${escapeHtml(rightMeta)}</span>
          </div>
          <div class="space-y-2">
            ${catItems.map((item) => renderMenuCard(item)).join('')}
          </div>
        </section>
      `;
    })
    .join('');

  attachMenuCardListeners();
  updateOrderBar();
}

function renderMenuCard(item) {
  const t = I18N[state.lang];
  const name = getProductTitle(item, state.lang);
  const desc = getProductDescription(item, state.lang);

  if (item.tieneMedio) {
    const selected = state.selectedSizes.get(item.id) || '';
    const isMedio = selected === 'medio';
    const isEntero = selected === 'entero';
    const hasSelection = isMedio || isEntero;

    const pillSelected = 'bg-[#DC2626] border-[#DC2626] text-white font-bold shadow-[0_0_12px_rgba(220,38,38,0.25)]';
    const pillNeutral = 'bg-[#1b1b1d] border-white/15 text-[#eaeae6] hover:border-white/35 hover:text-white';

    return `
      <article class="menu-dual-card bg-[#141414] border border-[#2e2e2e] rounded-DEFAULT p-2.5 sm:p-3 space-y-1.5" data-product-id="${escapeHtml(item.id)}">
        <div class="min-w-0">
          <h5 class="font-headline-sm text-[13px] sm:text-base text-white leading-snug">${escapeHtml(name)}</h5>
          ${desc ? `<p class="font-body-sm text-[11px] sm:text-xs text-[#EAEAE6]/80 mt-0.5 leading-tight">${escapeHtml(desc)}</p>` : ''}
        </div>
        <div class="grid grid-cols-3 gap-1.5 pt-0.5 items-stretch size-pills-group">
          <button type="button" data-size="medio" aria-pressed="${isMedio}" class="size-pill py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs text-center active:scale-95 transition-all duration-150 tabular-nums border whitespace-nowrap truncate ${isMedio ? pillSelected : pillNeutral}">
            ${escapeHtml(t.medioTag)} · ${escapeHtml(formatEuro(item.precioMedio))}
          </button>
          <button type="button" data-size="entero" aria-pressed="${isEntero}" class="size-pill py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs text-center active:scale-95 transition-all duration-150 tabular-nums border whitespace-nowrap truncate ${isEntero ? pillSelected : pillNeutral}">
            ${escapeHtml(t.enteroTag)} · ${escapeHtml(formatEuro(item.precioEntero))}
          </button>
          <button type="button" class="add-dual-btn py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs font-bold text-center active:scale-95 transition-all duration-150 whitespace-nowrap truncate ${hasSelection ? 'bg-[#DC2626] text-white hover:bg-[#b91c1c] shadow-[0_0_12px_rgba(220,38,38,0.25)]' : 'bg-[#1b1b1d] border border-white/10 text-white/40'}" ${hasSelection ? '' : 'aria-disabled="true"'}>
            ${escapeHtml(t.addBtn)}
          </button>
        </div>
      </article>
    `;
  }

  // Single-price card or informative wine card
  const isVinos = item.categoria === 'Vinos / Ardoak';
  const unitSuffix = item.unidadPrecio || '';
  const priceText = `${formatEuro(item.precioEntero)}${unitSuffix}`;

  return `
    <article class="menu-single-card bg-[#141414] border border-[#2e2e2e] rounded-DEFAULT p-2.5 sm:p-3 flex items-center justify-between gap-2 sm:gap-3" data-product-id="${escapeHtml(item.id)}">
      <div class="min-w-0 flex-1">
        <h4 class="font-headline-sm text-[13px] sm:text-base text-white leading-snug">${escapeHtml(name)}</h4>
        ${desc ? `<p class="font-body-sm text-[11px] sm:text-xs text-[#EAEAE6]/80 mt-0.5 leading-tight">${escapeHtml(desc)}</p>` : ''}
      </div>
      ${isVinos ? `
        <span class="shrink-0 text-xs sm:text-sm font-bold text-[#DC2626] tabular-nums whitespace-nowrap">
          ${escapeHtml(priceText)}
        </span>
      ` : `
        <div class="shrink-0 w-[82px] sm:w-[98px] flex flex-col items-center gap-1">
          <span class="text-xs sm:text-sm font-bold text-white tabular-nums whitespace-nowrap leading-none">${escapeHtml(priceText)}</span>
          <button type="button" class="add-single-btn w-full py-1 px-2 rounded-full bg-[#DC2626] hover:bg-[#b91c1c] text-white text-[11px] sm:text-xs font-bold text-center active:scale-95 transition-all duration-150 whitespace-nowrap">
            ${escapeHtml(t.addBtn)}
          </button>
        </div>
      `}
    </article>
  `;
}

function attachMenuCardListeners() {
  const products = getActiveProducts();
  const byId = new Map(products.map((p) => [p.id, p]));

  // Dual-price cards: Medio / Entero pills + "+ Añadir" button + auto-reset
  document.querySelectorAll('.menu-dual-card').forEach((card) => {
    const productId = card.dataset.productId;
    const product = byId.get(productId);
    if (!product) return;

    const pillsGroup = card.querySelector('.size-pills-group');
    const sizePills = card.querySelectorAll('.size-pill');
    const addBtn = card.querySelector('.add-dual-btn');

    function syncCardSelectionVisuals() {
      const selected = state.selectedSizes.get(productId) || '';
      sizePills.forEach((btn) => {
        const active = btn.dataset.size === selected;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.className = active
          ? 'size-pill py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs text-center active:scale-95 transition-all duration-150 tabular-nums border whitespace-nowrap truncate bg-[#DC2626] border-[#DC2626] text-white font-bold shadow-[0_0_12px_rgba(220,38,38,0.25)]'
          : 'size-pill py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs text-center active:scale-95 transition-all duration-150 tabular-nums border whitespace-nowrap truncate bg-[#1b1b1d] border-white/15 text-[#eaeae6] hover:border-white/35 hover:text-white';
      });

      if (selected) {
        addBtn.removeAttribute('aria-disabled');
        addBtn.className =
          'add-dual-btn py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs font-bold text-center active:scale-95 transition-all duration-150 whitespace-nowrap truncate bg-[#DC2626] text-white hover:bg-[#b91c1c] shadow-[0_0_12px_rgba(220,38,38,0.25)]';
      } else {
        addBtn.setAttribute('aria-disabled', 'true');
        addBtn.className =
          'add-dual-btn py-1.5 px-1 sm:px-2 rounded-full font-label-sm text-[11px] sm:text-xs font-semibold text-center active:scale-95 transition-all duration-150 whitespace-nowrap truncate bg-[#1b1b1d] border border-white/10 text-white/40';
      }
    }

    sizePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.dataset.size;
        state.selectedSizes.set(productId, size);
        syncCardSelectionVisuals();
      });
    });

    addBtn.addEventListener('click', () => {
      const selected = state.selectedSizes.get(productId);
      if (!selected) {
        pillsGroup.classList.remove('animate-nudge');
        void pillsGroup.offsetWidth;
        pillsGroup.classList.add('animate-nudge');
        sizePills.forEach((p) => p.classList.add('border-[#DC2626]'));
        setTimeout(() => {
          if (!state.selectedSizes.get(productId)) {
            syncCardSelectionVisuals();
          }
        }, 450);
        showToast(I18N[state.lang].chooseSizeHint, true);
        return;
      }

      addProductToOrder(product, selected);
      // Reset card selector back to neutral unselected state
      state.selectedSizes.delete(productId);
      syncCardSelectionVisuals();
    });
  });

  // Single-price cards
  document.querySelectorAll('.menu-single-card').forEach((card) => {
    const productId = card.dataset.productId;
    const product = byId.get(productId);
    if (!product) return;

    const addBtn = card.querySelector('.add-single-btn');
    if (!addBtn) return;
    addBtn.addEventListener('click', () => {
      addProductToOrder(product, 'unico');
    });
  });
}

// ----------------------------------------------------------------------------
// Order State & «Tu Pedido» View
// ----------------------------------------------------------------------------
function addProductToOrder(product, size) {
  expireOrderIfNeeded();
  const unitPrice = size === 'medio' ? Number(product.precioMedio) : Number(product.precioEntero);
  const lineKey = `${product.id}__${size}`;

  const existing = state.order.find((line) => line.key === lineKey);
  if (existing) {
    existing.qty += 1;
    existing.price = unitPrice;
    existing.nombreEs = product.nombreEs;
    existing.nombreEu = product.nombreEu;
    existing.nombreEn = product.nombreEn || getProductTitle(product, 'en');
  } else {
    state.order.push({
      key: lineKey,
      productId: product.id,
      nombreEs: product.nombreEs,
      nombreEu: product.nombreEu,
      nombreEn: product.nombreEn || getProductTitle(product, 'en'),
      size, // 'medio' | 'entero' | 'unico'
      price: unitPrice,
      qty: 1,
    });
  }

  saveOrderToStorage();
  updateOrderBar();

  const t = I18N[state.lang];
  const baseName = getProductTitle(product, state.lang);
  const displayName =
    size === 'medio'
      ? `${baseName} (${t.medioTag})`
      : size === 'entero'
        ? `${baseName} (${t.enteroTag})`
        : baseName;
  showToast(t.addedToast(displayName));
}

function syncOrderPricesWithCatalog() {
  if (!state.products.length || !state.order.length) return;
  const byId = new Map(state.products.map((p) => [p.id, p]));
  let changed = false;
  for (const line of state.order) {
    const prod = byId.get(line.productId);
    if (!prod) continue;
    const livePrice = line.size === 'medio' ? Number(prod.precioMedio) : Number(prod.precioEntero);
    if (Number.isFinite(livePrice) && Number(line.price) !== livePrice) {
      line.price = livePrice;
      changed = true;
    }
  }
  if (changed) {
    saveOrderToStorage();
    updateOrderBar();
  }
}

function updateOrderBar() {
  const barText = document.getElementById('order-bar-text');
  if (!barText) return;

  let totalQty = 0;
  let totalAmount = 0;
  for (const line of state.order) {
    totalQty += Number(line.qty || 0);
    totalAmount += Number(line.qty || 0) * Number(line.price || 0);
  }

  const t = I18N[state.lang];
  barText.textContent = t.orderBar(totalQty, formatEuro(totalAmount));
}

function renderOrderView() {
  const t = I18N[state.lang];
  document.getElementById('order-kicker').textContent = t.orderKicker;
  document.getElementById('order-heading').textContent = t.orderHeading;
  document.getElementById('order-subtitle').textContent = t.orderSubtitle;
  const orderLangToggleLabel = document.getElementById('order-lang-toggle-label');
  if (orderLangToggleLabel) orderLangToggleLabel.textContent = t.langSwitchLabel;
  document.getElementById('order-empty-title').textContent = t.orderEmptyTitle;
  document.getElementById('order-empty-desc').textContent = t.orderEmptyDesc;
  document.getElementById('order-empty-cta-text').textContent = t.orderEmptyCta;
  document.getElementById('order-items-count-label').textContent = t.orderItemsCount;
  document.getElementById('order-total-label').textContent = t.orderTotal;
  document.getElementById('order-clear-text').textContent = t.orderClear;
  document.getElementById('order-continue-text').textContent = t.orderContinue;
  syncLanguageDropdowns();

  const emptyEl = document.getElementById('order-empty');
  const listEl = document.getElementById('order-list');
  const summaryEl = document.getElementById('order-summary-card');

  if (state.order.length === 0) {
    emptyEl.classList.remove('hidden');
    listEl.innerHTML = '';
    summaryEl.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  summaryEl.classList.remove('hidden');

  let totalQty = 0;
  let totalAmount = 0;

  listEl.innerHTML = state.order
    .map((line) => {
      const qty = Number(line.qty || 1);
      const unitPrice = Number(line.price || 0);
      const lineTotal = qty * unitPrice;
      totalQty += qty;
      totalAmount += lineTotal;

      const baseName = getProductTitle(line, state.lang);
      const sizeSuffix =
        line.size === 'medio'
          ? ` (${t.medioTag})`
          : line.size === 'entero'
            ? ` (${t.enteroTag})`
            : '';

      return `
        <article class="bg-[#141414] border border-[#2e2e2e] rounded-DEFAULT px-3 py-2 flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <h3 class="font-body-sm text-xs sm:text-sm font-semibold text-white leading-tight truncate">
              <span class="text-[#DC2626] font-label-md tabular-nums mr-1">${qty} ×</span>${escapeHtml(baseName)}${escapeHtml(sizeSuffix)}
            </h3>
            <p class="font-label-sm text-[10.5px] text-[#eaeae6]/65 leading-tight mt-0.5 tabular-nums">
              ${escapeHtml(formatEuro(unitPrice))} / ud
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <span class="font-label-md text-xs sm:text-sm font-bold text-white tabular-nums whitespace-nowrap">${escapeHtml(formatEuro(lineTotal))}</span>
            <button type="button" data-remove-line="${escapeHtml(line.key)}" aria-label="Eliminar producto" class="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#DC2626] text-white hover:bg-[#b91c1c] active:scale-95 transition-all duration-150">
              <span class="material-symbols-outlined text-[16px]">delete</span>
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('button[data-remove-line]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.removeLine;
      state.order = state.order.filter((item) => item.key !== key);
      saveOrderToStorage();
      updateOrderBar();
      renderOrderView();
      showToast(t.orderRemovedToast);
    });
  });

  document.getElementById('order-items-count-value').textContent = String(totalQty);
  document.getElementById('order-total-value').textContent = formatEuro(totalAmount);
}

// ----------------------------------------------------------------------------
// Admin Panel: Password Gate, Firebase Auth, CRUD & Drag-and-Drop
// ----------------------------------------------------------------------------
function renderAdminGateOrPanel() {
  const lockScreen = document.getElementById('admin-lock-screen');
  const panel = document.getElementById('admin-panel');

  if (state.adminUnlocked) {
    lockScreen.classList.add('hidden');
    panel.classList.remove('hidden');
    renderAdminSyncIndicator();
    syncAdminTabUI();
    renderAdminList();
    renderAdminReducedList();
  } else {
    lockScreen.classList.remove('hidden');
    panel.classList.add('hidden');
  }
}

function getFriendlySyncErrorMessage(error, fallback) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Sin conexión a internet. Los cambios no se guardarán hasta recuperar la red.';
  }
  const code = error && error.code ? String(error.code).toLowerCase() : '';
  const msg = error && error.message ? String(error.message).toLowerCase() : '';
  if (code.includes('permission-denied') || msg.includes('permission')) {
    return 'Sin permisos en la base de datos. Cierra sesión y entra con una cuenta autorizada.';
  }
  if (code.includes('unavailable') || msg.includes('offline') || msg.includes('network')) {
    return 'No se pudo conectar con la base de datos. Comprueba tu conexión a internet.';
  }
  if (code.includes('invalid-argument') || code.includes('failed-precondition')) {
    return 'Error en los datos enviados a la base de datos. Revisa los campos e inténtalo de nuevo.';
  }
  return fallback || 'Ha ocurrido un error al sincronizar con la base de datos.';
}

function setAdminSyncState(status, errorMessage = '') {
  state.syncStatus = status;
  state.syncError = status === 'error' ? String(errorMessage || '') : '';
  renderAdminSyncIndicator();
}

function renderAdminSyncIndicator() {
  const targets = [
    {
      badge: document.getElementById('admin-sync-badge'),
      icon: document.getElementById('admin-sync-icon'),
      label: document.getElementById('admin-sync-label'),
      errorEl: document.getElementById('admin-sync-error-msg'),
    },
    {
      badge: document.getElementById('admin-reduced-sync-badge'),
      icon: document.getElementById('admin-reduced-sync-icon'),
      label: document.getElementById('admin-reduced-sync-label'),
      errorEl: document.getElementById('admin-reduced-sync-error-msg'),
    },
  ];

  targets.forEach(({ badge, icon, label, errorEl }) => {
    if (!badge || !icon || !label || !errorEl) return;

    if (state.syncStatus === 'synced') {
      badge.className = 'inline-flex items-center gap-1 font-label-md font-bold text-[#4ade80]';
      icon.textContent = 'check_circle';
      label.textContent = 'Sincronizada';
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    } else if (state.syncStatus === 'error') {
      badge.className = 'inline-flex items-center gap-1 font-label-md font-bold text-[#DC2626]';
      icon.textContent = 'error';
      label.textContent = 'No sincronizada';
      errorEl.textContent =
        state.syncError || 'Ha ocurrido un error al sincronizar con la base de datos.';
      errorEl.classList.remove('hidden');
    } else {
      badge.className = 'inline-flex items-center gap-1 font-label-md font-bold text-[#eaeae6]/70';
      icon.textContent = 'sync';
      label.textContent = 'Sincronizando...';
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    }
  });
}

function updateAdminReducedCountPill() {
  const pill = document.getElementById('admin-reduced-count-pill');
  if (!pill) return;
  const reducedCount = getActiveProducts().filter((p) => p.visibleReduced === true).length;
  pill.textContent = String(reducedCount);
  pill.classList.toggle('hidden', reducedCount === 0);
}

function syncAdminTabUI() {
  const tabProducts = document.getElementById('admin-tab-products');
  const tabReduced = document.getElementById('admin-tab-reduced');
  const productsSummaryCard = document.getElementById('admin-products-summary-card');
  const reducedSummaryCard = document.getElementById('admin-reduced-summary-card');
  const categoryFilters = document.getElementById('admin-category-filters');
  const reducedFilters = document.getElementById('admin-reduced-filters');
  const modeBadge = document.getElementById('admin-active-mode-badge');
  const isReduced = state.adminTab === 'reduced';

  if (tabProducts) tabProducts.classList.toggle('hidden', isReduced);
  if (tabReduced) tabReduced.classList.toggle('hidden', !isReduced);
  if (productsSummaryCard) productsSummaryCard.classList.toggle('hidden', isReduced);
  if (reducedSummaryCard) reducedSummaryCard.classList.toggle('hidden', !isReduced);
  if (categoryFilters) categoryFilters.classList.toggle('hidden', isReduced);
  if (reducedFilters) reducedFilters.classList.toggle('hidden', !isReduced);

  const activeCls =
    'w-full inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full bg-[#DC2626] text-white font-label-md text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap';
  const inactiveCls =
    'w-full inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full bg-[#141414] border border-[#2e2e2e] text-[#eaeae6] hover:border-[#DC2626] hover:text-white font-label-md text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap';

  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    const active = btn.dataset.adminTab === state.adminTab;
    btn.className = active ? activeCls : inactiveCls;
  });

  if (modeBadge) {
    modeBadge.innerHTML =
      state.menuMode === 'reduced'
        ? 'Carta pública: <strong class="text-[#DC2626]">Reducida</strong>'
        : 'Carta pública: <strong class="text-white">Completa</strong>';
  }

  updateAdminReducedCountPill();
}

async function setAdminTab(tabName) {
  const nextTab = tabName === 'reduced' ? 'reduced' : 'products';
  const nextMode = nextTab === 'reduced' ? 'reduced' : 'full';
  state.adminTab = nextTab;
  state.menuMode = nextMode;
  syncAdminTabUI();
  if (state.adminTab === 'reduced') {
    renderAdminReducedList();
  }
  window.scrollTo({ top: 0, behavior: 'auto' });

  await saveMenuModeToFirestore(nextMode);
}

async function connectAdminGoogle() {
  if (!auth || !googleProvider) {
    const msg = 'Firebase Auth no está inicializado. Revisa la configuración.';
    showAdminAuthError(msg);
    showToast(msg, true);
    return false;
  }

  const loginBtn = document.getElementById('admin-google-login-btn');
  const loginText = document.getElementById('admin-google-login-text');
  clearAdminAuthError();

  if (loginBtn) loginBtn.disabled = true;
  if (loginText) loginText.textContent = 'Conectando con Google...';

  try {
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, googleProvider);
    const authorized = await isAuthorizedAdminUser(cred.user);

    if (!authorized) {
      const rejectedEmail = cred.user?.email || 'seleccionada';
      await signOut(auth);
      state.authUser = null;
      state.adminUnlocked = false;
      state.adminEmail = '';
      const msg = `La cuenta ${rejectedEmail} no tiene permisos de administrador.`;
      showAdminAuthError(msg);
      showToast(msg, true);
      if (state.view === 'admin') renderAdminGateOrPanel();
      return false;
    }

    state.authUser = cred.user;
    state.adminUnlocked = true;
    state.adminEmail = String(cred.user.email || '').trim().toLowerCase();
    clearAdminAuthError();

    if (state.view === 'admin') {
      renderAdminGateOrPanel();
    }
    showToast(`Conectado como ${cred.user.email || 'Admin'}`);
    return true;
  } catch (error) {
    console.error('Error en signInWithPopup:', error);
    const code = error && error.code ? String(error.code) : '';
    let msg = 'No se pudo conectar la cuenta Google de administrador.';
    if (code === 'auth/popup-blocked') {
      msg = 'El navegador bloqueó la ventana de Google. Permite popups o abre la app en pestaña nueva.';
    } else if (code === 'auth/unauthorized-domain') {
      msg = 'Dominio no autorizado en Firebase Auth. Añádelo en Firebase Console > Authentication.';
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      msg = 'Inicio de sesión cancelado.';
    }
    showAdminAuthError(msg);
    showToast(msg, true);
    return false;
  } finally {
    if (loginBtn) loginBtn.disabled = false;
    if (loginText) loginText.textContent = 'Entrar con Google';
  }
}

function updateAdminPriceFieldsVisibility() {
  const hasHalfCheckbox = document.getElementById('has-half-option');
  const singleContainer = document.getElementById('single-price-container');
  const dualContainer = document.getElementById('dual-price-container');
  const singleInput = document.getElementById('product-price');
  const fullInput = document.getElementById('product-price-full');
  const halfInput = document.getElementById('product-price-half');

  if (hasHalfCheckbox.checked) {
    singleContainer.classList.add('hidden');
    dualContainer.classList.remove('hidden');
    dualContainer.classList.add('grid');
    singleInput.removeAttribute('required');
    fullInput.setAttribute('required', '');
    halfInput.setAttribute('required', '');
  } else {
    singleContainer.classList.remove('hidden');
    dualContainer.classList.add('hidden');
    dualContainer.classList.remove('grid');
    singleInput.setAttribute('required', '');
    fullInput.removeAttribute('required');
    halfInput.removeAttribute('required');
  }
}

const ADMIN_CATEGORY_ORDER = [
  'Fritos',
  'Raciones',
  'Ensaladas',
  'Bocatas Tortillas',
  'Bocatas Otros',
  'Bocatas Especiales',
  'Postres',
  'Vinos / Ardoak',
];

function getSortedAdminProducts() {
  return [...getActiveProducts()].sort((a, b) => {
    const idxA = ADMIN_CATEGORY_ORDER.indexOf(a.categoria);
    const idxB = ADMIN_CATEGORY_ORDER.indexOf(b.categoria);
    const rankA = idxA === -1 ? ADMIN_CATEGORY_ORDER.length : idxA;
    const rankB = idxB === -1 ? ADMIN_CATEGORY_ORDER.length : idxB;
    if (rankA !== rankB) return rankA - rankB;
    return Number(a.orden || 0) - Number(b.orden || 0);
  });
}

function renderAdminManageRow(product, posNumber, mode) {
  const isReducedMode = mode === 'reduced';
  const isActive = isReducedMode ? product.visibleReduced === true : product.visible !== false;

  const rowStyle = isReducedMode
    ? isActive
      ? 'border-[#DC2626]/70 bg-[#1a1212]'
      : 'border-[#2e2e2e] bg-[#141414] hover:border-[#525252]'
    : isActive
      ? 'border-[#2e2e2e] bg-[#141414] hover:border-[#525252]'
      : 'border-[#2e2e2e]/60 bg-[#101010] opacity-60 hover:opacity-85';

  const leftBlock = `
    <div class="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
      <span class="drag-handle material-symbols-outlined text-[#eaeae6]/60 hover:text-white cursor-grab active:cursor-grabbing select-none shrink-0 p-0.5 text-[18px] sm:text-[20px]" title="Arrastrar para reordenar">drag_indicator</span>
      <input
        type="checkbox"
        class="admin-active-checkbox w-4 h-4 shrink-0 rounded border-[#525252] bg-[#0B0B0B] text-[#DC2626] focus:ring-[#DC2626] focus:ring-offset-0 cursor-pointer"
        data-product-id="${escapeHtml(product.id)}"
        ${isActive ? 'checked' : ''}
        aria-label="${isReducedMode ? 'Activar en Carta Reducida' : 'Activar en Carta Completa'}"
      />
      <span class="hidden sm:inline font-label-sm text-xs text-[#DC2626] tabular-nums shrink-0 font-bold">#${posNumber}</span>
      <div class="admin-title-clickable min-w-0 flex-1 cursor-pointer select-none">
        <h3 class="font-headline-sm text-xs sm:text-sm font-semibold text-white truncate leading-tight ${!isReducedMode && !isActive ? 'line-through text-white/70' : ''}">${escapeHtml(product.nombreEs)}${product.unidadPrecio ? ` <span class="font-label-sm text-[10px] sm:text-xs text-[#eaeae6]/60 font-normal">(${escapeHtml(product.unidadPrecio)})</span>` : ''}</h3>
      </div>
    </div>
  `;

  if (product.tieneMedio) {
    return `
      <article class="product-row rounded-DEFAULT border ${rowStyle} px-2 py-1 sm:px-3 sm:py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2.5 transition-all" data-product-id="${escapeHtml(product.id)}" data-category="${escapeHtml(product.categoria)}" draggable="true">
        ${leftBlock}
        <div class="w-full sm:w-auto flex items-center justify-end gap-1.5 shrink-0 pl-6 sm:pl-0">
          <label class="inline-flex items-center gap-1 h-7 sm:h-8 px-2.5 rounded-full bg-[#0B0B0B] border border-[#2e2e2e] focus-within:border-[#DC2626] cursor-text transition-colors">
            <span class="text-[10px] sm:text-[11px] font-label-sm text-[#eaeae6]/70 whitespace-nowrap select-none">Entero ·</span>
            <input type="number" min="0" step="0.05" value="${Number(product.precioEntero).toFixed(2)}" aria-label="Precio Entero" class="admin-price-entero w-[42px] sm:w-[46px] !bg-transparent !border-0 !p-0 font-label-sm text-xs sm:text-sm font-bold text-white focus:!ring-0 focus:!outline-none text-right tabular-nums" />
          </label>
          <label class="inline-flex items-center gap-1 h-7 sm:h-8 px-2.5 rounded-full bg-[#0B0B0B] border border-[#2e2e2e] focus-within:border-[#DC2626] cursor-text transition-colors">
            <span class="text-[10px] sm:text-[11px] font-label-sm text-[#eaeae6]/70 whitespace-nowrap select-none">1/2 ·</span>
            <input type="number" min="0" step="0.05" value="${Number(product.precioMedio).toFixed(2)}" aria-label="Precio Medio 1/2" class="admin-price-medio w-[42px] sm:w-[46px] !bg-transparent !border-0 !p-0 font-label-sm text-xs sm:text-sm font-bold text-white focus:!ring-0 focus:!outline-none text-right tabular-nums" />
          </label>
          <button type="button" class="admin-save-prices-btn inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1f1f1f] text-[#eaeae6] hover:text-white hover:bg-[#DC2626] active:scale-95 transition-all duration-150 shrink-0" title="Guardar precios">
            <span class="material-symbols-outlined text-[15px] sm:text-[17px]">save</span>
          </button>
          <button type="button" class="admin-delete-btn inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#DC2626] text-white hover:bg-[#b91c1c] active:scale-95 transition-all duration-150 shrink-0" title="Eliminar producto">
            <span class="material-symbols-outlined text-[15px] sm:text-[17px]">delete</span>
          </button>
        </div>
      </article>
    `;
  }

  return `
    <article class="product-row rounded-DEFAULT border ${rowStyle} px-2 py-1 sm:px-3 sm:py-1.5 flex items-center justify-between gap-1.5 sm:gap-2 transition-all" data-product-id="${escapeHtml(product.id)}" data-category="${escapeHtml(product.categoria)}" draggable="true">
      ${leftBlock}
      <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <input type="number" min="0" step="0.05" value="${Number(product.precioEntero).toFixed(2)}" aria-label="Precio" class="admin-price-entero w-[56px] sm:w-16 h-7 sm:h-8 font-label-sm text-xs sm:text-sm font-bold text-white px-1.5 rounded-full bg-[#0B0B0B] border border-[#2e2e2e] focus:border-[#DC2626] focus:ring-0 focus:outline-none text-center tabular-nums" />
        <button type="button" class="admin-save-prices-btn inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1f1f1f] text-[#eaeae6] hover:text-white hover:bg-[#DC2626] active:scale-95 transition-all duration-150 shrink-0" title="Guardar precio">
          <span class="material-symbols-outlined text-[15px] sm:text-[17px]">save</span>
        </button>
        <button type="button" class="admin-delete-btn inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#DC2626] text-white hover:bg-[#b91c1c] active:scale-95 transition-all duration-150 shrink-0" title="Eliminar producto">
          <span class="material-symbols-outlined text-[15px] sm:text-[17px]">delete</span>
        </button>
      </div>
    </article>
  `;
}

function renderAdminGroupedList(mode) {
  const isReducedMode = mode === 'reduced';
  const listEl = document.getElementById(isReducedMode ? 'admin-reduced-list' : 'admin-product-list');
  if (!listEl) return;

  const allProducts = getSortedAdminProducts();

  if (isReducedMode) {
    const summaryEl = document.getElementById('admin-reduced-summary');
    const uncheckAllBtn = document.getElementById('admin-uncheck-all-btn');
    const selectedCount = allProducts.filter((p) => p.visibleReduced === true).length;
    if (summaryEl) {
      summaryEl.textContent = `${selectedCount}/${allProducts.length} selec.`;
    }
    if (uncheckAllBtn) {
      uncheckAllBtn.disabled = selectedCount === 0;
      uncheckAllBtn.classList.toggle('opacity-50', selectedCount === 0);
      uncheckAllBtn.classList.toggle('cursor-not-allowed', selectedCount === 0);
    }
    updateAdminReducedCountPill();
  } else {
    const summaryEl = document.getElementById('admin-products-summary');
    const activateAllBtn = document.getElementById('admin-activate-all-btn');
    const activeCount = allProducts.filter((p) => p.visible !== false).length;
    if (summaryEl) {
      summaryEl.textContent = `${activeCount}/${allProducts.length} activos`;
    }
    if (activateAllBtn) {
      const allActive = activeCount === allProducts.length;
      activateAllBtn.disabled = allActive;
      activateAllBtn.classList.toggle('opacity-50', allActive);
      activateAllBtn.classList.toggle('cursor-not-allowed', allActive);
    }
    updateAdminReducedCountPill();
  }

  const activeFilter = isReducedMode ? state.adminReducedFilter : state.adminFilter;
  const filteredProducts =
    activeFilter === 'ALL'
      ? allProducts
      : allProducts.filter((p) => p.categoria === activeFilter);

  if (filteredProducts.length === 0) {
    listEl.innerHTML = `
      <div class="p-6 rounded-DEFAULT bg-[#141414] border border-[#2e2e2e] text-center text-[#eaeae6]/70 font-body-sm">
        No hay productos disponibles en esta categoría.
      </div>
    `;
    return;
  }

  const grouped = new Map();
  for (const product of filteredProducts) {
    if (!grouped.has(product.categoria)) {
      grouped.set(product.categoria, []);
    }
    grouped.get(product.categoria).push(product);
  }

  let runningPos = 0;
  const sectionsHtml = [];
  for (const [categoria, items] of grouped.entries()) {
    const catActiveCount = isReducedMode
      ? items.filter((p) => p.visibleReduced === true).length
      : items.filter((p) => p.visible !== false).length;
    const cardsHtml = items
      .map((product) => {
        runningPos += 1;
        return renderAdminManageRow(product, runningPos, mode);
      })
      .join('');

    sectionsHtml.push(`
      <div class="space-y-1.5 admin-category-block" data-category="${escapeHtml(categoria)}">
        <div class="flex items-center gap-3 pt-1">
          <h3 class="font-label-bilingual text-label-bilingual text-[#DC2626] uppercase tracking-widest shrink-0">${escapeHtml(categoria)}</h3>
          <div class="h-px flex-1 bg-[#2e2e2e]"></div>
          <span class="font-label-sm text-[11px] text-[#eaeae6]/65 tabular-nums shrink-0">${catActiveCount}/${items.length}</span>
        </div>
        <div class="space-y-1.5 admin-items-container">
          ${cardsHtml}
        </div>
      </div>
    `);
  }

  listEl.innerHTML = sectionsHtml.join('');
  attachAdminManageListeners(listEl, mode);
}

function renderAdminList() {
  renderAdminGroupedList('products');
}

function renderAdminReducedList() {
  renderAdminGroupedList('reduced');
}

function attachAdminManageListeners(listEl, mode) {
  let draggedRow = null;
  const isReducedMode = mode === 'reduced';

  function persistCurrentOrderFromDOM() {
    const rows = [...listEl.querySelectorAll('.product-row')];
    const domIds = rows.map((r) => r.dataset.productId);
    saveReorderedProducts(domIds);
  }

  function getDragAfterElement(container, y) {
    const draggableElements = [...container.querySelectorAll('.product-row:not(.dragging)')];
    return draggableElements.reduce(
      (closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
          return { offset, element: child };
        }
        return closest;
      },
      { offset: Number.NEGATIVE_INFINITY, element: null }
    ).element;
  }

  listEl.querySelectorAll('.admin-items-container').forEach((container) => {
    container.ondragover = (e) => {
      e.preventDefault();
      if (!draggedRow) return;
      const afterElement = getDragAfterElement(container, e.clientY);
      if (afterElement == null) {
        container.appendChild(draggedRow);
      } else {
        container.insertBefore(draggedRow, afterElement);
      }
    };
    container.ondrop = (e) => {
      e.preventDefault();
    };
  });

  listEl.querySelectorAll('.product-row').forEach((row) => {
    const productId = row.dataset.productId;
    const checkbox = row.querySelector('.admin-active-checkbox');
    const titleClickable = row.querySelector('.admin-title-clickable');
    const enteroInput = row.querySelector('.admin-price-entero');
    const medioInput = row.querySelector('.admin-price-medio');
    const saveBtn = row.querySelector('.admin-save-prices-btn');
    const deleteBtn = row.querySelector('.admin-delete-btn');
    const dragHandle = row.querySelector('.drag-handle');

    if (checkbox) {
      checkbox.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        row.setAttribute('draggable', 'false');
      });
      checkbox.addEventListener('blur', () => {
        row.setAttribute('draggable', 'true');
      });
      checkbox.addEventListener('change', async () => {
        if (isReducedMode) {
          await updateProductReducedVisibilityInFirestore(productId, checkbox.checked, checkbox);
        } else {
          await updateProductFullVisibilityInFirestore(productId, checkbox.checked, checkbox);
        }
      });
    }

    if (titleClickable && checkbox) {
      titleClickable.addEventListener('click', () => {
        checkbox.checked = !checkbox.checked;
        checkbox.dispatchEvent(new Event('change'));
      });
    }

    // Prevent drag interference when editing price inputs
    [enteroInput, medioInput].forEach((inp) => {
      if (!inp) return;
      inp.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        row.setAttribute('draggable', 'false');
      });
      inp.addEventListener('blur', () => {
        row.setAttribute('draggable', 'true');
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveBtn.click();
          inp.blur();
        }
      });
    });

    // HTML5 Desktop Drag & Drop
    row.addEventListener('dragstart', (e) => {
      draggedRow = row;
      row.classList.add('dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', productId);
      }
    });

    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      if (draggedRow) {
        draggedRow = null;
        persistCurrentOrderFromDOM();
      }
    });

    // Touch Drag & Drop fallback via handle (⋮⋮) for mobile screens
    if (dragHandle) {
      let touchDragging = false;
      let currentContainer = null;

      dragHandle.addEventListener(
        'touchstart',
        (e) => {
          touchDragging = true;
          draggedRow = row;
          currentContainer = row.closest('.admin-items-container');
          row.classList.add('dragging');
          e.preventDefault();
        },
        { passive: false }
      );

      dragHandle.addEventListener(
        'touchmove',
        (e) => {
          if (!touchDragging || !draggedRow) return;
          const touch = e.touches[0];
          const container = currentContainer || draggedRow.closest('.admin-items-container');
          if (!container) return;
          const afterElement = getDragAfterElement(container, touch.clientY);
          if (afterElement == null) {
            container.appendChild(draggedRow);
          } else {
            container.insertBefore(draggedRow, afterElement);
          }
          e.preventDefault();
        },
        { passive: false }
      );

      const finishTouch = () => {
        if (!touchDragging) return;
        touchDragging = false;
        row.classList.remove('dragging');
        draggedRow = null;
        currentContainer = null;
        persistCurrentOrderFromDOM();
      };
      dragHandle.addEventListener('touchend', finishTouch);
      dragHandle.addEventListener('touchcancel', finishTouch);
    }

    // Save price edits
    if (saveBtn && enteroInput) {
      saveBtn.addEventListener('click', async () => {
        const enteroVal = parseFloat(enteroInput.value);
        const medioVal = medioInput ? parseFloat(medioInput.value) : 0;

        if (isNaN(enteroVal) || enteroVal < 0 || enteroVal > 1000 || (medioInput && (isNaN(medioVal) || medioVal < 0 || medioVal > 1000))) {
          showToast('Introduce precios válidos entre 0 y 1000 €', true);
          return;
        }

        const cleanEntero = parseFloat(enteroVal.toFixed(2));
        const cleanMedio = medioInput ? parseFloat(medioVal.toFixed(2)) : 0;
        enteroInput.value = cleanEntero.toFixed(2);
        if (medioInput) medioInput.value = cleanMedio.toFixed(2);

        await updateProductPricesInFirestore(productId, cleanEntero, cleanMedio);
      });
    }

    // Delete product
    if (deleteBtn) {
      deleteBtn.addEventListener('click', async () => {
        await deleteProductFromFirestore(productId);
      });
    }
  });
}

async function ensureAdminWriteAuth() {
  if (state.authUser || state.isManualConfig) return true;
  return connectAdminGoogle();
}

function getPermissionErrorMessage(fallback) {
  if (state.authUser && state.authUser.email) {
    return `La cuenta ${state.authUser.email} no tiene permiso de administrador en Firestore`;
  }
  return fallback;
}

async function saveNewProductToFirestore(payload) {
  if (!db) {
    showToast('Firebase no está inicializado', true);
    return false;
  }
  if (!(await ensureAdminWriteAuth())) {
    return false;
  }

  const all = getActiveProducts();
  const sameCategoryItems = all.filter((p) => p.categoria === payload.categoria);
  const catIdx = ADMIN_CATEGORY_ORDER.indexOf(payload.categoria);
  const prevCategories = new Set(
    catIdx > 0 ? ADMIN_CATEGORY_ORDER.slice(0, catIdx) : []
  );
  const prevCategoryItems = all.filter((p) => prevCategories.has(p.categoria));
  const prevMaxOrden =
    prevCategoryItems.length > 0
      ? Math.max(...prevCategoryItems.map((p) => Number(p.orden || 0)))
      : null;

  let newOrden = 10;
  if (sameCategoryItems.length > 0) {
    const minCatOrden = Math.min(...sameCategoryItems.map((p) => Number(p.orden || 0)));
    if (prevMaxOrden !== null && minCatOrden > prevMaxOrden) {
      newOrden =
        minCatOrden - prevMaxOrden > 10
          ? minCatOrden - 10
          : Number(((prevMaxOrden + minCatOrden) / 2).toFixed(4));
    } else {
      newOrden = minCatOrden - 10;
    }
  } else if (prevMaxOrden !== null) {
    newOrden = prevMaxOrden + 10;
  }

  const newId = generateSlugId(payload.nombreEs);

  const docData = {
    nombreEs: payload.nombreEs.slice(0, 160),
    nombreEu: payload.nombreEu.slice(0, 160),
    descripcionEs: payload.descripcionEs.slice(0, 400),
    descripcionEu: payload.descripcionEu.slice(0, 400),
    categoria: payload.categoria,
    tieneMedio: Boolean(payload.tieneMedio),
    precioEntero: Number(payload.precioEntero),
    precioMedio: Number(payload.precioMedio || 0),
    unidadPrecio: '',
    orden: newOrden,
    visible: true,
    visibleReduced: Boolean(payload.visibleReduced),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'productos', newId), docData);
    setAdminSyncState('synced', '');
    showToast(
      docData.visibleReduced
        ? `Añadido en 1.ª posición de ${payload.categoria} (y en Reducida)`
        : `Añadido en 1.ª posición de ${payload.categoria}`
    );
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `productos/${newId}`);
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'No se pudo guardar el nuevo producto en la base de datos.')
    );
    showToast(getPermissionErrorMessage('No se pudo guardar el producto (verifica permisos de Admin)'), true);
    return false;
  }
}

async function updateProductPricesInFirestore(productId, precioEntero, precioMedio) {
  if (!db) return;
  if (!(await ensureAdminWriteAuth())) {
    return;
  }

  try {
    await updateDoc(doc(db, 'productos', productId), {
      precioEntero,
      precioMedio,
      updatedAt: serverTimestamp(),
    });
    setAdminSyncState('synced', '');
    showToast('Precios actualizados en Firestore');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `productos/${productId}`);
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error guardando la actualización de precios.')
    );
    showToast(getPermissionErrorMessage('Error actualizando precios en Firestore'), true);
  }
}

async function saveMenuModeToFirestore(menuMode) {
  if (!db) {
    syncAdminTabUI();
    return;
  }
  if (!state.authUser && !state.isManualConfig) {
    syncAdminTabUI();
    showToast('Conecta Google Admin para guardar el cambio de carta en la web', true);
    return;
  }

  try {
    await setDoc(doc(db, 'config', 'menu'), {
      menuMode: menuMode === 'reduced' ? 'reduced' : 'full',
      updatedAt: serverTimestamp(),
    });
    setAdminSyncState('synced', '');
    showToast(
      menuMode === 'reduced'
        ? 'Carta reducida activada en la web'
        : 'Carta completa (Productos y Precios) activada en la web'
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/menu');
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'No se pudo guardar el cambio de carta.')
    );
    showToast(getPermissionErrorMessage('Error cambiando el modo de carta en Firestore'), true);
  }
}

async function updateProductFullVisibilityInFirestore(productId, isVisible, checkboxEl) {
  if (!db) {
    if (checkboxEl) checkboxEl.checked = !isVisible;
    setAdminSyncState('error', 'Base de datos no disponible.');
    showToast('Firebase no está inicializado', true);
    return;
  }
  if (!(await ensureAdminWriteAuth())) {
    if (checkboxEl) checkboxEl.checked = !isVisible;
    return;
  }

  if (checkboxEl) checkboxEl.disabled = true;
  try {
    await updateDoc(doc(db, 'productos', productId), {
      visible: Boolean(isVisible),
      updatedAt: serverTimestamp(),
    });
    setAdminSyncState('synced', '');
    showToast(isVisible ? 'Producto activado en la carta' : 'Producto desactivado de la carta');
  } catch (error) {
    if (checkboxEl) checkboxEl.checked = !isVisible;
    handleFirestoreError(error, OperationType.UPDATE, `productos/${productId}`);
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'No se pudo actualizar la visibilidad del producto.')
    );
    showToast(getPermissionErrorMessage('Error actualizando visibilidad en Firestore'), true);
  } finally {
    if (checkboxEl) checkboxEl.disabled = false;
  }
}

async function activateAllProductsInFirestore() {
  if (!db) {
    setAdminSyncState('error', 'Base de datos no disponible.');
    showToast('Firebase no está inicializado', true);
    return;
  }
  if (!(await ensureAdminWriteAuth())) {
    return;
  }

  const inactiveItems = state.products.filter((p) => p.visible === false);
  if (inactiveItems.length === 0) {
    showToast('Todos los productos ya están activados');
    return;
  }

  try {
    const batch = writeBatch(db);
    for (const item of inactiveItems) {
      batch.update(doc(db, 'productos', item.id), {
        visible: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    setAdminSyncState('synced', '');
    showToast('Todos los productos han sido activados');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'productos');
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error activando todos los productos.')
    );
    showToast(getPermissionErrorMessage('Error activando productos en Firestore'), true);
  }
}

async function updateProductReducedVisibilityInFirestore(productId, isSelected, checkboxEl) {
  if (!db) {
    if (checkboxEl) checkboxEl.checked = !isSelected;
    setAdminSyncState('error', 'Base de datos no disponible.');
    showToast('Firebase no está inicializado', true);
    return;
  }
  if (!(await ensureAdminWriteAuth())) {
    if (checkboxEl) checkboxEl.checked = !isSelected;
    return;
  }

  if (checkboxEl) checkboxEl.disabled = true;
  try {
    await updateDoc(doc(db, 'productos', productId), {
      visibleReduced: Boolean(isSelected),
      updatedAt: serverTimestamp(),
    });
    setAdminSyncState('synced', '');
    showToast(isSelected ? 'Activado en Carta Reducida' : 'Desactivado de Carta Reducida');
  } catch (error) {
    if (checkboxEl) checkboxEl.checked = !isSelected;
    handleFirestoreError(error, OperationType.UPDATE, `productos/${productId}`);
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error actualizando la Carta Reducida.')
    );
    showToast(getPermissionErrorMessage('Error actualizando Carta Reducida en Firestore'), true);
  } finally {
    if (checkboxEl) checkboxEl.disabled = false;
  }
}

async function uncheckAllReducedProductsInFirestore() {
  if (!db) {
    setAdminSyncState('error', 'Base de datos no disponible.');
    showToast('Firebase no está inicializado', true);
    return;
  }
  if (!(await ensureAdminWriteAuth())) {
    return;
  }

  const selectedItems = state.products.filter((p) => p.visibleReduced === true);
  if (selectedItems.length === 0) {
    showToast('Todos los productos ya están desmarcados');
    return;
  }

  try {
    const batch = writeBatch(db);
    for (const item of selectedItems) {
      batch.update(doc(db, 'productos', item.id), {
        visibleReduced: false,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    setAdminSyncState('synced', '');
    showToast('Todos los productos han sido desmarcados');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'productos');
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error desmarcando los productos.')
    );
    showToast(getPermissionErrorMessage('Error desmarcando productos'), true);
  }
}

async function deleteProductFromFirestore(productId) {
  if (!db) return;
  if (!(await ensureAdminWriteAuth())) {
    return;
  }

  try {
    await deleteDoc(doc(db, 'productos', productId));
    setAdminSyncState('synced', '');
    showToast('Producto eliminado de la carta');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `productos/${productId}`);
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'No se pudo eliminar el producto de la base de datos.')
    );
    showToast(getPermissionErrorMessage('Error eliminando producto de Firestore'), true);
  }
}

async function saveReorderedProducts(reorderedVisibleIds) {
  if (!db) return;
  if (!(await ensureAdminWriteAuth())) {
    if (state.adminTab === 'reduced') {
      renderAdminReducedList();
    } else {
      renderAdminList();
    }
    return;
  }
  if (state.products.length === 0) {
    showToast('Primero carga la carta inicial en Firestore', true);
    if (state.adminTab === 'reduced') {
      renderAdminReducedList();
    } else {
      renderAdminList();
    }
    return;
  }

  const byId = new Map(state.products.map((p) => [p.id, p]));

  // Compute new orden values preserving global order across filters
  const activeFilter = state.adminTab === 'reduced' ? state.adminReducedFilter : state.adminFilter;
  let updates = [];
  if (activeFilter === 'ALL') {
    reorderedVisibleIds.forEach((id, index) => {
      const targetOrden = (index + 1) * 10;
      const item = byId.get(id);
      if (item && Number(item.orden) !== targetOrden) {
        updates.push({ id, orden: targetOrden });
      }
    });
  } else {
    // Reassign the sorted orden slots belonging to the visible subset
    const sortedSlots = reorderedVisibleIds
      .map((id) => Number(byId.get(id)?.orden ?? 0))
      .sort((a, b) => a - b);

    reorderedVisibleIds.forEach((id, index) => {
      const targetOrden = sortedSlots[index];
      const item = byId.get(id);
      if (item && Number(item.orden) !== targetOrden) {
        updates.push({ id, orden: targetOrden });
      }
    });
  }

  if (updates.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(doc(db, 'productos', u.id), {
        orden: u.orden,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    setAdminSyncState('synced', '');
    showToast('Nuevo orden guardado en Firestore');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'productos');
    setAdminSyncState(
      'error',
      getFriendlySyncErrorMessage(error, 'Error guardando el nuevo orden en la base de datos.')
    );
    showToast('Error guardando el orden en Firestore', true);
  }
}

// ----------------------------------------------------------------------------
// Event Bindings & Boot
// ----------------------------------------------------------------------------
function bindStaticEvents() {
  // Language selection screen
  document.querySelectorAll('[data-select-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLanguage(btn.dataset.selectLang);
      setView('menu');
    });
  });

  // Open admin buttons
  document.querySelectorAll('[data-action="open-admin"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setView('admin');
    });
  });

  // Menu navigation
  document.getElementById('menu-back-btn').addEventListener('click', () => {
    setView('lang');
  });

  document.querySelectorAll('[data-lang-dropdown]').forEach((wrap) => {
    const btn = wrap.querySelector('button[aria-haspopup="listbox"]');
    const menu = wrap.querySelector('[role="listbox"]');
    const chevron = wrap.querySelector('[data-lang-chevron]');
    if (!btn || !menu) return;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      closeAllLangDropdowns();
      if (willOpen) {
        menu.classList.remove('hidden');
        btn.setAttribute('aria-expanded', 'true');
        btn.classList.add('border-[#DC2626]');
        if (chevron) chevron.classList.add('rotate-180');
      }
    });

    menu.querySelectorAll('[data-lang-option]').forEach((opt) => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        setLanguage(opt.dataset.langOption);
        closeAllLangDropdowns();
      });
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-lang-dropdown]')) {
      closeAllLangDropdowns();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllLangDropdowns();
    }
  });

  document.getElementById('order-bar').addEventListener('click', () => {
    setView('order');
  });

  // Order screen navigation
  document.getElementById('order-back-btn').addEventListener('click', () => {
    setView('menu');
  });

  document.getElementById('order-empty-cta').addEventListener('click', () => {
    setView('menu');
  });

  document.getElementById('order-continue-btn').addEventListener('click', () => {
    setView('menu');
  });

  document.getElementById('order-clear-btn').addEventListener('click', () => {
    state.order = [];
    saveOrderToStorage();
    updateOrderBar();
    renderOrderView();
    showToast(I18N[state.lang].orderClearedToast);
  });

  // Admin Google single-click gate
  document.getElementById('admin-lock-back').addEventListener('click', () => {
    setView('lang');
  });

  const googleLoginBtn = document.getElementById('admin-google-login-btn');
  if (googleLoginBtn) {
    googleLoginBtn.addEventListener('click', connectAdminGoogle);
  }

  // Admin logout & nav
  document.getElementById('admin-logout-btn').addEventListener('click', async () => {
    try {
      if (auth) await signOut(auth);
    } catch (error) {
      console.error('Error en signOut:', error);
    }
    state.authUser = null;
    state.adminUnlocked = false;
    state.adminEmail = '';
    clearAdminAuthError();
    showToast('Sesión de administración cerrada');
    setView('lang');
  });

  document.querySelectorAll('[data-admin-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setView(btn.dataset.adminNav);
    });
  });

  // Admin Add Product Form
  const categorySelect = document.getElementById('product-category');
  const hasHalfCheckbox = document.getElementById('has-half-option');

  hasHalfCheckbox.addEventListener('change', updateAdminPriceFieldsVisibility);
  categorySelect.addEventListener('change', () => {
    hasHalfCheckbox.checked =
      categorySelect.value === 'Bocatas Tortillas' || categorySelect.value === 'Bocatas Otros';
    updateAdminPriceFieldsVisibility();
  });

  document.getElementById('add-product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const categoria = categorySelect.value;
    const tieneMedio = hasHalfCheckbox.checked;
    const nombreEs = document.getElementById('product-name-es').value.trim();
    const nombreEu = document.getElementById('product-name-eu').value.trim();
    const descripcionEs = document.getElementById('product-desc-es').value.trim();
    const descripcionEu = document.getElementById('product-desc-eu').value.trim();

    if (!nombreEs || !nombreEu) {
      showToast('Completa el nombre en ES y EU', true);
      return;
    }

    let precioEntero = 0;
    let precioMedio = 0;
    if (tieneMedio) {
      precioEntero = parseFloat(document.getElementById('product-price-full').value);
      precioMedio = parseFloat(document.getElementById('product-price-half').value);
      if (isNaN(precioEntero) || isNaN(precioMedio) || precioEntero < 0 || precioMedio < 0) {
        showToast('Introduce precios Entero y Medio válidos', true);
        return;
      }
    } else {
      precioEntero = parseFloat(document.getElementById('product-price').value);
      if (isNaN(precioEntero) || precioEntero < 0) {
        showToast('Introduce un precio válido', true);
        return;
      }
    }

    const visibleReduced = state.adminTab === 'reduced';

    const ok = await saveNewProductToFirestore({
      categoria,
      tieneMedio,
      nombreEs,
      nombreEu,
      descripcionEs,
      descripcionEu,
      precioEntero: parseFloat(precioEntero.toFixed(2)),
      precioMedio: parseFloat(precioMedio.toFixed(2)),
      visibleReduced,
    });

    if (ok) {
      e.target.reset();
      hasHalfCheckbox.checked =
        categorySelect.value === 'Bocatas Tortillas' || categorySelect.value === 'Bocatas Otros';
      updateAdminPriceFieldsVisibility();

      // Si el usuario estaba filtrando por otra categoría distinta, mostrar la categoría del producto recién creado
      const categorySelectFilter = document.getElementById('admin-category-select');
      const reducedSelectFilter = document.getElementById('admin-reduced-select');

      if (state.adminFilter !== 'ALL' && state.adminFilter !== categoria) {
        state.adminFilter = categoria;
        if (categorySelectFilter) categorySelectFilter.value = state.adminFilter;
        renderAdminList();
      }
      if (state.adminReducedFilter !== 'ALL' && state.adminReducedFilter !== categoria) {
        state.adminReducedFilter = categoria;
        if (reducedSelectFilter) reducedSelectFilter.value = state.adminReducedFilter;
        renderAdminReducedList();
      }
    }
  });

  // Admin Mode Tabs (Productos y Precios / Carta Reducida)
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setAdminTab(btn.dataset.adminTab);
    });
  });

  const activateAllBtn = document.getElementById('admin-activate-all-btn');
  if (activateAllBtn) {
    activateAllBtn.addEventListener('click', activateAllProductsInFirestore);
  }

  const uncheckAllBtn = document.getElementById('admin-uncheck-all-btn');
  if (uncheckAllBtn) {
    uncheckAllBtn.addEventListener('click', uncheckAllReducedProductsInFirestore);
  }

  // Admin Category Dropdown ("Ir a...")
  const adminCategorySelect = document.getElementById('admin-category-select');
  if (adminCategorySelect) {
    adminCategorySelect.value = state.adminFilter;
    adminCategorySelect.addEventListener('change', () => {
      state.adminFilter = adminCategorySelect.value;
      renderAdminList();
      const listSection = document.getElementById('admin-tab-products');
      if (listSection) {
        const top = listSection.getBoundingClientRect().top + window.scrollY - 110;
        if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    });
  }

  // Admin Carta Reducida Category Dropdown ("Ir a...")
  const adminReducedSelect = document.getElementById('admin-reduced-select');
  if (adminReducedSelect) {
    adminReducedSelect.value = state.adminReducedFilter;
    adminReducedSelect.addEventListener('change', () => {
      state.adminReducedFilter = adminReducedSelect.value;
      renderAdminReducedList();
      const listSection = document.getElementById('admin-tab-reduced');
      if (listSection) {
        const top = listSection.getBoundingClientRect().top + window.scrollY - 110;
        if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      expireOrderIfNeeded();
    }
  });
  window.addEventListener('focus', () => {
    expireOrderIfNeeded();
  });
  setInterval(expireOrderIfNeeded, 60 * 1000);
}

// ----------------------------------------------------------------------------
// PWA Install Shortcut & Offline Connectivity Indicator
// ----------------------------------------------------------------------------
let deferredPwaPrompt = null;

function isPwaStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function syncPwaInstallUI() {
  const installed = isPwaStandalone();
  document.querySelectorAll('[data-pwa-install]').forEach((btn) => {
    btn.classList.toggle('hidden', installed);
  });

  const t = I18N.es;
  const langBtnLabel = document.querySelector('#pwa-install-btn span:last-child');
  if (langBtnLabel) langBtnLabel.textContent = t.pwaInstallBtn;

  const modalTitle = document.getElementById('pwa-modal-title');
  const modalDesc = document.getElementById('pwa-modal-desc');
  const androidSteps = document.getElementById('pwa-guide-android-steps');
  const iosSteps = document.getElementById('pwa-guide-ios-steps');
  const closeBtn = document.getElementById('pwa-modal-close-btn');
  if (modalTitle) modalTitle.textContent = t.pwaModalTitle;
  if (modalDesc) modalDesc.textContent = t.pwaModalDesc;
  if (androidSteps) androidSteps.innerHTML = t.pwaAndroidSteps;
  if (iosSteps) iosSteps.innerHTML = t.pwaIosSteps;
  if (closeBtn) closeBtn.textContent = t.pwaCloseBtn;
}

function openPwaInstallModal() {
  const modal = document.getElementById('pwa-install-modal');
  if (!modal) return;
  syncPwaInstallUI();

  const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  const androidBox = document.getElementById('pwa-guide-android');
  const iosBox = document.getElementById('pwa-guide-ios');
  if (androidBox && iosBox) {
    androidBox.classList.toggle('border-[#DC2626]', !isIOS);
    androidBox.classList.toggle('border-[#2e2e2e]', isIOS);
    iosBox.classList.toggle('border-[#DC2626]', isIOS);
    iosBox.classList.toggle('border-[#2e2e2e]', !isIOS);
  }
  modal.classList.remove('hidden');
}

function closePwaInstallModal() {
  const modal = document.getElementById('pwa-install-modal');
  if (modal) modal.classList.add('hidden');
}

function syncOfflineIndicator() {
  const el = document.getElementById('offline-indicator');
  const textEl = document.getElementById('offline-indicator-text');
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (el) {
    const t = I18N[state.lang] || I18N.es;
    if (textEl) textEl.textContent = t.offlineText;
    el.classList.toggle('hidden', !offline);
    el.classList.toggle('flex', offline);
  }
  if (offline) {
    setAdminSyncState(
      'error',
      'Sin conexión a internet. Los cambios no se sincronizarán hasta recuperar la red.'
    );
  } else if (db && state.syncStatus === 'error') {
    testConnection();
  }
}

function initPwaSupport() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPwaPrompt = e;
    syncPwaInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    deferredPwaPrompt = null;
    syncPwaInstallUI();
    closePwaInstallModal();
    const t = I18N[state.lang] || I18N.es;
    showToast(t.pwaInstalledToast);
  });

  document.querySelectorAll('[data-pwa-install]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (deferredPwaPrompt) {
        try {
          await deferredPwaPrompt.prompt();
          const choice = await deferredPwaPrompt.userChoice;
          if (choice && choice.outcome === 'accepted') {
            deferredPwaPrompt = null;
            syncPwaInstallUI();
            return;
          }
        } catch {
          // Fall back to guided modal
        }
      }
      openPwaInstallModal();
    });
  });

  const modal = document.getElementById('pwa-install-modal');
  const closeX = document.getElementById('pwa-modal-close-x');
  const closeBtn = document.getElementById('pwa-modal-close-btn');
  if (closeX) closeX.addEventListener('click', closePwaInstallModal);
  if (closeBtn) closeBtn.addEventListener('click', closePwaInstallModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closePwaInstallModal();
    });
  }

  window.addEventListener('online', syncOfflineIndicator);
  window.addEventListener('offline', syncOfflineIndicator);

  syncPwaInstallUI();
  syncOfflineIndicator();
}

document.addEventListener('DOMContentLoaded', () => {
  const reviewBtn = document.getElementById('google-review-btn');
  if (reviewBtn && GOOGLE_REVIEW_URL) {
    reviewBtn.href = GOOGLE_REVIEW_URL;
  }
  bindStaticEvents();
  initPwaSupport();
  updateAdminPriceFieldsVisibility();
  updateOrderBar();
  setView('lang');
  initFirebase();
});
