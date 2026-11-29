// ============================================================
//  MARMITAS & NUTRI - APP INDEPENDENTE (v2.0.0)
//  Onboarding de usuário + Plano da Nutri (PDF/Foto/Manual)
//  + Calculadora In Natura + Potes + Lista de Mercado Editável
// ============================================================

import {
  PROFILE_AVATARS,
  COOKING_FACTORS,
  MARMITAS_ITEM_GROUPS,
  SPECIFIC_QUANTITY_ITEMS,
  DEFAULT_HORTIFRUTI_IDS,
  createEmptyMeals,
  createExampleMeals,
  normalizeMealsShape,
  normalizeProfile,
  resolveMeatDaysSplit,
  resolveCarbDaysSplit,
  resolveBreadPlan,
  calculateMarmitasProductionPlan,
  buildAutoMealDescriptions,
  getDailyNutritionSummary,
  calculateMarmitasPlan,
  calculateCustomQuantityConversion,
  getNutritionState,
  parseNutritionDiaryText
} from './nutrition.js';
import { playTaskCompleteSound, playSubtleClick } from './audio.js';
import { extractPdfTextAndPreviews } from './pdf-parser.js';

const STORAGE_KEY = 'MARMITAS_APP_STATE_v2';

const SHOPPING_CATEGORIES = [
  { id: 'carnes', label: '🥩 Carnes & Ovos' },
  { id: 'hortifruti', label: '🥗 Hortifrúti' },
  { id: 'mercado', label: '🛒 Mercado' },
  { id: 'padaria', label: '🥖 Padaria' },
  { id: 'frios', label: '🧀 Frios & Laticínios' },
  { id: 'bebidas', label: '🥤 Bebidas' },
  { id: 'outros', label: '🧼 Outros' }
];

const QUICK_ADD_STAPLES = [
  { name: 'Alho', quantity: '1 cabeça', category: 'hortifruti', icon: '🧄' },
  { name: 'Cebola', quantity: '1 kg', category: 'hortifruti', icon: '🧅' },
  { name: 'Azeite de oliva', quantity: '1 un', category: 'mercado', icon: '🫒' },
  { name: 'Temperos / Sal / Pimenta', quantity: '1 kit', category: 'mercado', icon: '🧂' },
  { name: 'Potes para marmita', quantity: '1 pct', category: 'outros', icon: '📦' },
  { name: 'Café em pó', quantity: '1 pct', category: 'mercado', icon: '☕' }
];

const PERSON_THEMES = [
  { accent: 'var(--brand-forest)', border: 'rgba(22, 163, 74, 0.28)', softBg: 'rgba(22, 163, 74, 0.06)', solid: '#16a34a' },
  { accent: '#0f766e', border: 'rgba(13, 148, 136, 0.28)', softBg: 'rgba(13, 148, 136, 0.06)', solid: '#0d9488' },
  { accent: '#b45309', border: 'rgba(217, 119, 6, 0.3)', softBg: 'rgba(217, 119, 6, 0.06)', solid: '#d97706' },
  { accent: '#6d28d9', border: 'rgba(139, 92, 246, 0.3)', softBg: 'rgba(139, 92, 246, 0.06)', solid: '#7c3aed' }
];

function defaultCalcOpts() {
  return {
    period: 7,
    scope: 'completo',
    calcMode: 'periodo',
    selectedGroups: [...MARMITAS_ITEM_GROUPS],
    meatSplit: { mode: 'padrao' },
    carbSplit: { mode: 'padrao' },
    breadOpt: { mode: 'padrao' },
    selectedHortifruti: [...DEFAULT_HORTIFRUTI_IDS],
    specificItem: 'carne_vermelha',
    specificDirection: 'pronto_para_cru',
    specificGrams: 500
  };
}

function createInitialState() {
  return {
    version: 2,
    onboardingCompleted: false,
    profiles: [],
    activePerson: 'all',
    calcOpts: defaultCalcOpts(),
    prepChecklist: {},
    compras: [],
    settings: { soundEnabled: true },
    updatedAt: null
  };
}

function loadAppState() {
  const base = createInitialState();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      base.onboardingCompleted = Boolean(raw.onboardingCompleted);
      if (Array.isArray(raw.profiles)) {
        base.profiles = raw.profiles.map((p, i) => normalizeProfile(p, i));
      }
      if (typeof raw.activePerson === 'string' && raw.activePerson) {
        base.activePerson = raw.activePerson;
      }
      if (raw.calcOpts && typeof raw.calcOpts === 'object') {
        base.calcOpts = { ...base.calcOpts, ...raw.calcOpts };
      }
      if (raw.prepChecklist && typeof raw.prepChecklist === 'object' && !Array.isArray(raw.prepChecklist)) {
        base.prepChecklist = { ...raw.prepChecklist };
      }
      if (Array.isArray(raw.compras)) {
        base.compras = [...raw.compras];
      }
      if (raw.settings && typeof raw.settings === 'object') {
        base.settings = { ...base.settings, ...raw.settings };
      }
      base.updatedAt = raw.updatedAt || null;
    }
  } catch (e) {}
  return base;
}

function saveAppState(st) {
  st.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch (e) {}
}

let state = loadAppState();
let currentExpandedRaw = {};
let shoppingListFilter = 'all'; // 'all' | 'pending' | 'bought'
let editingCartItemId = null;

// Estado temporário do Onboarding (enquanto onboardingCompleted === false)
let onboardingStep = 1;
let onboardingMultiMode = false;
let onboardingActiveIdx = 0;
let onboardingFeedback = { message: '', type: 'info' };
let onboardingDrafts = [
  {
    id: 'user_1',
    nome: '',
    avatar: '👤',
    sourceName: '',
    sourceType: '',
    rawText: '',
    photo: '',
    pages: [],
    meals: createEmptyMeals('Meu Plano', '👤')
  }
];

// Controle de upload e visualização
let activeUploadTarget = { mode: 'dashboard', profileId: null };
let pendingModalPhotoDataUrl = '';
let pendingModalPages = [];
let currentViewerPages = [];
let currentViewerPageIdx = 0;
let currentViewerZoomed = false;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const borderCol = type === 'error' ? '#b91c1c' : (type === 'success' ? '#15803d' : 'var(--brand-forest)');
  toast.style.cssText = `background: var(--bg-card); color: var(--text-primary); border-left: 4px solid ${borderCol}; padding: 0.7rem 1rem; border-radius: var(--radius-sm); box-shadow: 0 6px 20px rgba(0,0,0,0.14); margin-bottom: 0.5rem; font-size: 0.82rem; font-weight: 700;`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

function getProfileTheme(index) {
  return PERSON_THEMES[index % PERSON_THEMES.length];
}

function getCategoryLabel(catId) {
  return SHOPPING_CATEGORIES.find(c => c.id === catId)?.label || '🛒 Mercado';
}

function makeProfileId(name, existingIds = []) {
  const slug = String(name || 'pessoa')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'pessoa';
  let candidate = slug;
  let counter = 2;
  while (existingIds.includes(candidate)) {
    candidate = `${slug}_${counter++}`;
  }
  return candidate;
}

function updateHeaderUI() {
  const sub = document.getElementById('header-user-subtitle');
  const btnProfile = document.getElementById('btn-header-profile');
  const btnPlan = document.getElementById('btn-header-open-plan');
  const btnCart = document.getElementById('btn-header-open-cart');
  const btnExport = document.getElementById('btn-export-backup');

  if (!state.onboardingCompleted || state.profiles.length === 0) {
    if (sub) sub.textContent = 'Configure sua identificação e plano alimentar para começar';
    if (btnProfile) btnProfile.style.display = 'none';
    if (btnPlan) btnPlan.style.display = 'none';
    if (btnCart) btnCart.style.display = 'none';
    if (btnExport) btnExport.style.display = 'none';
    return;
  }

  const names = state.profiles.map(p => `${p.avatar} ${p.nome}`).join(' & ');
  if (sub) sub.textContent = `${names} • Plano da Nutri, Marmitas & Lista de Mercado`;
  if (btnProfile) {
    btnProfile.style.display = 'inline-flex';
    const first = state.profiles[0];
    btnProfile.textContent = state.profiles.length === 1
      ? `${first.avatar} ${first.nome}`
      : `👥 ${state.profiles.length} Perfis`;
  }
  if (btnPlan) btnPlan.style.display = 'inline-flex';
  if (btnCart) btnCart.style.display = 'inline-flex';
  if (btnExport) btnExport.style.display = 'inline-flex';
}

/**
 * Renderiza a grade editável das 4 refeições usando um prefixo de ID (`onb` ou `nutri`).
 */
function renderMealFieldsEditor(prefix, meals) {
  const m = normalizeMealsShape(meals);
  return `
    <div style="display: flex; flex-direction: column; gap: 0.65rem;">
      <!-- Manhã -->
      <div style="border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.65rem; background: var(--bg-card);">
        <div style="font-size: 0.78rem; font-weight: 800; margin-bottom: 0.35rem;">🌅 Café da Manhã</div>
        <input type="text" id="${prefix}-manha-desc" class="form-control" value="${escapeHtml(m.manha.descricao)}" placeholder="Ex: 1 fruta + 1 pão com 2 ovos e 20g requeijão..." style="margin-bottom: 0.45rem;" />
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(95px, 1fr)); gap: 0.4rem;">
          <div>
            <label class="form-label" for="${prefix}-manha-paes" style="font-size: 0.7rem;">🥖 Pães (un)</label>
            <input type="number" id="${prefix}-manha-paes" class="form-control" min="0" step="1" value="${m.manha.paes}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-manha-frutas" style="font-size: 0.7rem;">🍎 Frutas (un)</label>
            <input type="number" id="${prefix}-manha-frutas" class="form-control" min="0" step="1" value="${m.manha.frutas}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-manha-ovos" style="font-size: 0.7rem;">🥚 Ovos (un)</label>
            <input type="number" id="${prefix}-manha-ovos" class="form-control" min="0" step="1" value="${m.manha.ovos}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-manha-queijo" style="font-size: 0.7rem;">🧀 Queijo (g)</label>
            <input type="number" id="${prefix}-manha-queijo" class="form-control" min="0" step="5" value="${m.manha.queijoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-manha-requeijao" style="font-size: 0.7rem;">🥄 Requeijão (g)</label>
            <input type="number" id="${prefix}-manha-requeijao" class="form-control" min="0" step="5" value="${m.manha.requeijaoG}" />
          </div>
        </div>
      </div>

      <!-- Almoço -->
      <div style="border: 1px solid rgba(22, 163, 74, 0.35); background: rgba(22, 163, 74, 0.03); border-radius: var(--radius-sm); padding: 0.65rem;">
        <div style="font-size: 0.78rem; font-weight: 800; color: var(--brand-forest); margin-bottom: 0.35rem;">🍽️ Almoço (Marmita — Peso Pronto por Pote)</div>
        <input type="text" id="${prefix}-almoco-desc" class="form-control" value="${escapeHtml(m.almoco.descricao)}" placeholder="Ex: 100g arroz + 80g feijão + 130g frango + 80g legumes..." style="margin-bottom: 0.45rem;" />
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 0.4rem;">
          <div>
            <label class="form-label" for="${prefix}-almoco-arroz" style="font-size: 0.7rem;">🍚 Arroz pronto (g)</label>
            <input type="number" id="${prefix}-almoco-arroz" class="form-control" min="0" step="5" value="${m.almoco.arrozProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-almoco-feijao" style="font-size: 0.7rem;">🫘 Feijão pronto (g)</label>
            <input type="number" id="${prefix}-almoco-feijao" class="form-control" min="0" step="5" value="${m.almoco.feijaoProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-almoco-carne" style="font-size: 0.7rem;">🥩 Carne pronta (g)</label>
            <input type="number" id="${prefix}-almoco-carne" class="form-control" min="0" step="5" value="${m.almoco.carneProntaG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-almoco-macarrao" style="font-size: 0.7rem;">🍝 Macarrão (g)</label>
            <input type="number" id="${prefix}-almoco-macarrao" class="form-control" min="0" step="5" value="${m.almoco.macarraoProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-almoco-batata" style="font-size: 0.7rem;">🍠 Batata-Doce (g)</label>
            <input type="number" id="${prefix}-almoco-batata" class="form-control" min="0" step="5" value="${m.almoco.batataDoceProntaG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-almoco-legumes" style="font-size: 0.7rem;">🥕 Legumes (g)</label>
            <input type="number" id="${prefix}-almoco-legumes" class="form-control" min="0" step="5" value="${m.almoco.legumesProntoG}" />
          </div>
        </div>
      </div>

      <!-- Tarde -->
      <div style="border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.65rem; background: var(--bg-card);">
        <div style="font-size: 0.78rem; font-weight: 800; margin-bottom: 0.35rem;">☕ Lanche da Tarde</div>
        <input type="text" id="${prefix}-tarde-desc" class="form-control" value="${escapeHtml(m.tarde.descricao)}" placeholder="Ex: 1 fruta + 30g whey protein ou 1 iogurte proteico..." style="margin-bottom: 0.45rem;" />
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 0.4rem;">
          <div>
            <label class="form-label" for="${prefix}-tarde-frutas" style="font-size: 0.7rem;">🍎 Frutas (un)</label>
            <input type="number" id="${prefix}-tarde-frutas" class="form-control" min="0" step="1" value="${m.tarde.frutas}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-tarde-yopro" style="font-size: 0.7rem;">🥤 Iogurte Prot. (un)</label>
            <input type="number" id="${prefix}-tarde-yopro" class="form-control" min="0" step="1" value="${m.tarde.yopro}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-tarde-whey" style="font-size: 0.7rem;">💪 Whey (g)</label>
            <input type="number" id="${prefix}-tarde-whey" class="form-control" min="0" step="5" value="${m.tarde.wheyG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-tarde-leite" style="font-size: 0.7rem;">🥛 Leite em pó (g)</label>
            <input type="number" id="${prefix}-tarde-leite" class="form-control" min="0" step="5" value="${m.tarde.leiteEmPoG}" />
          </div>
        </div>
      </div>

      <!-- Noite / Jantar -->
      <div style="border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.65rem; background: var(--bg-card);">
        <div style="font-size: 0.78rem; font-weight: 800; margin-bottom: 0.35rem;">🌙 Noite / Jantar (lanche ou marmita)</div>
        <input type="text" id="${prefix}-noite-desc" class="form-control" value="${escapeHtml(m.noite.descricao)}" placeholder="Ex: 1 pão com 140g carne OU 100g arroz + 130g frango..." style="margin-bottom: 0.45rem;" />
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 0.4rem;">
          <div>
            <label class="form-label" for="${prefix}-noite-paes" style="font-size: 0.7rem;">🥖 Pães (un)</label>
            <input type="number" id="${prefix}-noite-paes" class="form-control" min="0" step="1" value="${m.noite.paes}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-carne" style="font-size: 0.7rem;">🥩 Carne pronta (g)</label>
            <input type="number" id="${prefix}-noite-carne" class="form-control" min="0" step="5" value="${m.noite.carneProntaG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-ovos" style="font-size: 0.7rem;">🥚 Ovos (un)</label>
            <input type="number" id="${prefix}-noite-ovos" class="form-control" min="0" step="1" value="${m.noite.ovos}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-arroz" style="font-size: 0.7rem;">🍚 Arroz (g)</label>
            <input type="number" id="${prefix}-noite-arroz" class="form-control" min="0" step="5" value="${m.noite.arrozProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-feijao" style="font-size: 0.7rem;">🫘 Feijão (g)</label>
            <input type="number" id="${prefix}-noite-feijao" class="form-control" min="0" step="5" value="${m.noite.feijaoProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-macarrao" style="font-size: 0.7rem;">🍝 Macarrão (g)</label>
            <input type="number" id="${prefix}-noite-macarrao" class="form-control" min="0" step="5" value="${m.noite.macarraoProntoG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-batata" style="font-size: 0.7rem;">🍠 Batata-Doce (g)</label>
            <input type="number" id="${prefix}-noite-batata" class="form-control" min="0" step="5" value="${m.noite.batataDoceProntaG}" />
          </div>
          <div>
            <label class="form-label" for="${prefix}-noite-legumes" style="font-size: 0.7rem;">🥕 Legumes (g)</label>
            <input type="number" id="${prefix}-noite-legumes" class="form-control" min="0" step="5" value="${m.noite.legumesProntoG}" />
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Lê os campos de refeição a partir do prefixo (`onb` ou `nutri`).
 */
function readMealFieldsFromDOM(prefix, nome = 'Meu Plano', avatar = '👤') {
  const num = (id) => {
    const el = document.getElementById(`${prefix}-${id}`);
    const val = parseFloat(el ? el.value : 0);
    return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
  };
  const str = (id) => {
    const el = document.getElementById(`${prefix}-${id}`);
    return el ? el.value.trim() : '';
  };

  const meals = {
    nome,
    avatar,
    manha: {
      descricao: str('manha-desc'),
      paes: num('manha-paes'),
      frutas: num('manha-frutas'),
      ovos: num('manha-ovos'),
      queijoG: num('manha-queijo'),
      requeijaoG: num('manha-requeijao')
    },
    almoco: {
      descricao: str('almoco-desc'),
      arrozProntoG: num('almoco-arroz'),
      feijaoProntoG: num('almoco-feijao'),
      carneProntaG: num('almoco-carne'),
      macarraoProntoG: num('almoco-macarrao'),
      batataDoceProntaG: num('almoco-batata'),
      legumesProntoG: num('almoco-legumes')
    },
    tarde: {
      descricao: str('tarde-desc'),
      frutas: num('tarde-frutas'),
      yopro: num('tarde-yopro'),
      wheyG: num('tarde-whey'),
      leiteEmPoG: num('tarde-leite')
    },
    noite: {
      descricao: str('noite-desc'),
      paes: num('noite-paes'),
      carneProntaG: num('noite-carne'),
      ovos: num('noite-ovos'),
      arrozProntoG: num('noite-arroz'),
      feijaoProntoG: num('noite-feijao'),
      macarraoProntoG: num('noite-macarrao'),
      batataDoceProntaG: num('noite-batata'),
      legumesProntoG: num('noite-legumes')
    }
  };

  const autoDescs = buildAutoMealDescriptions(meals);
  if (!meals.manha.descricao) meals.manha.descricao = autoDescs.manha;
  if (!meals.almoco.descricao) meals.almoco.descricao = autoDescs.almoco;
  if (!meals.tarde.descricao) meals.tarde.descricao = autoDescs.tarde;
  if (!meals.noite.descricao) meals.noite.descricao = autoDescs.noite;

  return meals;
}

function hasAnyMealQuantity(meals) {
  if (!meals) return false;
  return Boolean(
    meals.manha.paes || meals.manha.frutas || meals.manha.ovos || meals.manha.queijoG || meals.manha.requeijaoG ||
    meals.almoco.arrozProntoG || meals.almoco.feijaoProntoG || meals.almoco.carneProntaG || meals.almoco.macarraoProntoG || meals.almoco.batataDoceProntaG || meals.almoco.legumesProntoG ||
    meals.tarde.frutas || meals.tarde.yopro || meals.tarde.wheyG || meals.tarde.leiteEmPoG ||
    meals.noite.paes || meals.noite.carneProntaG || meals.noite.arrozProntoG || meals.noite.feijaoProntoG || meals.noite.macarraoProntoG || meals.noite.batataDoceProntaG || meals.noite.ovos
  );
}

// ============================================================
//  ONBOARDING (PASSO 1: IDENTIFICAÇÃO • PASSO 2: PLANO ALIMENTAR)
// ============================================================

function syncOnboardingStep1InputsToDrafts() {
  const nameInput = document.getElementById('onb-primary-name');
  if (nameInput && onboardingDrafts[0]) {
    onboardingDrafts[0].nome = nameInput.value.trim();
  }
  onboardingDrafts.slice(1).forEach((d, idx) => {
    const extraInput = document.querySelector(`[data-onb-extra-name="${idx + 1}"]`);
    if (extraInput) d.nome = extraInput.value.trim();
  });
}

function syncOnboardingStep2InputsToDraft() {
  const active = onboardingDrafts[onboardingActiveIdx];
  if (!active) return;
  const rawEl = document.getElementById('onb-raw-text');
  if (rawEl) active.rawText = rawEl.value;
  active.meals = readMealFieldsFromDOM('onb', active.nome || 'Meu Plano', active.avatar || '👤');
}

function renderOnboardingView() {
  const container = document.getElementById('marmitas-main-view');
  const shoppingPanel = document.getElementById('marmitas-shopping-list-panel');
  if (shoppingPanel) shoppingPanel.innerHTML = '';
  if (!container) return;

  updateHeaderUI();

  if (onboardingStep === 1) {
    const primary = onboardingDrafts[0];
    const extraPeople = onboardingDrafts.slice(1);

    container.innerHTML = `
      <div class="onboarding-wrapper">
        <div class="onboarding-steps-bar">
          <span class="onboarding-step-pill active">1. Identificação</span>
          <span style="color: var(--text-muted); font-weight: 700;">→</span>
          <span class="onboarding-step-pill">2. Seu Plano Alimentar</span>
        </div>

        <div class="dash-card" style="padding: 1.35rem; border: 1.5px solid rgba(22, 163, 74, 0.28);">
          <div style="margin-bottom: 1rem;">
            <h2 style="font-size: 1.25rem; font-weight: 800; color: var(--brand-forest); margin: 0 0 0.25rem;">
              👋 Bem-vindo(a) ao Marmitas & Nutri!
            </h2>
            <p style="font-size: 0.84rem; color: var(--text-muted); margin: 0;">
              Em 2 passos rápidos vamos personalizar suas marmitas, o cálculo de compras <em>in natura</em> e a sua lista de mercado.
            </p>
          </div>

          <div class="form-group">
            <label class="form-label" for="onb-primary-name">Como podemos te chamar? *</label>
            <input type="text" id="onb-primary-name" class="form-control" value="${escapeHtml(primary.nome)}" placeholder="Digite seu nome (ex: Ana, Carlos, Mariana...)" autofocus />
          </div>

          <div class="form-group">
            <label class="form-label">Escolha seu ícone</label>
            <div class="avatar-picker-row">
              ${PROFILE_AVATARS.map(av => `
                <button type="button" class="avatar-pick-btn ${primary.avatar === av ? 'active' : ''}" data-onb-avatar="0:${av}">${av}</button>
              `).join('')}
            </div>
          </div>

          <div style="border-top: 1px solid var(--border-subtle); padding-top: 0.9rem; margin-top: 0.9rem;">
            <div style="font-size: 0.84rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.45rem;">
              Quantas pessoas vão usar este planejamento?
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 0.5rem; margin-bottom: 0.75rem;">
              <button type="button" class="btn ${!onboardingMultiMode ? 'btn-primary' : 'btn-secondary'}" data-onb-mode="single" style="justify-content: center; font-weight: 800;">
                👤 Só para mim
              </button>
              <button type="button" class="btn ${onboardingMultiMode ? 'btn-primary' : 'btn-secondary'}" data-onb-mode="multi" style="justify-content: center; font-weight: 800;">
                👥 2 ou mais pessoas (casal/família)
              </button>
            </div>

            ${onboardingMultiMode ? `
              <div style="background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.75rem; display: flex; flex-direction: column; gap: 0.6rem;">
                <div style="font-size: 0.78rem; font-weight: 800; color: var(--brand-forest);">Pessoas adicionais no planejamento:</div>
                ${extraPeople.map((ep, i) => {
                  const realIdx = i + 1;
                  return `
                    <div style="display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; background: var(--bg-card); border: 1px solid var(--border-subtle); padding: 0.5rem; border-radius: var(--radius-sm);">
                      <span style="font-size: 1.25rem;">${ep.avatar}</span>
                      <input type="text" class="form-control" data-onb-extra-name="${realIdx}" value="${escapeHtml(ep.nome)}" placeholder="Nome da ${realIdx + 1}ª pessoa..." style="flex: 1; min-width: 160px;" />
                      <div style="display: flex; gap: 0.25rem;">
                        ${['👩‍💼', '👨‍💻', '🥗', '💪'].map(av => `
                          <button type="button" class="btn btn-xs ${ep.avatar === av ? 'btn-primary' : 'btn-secondary'}" data-onb-avatar="${realIdx}:${av}" style="padding: 0.2rem 0.4rem;">${av}</button>
                        `).join('')}
                      </div>
                      ${extraPeople.length > 1 ? `
                        <button type="button" class="btn btn-xs btn-secondary" data-onb-remove-person="${realIdx}" style="color: #b91c1c;" title="Remover">✕</button>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
                <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-add-person" style="align-self: flex-start; font-weight: 800;">
                  ➕ Adicionar outra pessoa
                </button>
              </div>
            ` : ''}
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-top: 1.15rem;">
            <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-restore-backup">
              📂 Restaurar backup (.json)
            </button>
            <button type="button" class="btn btn-primary" id="btn-onb-next-step" style="font-weight: 800; padding: 0.7rem 1.3rem;">
              Continuar para meu Plano Alimentar →
            </button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  // Passo 2: Inserir Plano Alimentar (PDF, Foto ou Manual)
  const activeDraft = onboardingDrafts[onboardingActiveIdx] || onboardingDrafts[0];
  const isPdf = activeDraft.sourceType === 'pdf' || /\.pdf$/i.test(activeDraft.sourceName || '');
  const fbColor = onboardingFeedback.type === 'error' ? '#b91c1c' : (onboardingFeedback.type === 'success' ? '#15803d' : '#0f766e');

  container.innerHTML = `
    <div class="onboarding-wrapper">
      <div class="onboarding-steps-bar">
        <button type="button" class="onboarding-step-pill done" id="btn-onb-back-pill" style="cursor: pointer;">✓ 1. Identificação</button>
        <span style="color: var(--text-muted); font-weight: 700;">→</span>
        <span class="onboarding-step-pill active">2. Plano Alimentar da Nutri</span>
      </div>

      <div class="dash-card" style="padding: 1.25rem; border: 1.5px solid rgba(22, 163, 74, 0.28);">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 0.85rem;">
          <div>
            <h2 style="font-size: 1.18rem; font-weight: 800; color: var(--brand-forest); margin: 0 0 0.2rem;">
              📋 Insira o Plano Alimentar${onboardingDrafts.length > 1 ? ` — ${activeDraft.avatar} ${escapeHtml(activeDraft.nome || 'Pessoa')}` : ''}
            </h2>
            <p style="font-size: 0.8rem; color: var(--text-muted); margin: 0;">
              Envie o <strong>PDF</strong> ou uma <strong>foto/print</strong> da dieta da nutricionista para reconhecimento automático, ou preencha <strong>manualmente</strong> abaixo.
            </p>
          </div>
          <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-fill-example" style="font-weight: 700;">
            ✨ Usar plano exemplo
          </button>
        </div>

        ${onboardingDrafts.length > 1 ? `
          <div style="display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.85rem;">
            ${onboardingDrafts.map((d, idx) => `
              <button type="button" class="btn btn-xs ${idx === onboardingActiveIdx ? 'btn-primary' : 'btn-secondary'}" data-onb-switch-idx="${idx}" style="font-weight: 800;">
                ${d.avatar} ${escapeHtml(d.nome || `Pessoa ${idx + 1}`)} ${hasAnyMealQuantity(d.meals) ? '✓' : ''}
              </button>
            `).join('')}
          </div>
        ` : ''}

        <!-- Zona de Upload PDF / Foto / Texto -->
        <div data-onb-dropzone="true" style="background: rgba(22, 163, 74, 0.06); border: 1.5px dashed rgba(22, 163, 74, 0.4); border-radius: var(--radius-md); padding: 0.9rem; margin-bottom: 0.9rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.6rem;">
            <div>
              <div style="font-size: 0.86rem; font-weight: 800; color: var(--brand-forest);">📤 Enviar PDF, Foto ou Colar Texto</div>
              <div style="font-size: 0.72rem; color: var(--text-muted);">Arraste um arquivo aqui ou escolha uma opção ao lado</div>
            </div>
            <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
              <button type="button" class="btn btn-primary btn-xs" data-onb-pick="pdf" style="font-weight: 800;">📄 Enviar PDF</button>
              <button type="button" class="btn btn-secondary btn-xs" data-onb-pick="gallery" style="font-weight: 700;">🖼️ Foto / Print</button>
              <button type="button" class="btn btn-secondary btn-xs" data-onb-pick="camera" style="font-weight: 700;">📸 Câmera</button>
            </div>
          </div>

          ${activeDraft.photo ? `
            <div style="display: flex; align-items: center; gap: 0.65rem; background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.5rem; margin-bottom: 0.6rem;">
              <img src="${activeDraft.photo}" alt="Preview do plano" style="width: 56px; height: 56px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid rgba(22, 163, 74, 0.3);" />
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 0.76rem; font-weight: 800; color: var(--brand-forest); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  ${isPdf ? '📄 PDF anexado' : '🖼️ Imagem anexada'}${activeDraft.sourceName ? `: ${escapeHtml(activeDraft.sourceName)}` : ''}
                </div>
                <div style="display: flex; gap: 0.35rem; margin-top: 0.3rem;">
                  <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-view-photo" style="font-weight: 700;">🔍 Ampliar</button>
                  <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-remove-photo" style="color: #b91c1c; font-weight: 700;">🗑️ Remover</button>
                </div>
              </div>
            </div>
          ` : ''}

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; margin-bottom: 0.3rem; flex-wrap: wrap;">
            <label for="onb-raw-text" style="font-size: 0.74rem; font-weight: 700; color: var(--text-secondary);">Texto reconhecido ou colado do seu plano:</label>
            <button type="button" class="btn btn-xs btn-secondary" id="btn-onb-parse-text" style="font-weight: 700;">
              🔍 Reconhecer Alimentos e Gramas
            </button>
          </div>
          <textarea id="onb-raw-text" class="form-control" rows="3" placeholder="Você também pode colar aqui o texto do seu plano alimentar (Café da manhã, Almoço, Tarde, Jantar) e clicar em Reconhecer...">${escapeHtml(activeDraft.rawText)}</textarea>
          <div id="onb-parse-feedback" role="status" aria-live="polite" style="font-size: 0.75rem; font-weight: 700; margin-top: 0.35rem; color: ${fbColor};">${escapeHtml(onboardingFeedback.message)}</div>
        </div>

        <div style="font-size: 0.84rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.5rem;">
          ✍️ Confira ou preencha manualmente suas refeições:
        </div>

        ${renderMealFieldsEditor('onb', activeDraft.meals)}

        <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-top: 1.1rem; padding-top: 0.85rem; border-top: 1px solid var(--border-subtle);">
          <button type="button" class="btn btn-secondary" id="btn-onb-back-step">← Voltar</button>
          <button type="button" class="btn btn-primary" id="btn-onb-finish" style="font-weight: 800; padding: 0.72rem 1.35rem; background: linear-gradient(135deg, #15803d, #166534);">
            ✅ Montar Minhas Marmitas & Lista
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
//  DASHBOARD PRINCIPAL
// ============================================================

function renderNutritionPlanUploadSection(profiles, activePersonFilter) {
  const visible = (activePersonFilter === 'all' || !activePersonFilter)
    ? profiles
    : profiles.filter(p => p.id === activePersonFilter);

  return `
    <div id="nutrition-plan-upload-section" class="dash-card" style="padding: 1rem; border: 1.5px solid rgba(22, 163, 74, 0.32); background: linear-gradient(180deg, rgba(22, 163, 74, 0.04), var(--bg-card)); margin-bottom: 1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div>
          <h3 style="font-size: 1rem; font-weight: 800; color: var(--brand-forest); margin: 0; display: flex; align-items: center; gap: 0.4rem;">
            <span>📄🖼️</span> Plano Alimentar da Nutricionista (PDF, Foto ou Manual)
          </h3>
          <p style="font-size: 0.74rem; color: var(--text-muted); margin: 0.12rem 0 0;">
            Atualize seu plano a qualquer momento enviando um novo <strong>PDF</strong>, <strong>foto/print</strong> ou editando manualmente.
          </p>
        </div>
        <span style="font-size: 0.68rem; font-weight: 800; color: var(--brand-forest); background: rgba(22, 163, 74, 0.12); padding: 0.2rem 0.55rem; border-radius: var(--radius-full);">
          ✨ PDF, Print, Câmera, OCR & Manual
        </span>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(285px, 1fr)); gap: 0.75rem;">
        ${visible.map((pd, idx) => {
          const theme = getProfileTheme(profiles.findIndex(pr => pr.id === pd.id));
          const pagesCount = Array.isArray(pd.pages) ? pd.pages.length : (pd.photo ? 1 : 0);
          const isPdf = pd.sourceType === 'pdf' || /\.pdf$/i.test(pd.sourceName || '');
          const typeLabel = isPdf
            ? `📄 PDF${pagesCount > 1 ? ` (${pagesCount} págs)` : ''}`
            : (pd.photo ? '🖼️ Foto/Imagem' : (pd.hasPlan ? '✍️ Manual' : '📋 Vazio'));
          const updatedDate = pd.updatedAt
            ? new Date(pd.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
            : '';

          return `
            <div data-plan-dropzone="${pd.id}" style="background: var(--bg-card); border: 1.5px dashed ${theme.border}; border-radius: var(--radius-md); padding: 0.8rem; display: flex; flex-direction: column; gap: 0.6rem; transition: all 0.15s ease;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
                <div style="display: flex; align-items: center; gap: 0.4rem;">
                  <span style="font-size: 1.25rem;">${pd.avatar}</span>
                  <div>
                    <strong style="font-size: 0.9rem; color: ${theme.accent};">Plano de ${escapeHtml(pd.nome)}</strong>
                    <div style="font-size: 0.68rem; color: var(--text-muted);">
                      ${pd.hasPlan
                        ? `${escapeHtml(pd.sourceName || 'Plano salvo')}${updatedDate ? ` • ${updatedDate}` : ''}`
                        : 'Nenhum plano inserido ainda'}
                    </div>
                  </div>
                </div>
                <span style="font-size: 0.68rem; font-weight: 800; color: ${theme.accent}; background: ${theme.softBg}; padding: 0.16rem 0.5rem; border-radius: var(--radius-full);">
                  ${typeLabel}
                </span>
              </div>

              ${pd.photo ? `
                <div style="display: flex; align-items: center; gap: 0.65rem; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.5rem;">
                  <img src="${pd.photo}" alt="Preview do plano de ${escapeHtml(pd.nome)}" data-marmitas-view-photo="${pd.id}" style="width: 58px; height: 58px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid ${theme.border}; cursor: pointer; flex-shrink: 0;" title="Toque para abrir em tela cheia" />
                  <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 0.76rem; font-weight: 800; color: ${theme.accent}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${isPdf ? '📄 PDF do Plano Anexado' : '🖼️ Imagem do Plano Anexada'}
                    </div>
                    <div style="font-size: 0.68rem; color: var(--text-muted); margin-bottom: 0.3rem;">
                      ${pagesCount > 1 ? `${pagesCount} páginas • ` : ''}Toque para ampliar ou editar gramas
                    </div>
                    <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                      <button type="button" class="btn btn-xs btn-primary" data-marmitas-view-photo="${pd.id}" style="font-size: 0.68rem; padding: 0.16rem 0.5rem; font-weight: 800;">
                        👁️ Abrir (${isPdf ? 'PDF' : 'Foto'})
                      </button>
                      <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${pd.id}" style="font-size: 0.68rem; padding: 0.16rem 0.5rem; font-weight: 700;">
                        📝 Revisar Gramas
                      </button>
                    </div>
                  </div>
                </div>
              ` : `
                <div data-pick-upload="any:${pd.id}" style="background: ${theme.softBg}; border: 1px dashed ${theme.border}; border-radius: var(--radius-sm); padding: 0.6rem; text-align: center; cursor: pointer;">
                  <div style="font-size: 0.76rem; font-weight: 800; color: ${theme.accent};">📤 Toque ou arraste o PDF ou Foto do plano</div>
                  <div style="font-size: 0.67rem; color: var(--text-muted); margin-top: 0.1rem;">Aceita .PDF, foto da câmera ou imagem da galeria</div>
                </div>
              `}

              <div style="display: flex; gap: 0.32rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs btn-primary" data-pick-upload="any:${pd.id}" style="font-weight: 800; flex: 1; justify-content: center;">
                  📤 Subir PDF / Foto
                </button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-upload="pdf:${pd.id}" style="font-weight: 700;">📄 PDF</button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-upload="gallery:${pd.id}" style="font-weight: 700;">🖼️ Foto</button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-upload="camera:${pd.id}" style="font-weight: 700;">📸 Câmera</button>
                <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${pd.id}" style="font-weight: 700;">✍️ Manual</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderPersonDiaryCard(pd, theme) {
  const m = pd.meals;
  const isRawOpen = !!currentExpandedRaw[pd.id];
  const isQuickEditOpen = !!currentExpandedRaw[`quickEdit_${pd.id}`];
  const updatedDate = pd.updatedAt
    ? new Date(pd.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null;

  const badgeText = pd.hasPlan
    ? `✅ ${pd.sourceName ? escapeHtml(pd.sourceName) : 'Personalizado'}${updatedDate ? ` (${updatedDate})` : ''}`
    : '📋 Sem plano preenchido';

  const pagesCount = Array.isArray(pd.pages) ? pd.pages.length : (pd.photo ? 1 : 0);
  const isPdf = pd.sourceType === 'pdf' || /\.pdf$/i.test(pd.sourceName || '');

  return `
    <div data-plan-dropzone="${pd.id}" style="background: var(--bg-card); border: 1px solid ${theme.border}; border-radius: var(--radius-md); padding: 0.85rem; box-shadow: 0 1px 3px rgba(0,0,0,0.03); display: flex; flex-direction: column; gap: 0.65rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.45rem;">
        <div style="display: flex; align-items: center; gap: 0.4rem;">
          <span style="font-size: 1.25rem;">${pd.avatar}</span>
          <strong style="color: ${theme.accent}; font-size: 0.95rem;">Diário — ${escapeHtml(pd.nome)}</strong>
        </div>
        <span style="font-size: 0.68rem; font-weight: 700; color: ${theme.accent}; background: ${theme.softBg}; padding: 0.18rem 0.5rem; border-radius: var(--radius-full);">
          ${badgeText}
        </span>
      </div>

      <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
        <button type="button" class="btn btn-xs ${isQuickEditOpen ? 'btn-primary' : 'btn-secondary'}" data-marmitas-quick-edit="${pd.id}" style="font-weight: 800; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          ⚡ ${isQuickEditOpen ? 'Fechar Edição' : 'Editar Gramas / Substituir'}
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${pd.id}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📝 Editar Completo / Colar Texto
        </button>
        ${pd.photo ? `
          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-view-photo="${pd.id}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
            👁️ Ver ${isPdf ? 'PDF' : 'Foto'} (${pagesCount})
          </button>
        ` : ''}
        ${pd.rawText ? `
          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-toggle-raw="${pd.id}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
            ${isRawOpen ? '🙈 Ocultar Texto' : '👁️ Ver Texto'}
          </button>
        ` : ''}
      </div>

      <div style="display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.78rem;">
        <div><strong>🌅 Manhã:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.manha.descricao || 'Não informado')}</span></div>
        <div style="background: ${theme.softBg}; padding: 0.35rem 0.5rem; border-radius: var(--radius-sm); border-left: 2px solid ${theme.solid};">
          <strong>🍽️ Almoço (Marmita):</strong> <span style="color: ${theme.accent}; font-weight: 600;">${escapeHtml(m.almoco.descricao || 'Não informado')}</span>
        </div>
        <div><strong>☕ Tarde:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.tarde.descricao || 'Não informado')}</span></div>
        <div><strong>🌙 Noite:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.noite.descricao || 'Não informado')}</span></div>
      </div>

      ${isQuickEditOpen ? `
        <div data-quick-edit-box="${pd.id}" style="background: var(--bg-surface); border: 1px solid ${theme.border}; border-radius: var(--radius-sm); padding: 0.7rem; display: flex; flex-direction: column; gap: 0.55rem;">
          <div style="font-size: 0.74rem; font-weight: 800; color: ${theme.accent};">
            ⚡ Edição Rápida (${escapeHtml(pd.nome)}) — Altere gramas ou substitua alimentos
          </div>
          <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${pd.id}:trocar_macarrao" style="font-size: 0.68rem; font-weight: 700;">🍝 Trocar Arroz p/ Macarrão</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${pd.id}:trocar_batata" style="font-size: 0.68rem; font-weight: 700;">🍠 Trocar p/ Batata-Doce</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${pd.id}:manha_ovos" style="font-size: 0.68rem; font-weight: 700;">🥚 Manhã c/ 2 Ovos</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${pd.id}:manha_queijo" style="font-size: 0.68rem; font-weight: 700;">🧀 Manhã c/ Queijo (40g)</button>
          </div>
          <div style="background: var(--bg-card); padding: 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);">
            <div style="font-size: 0.7rem; font-weight: 800; color: var(--brand-forest); margin-bottom: 0.35rem;">🍽️ Almoço (Peso Pronto por Pote)</div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr)); gap: 0.4rem;">
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🍚 Arroz (g)
                <input type="number" class="form-control" data-quick-field="almoco.arrozProntoG" min="0" max="1500" step="5" value="${m.almoco.arrozProntoG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🫘 Feijão (g)
                <input type="number" class="form-control" data-quick-field="almoco.feijaoProntoG" min="0" max="1500" step="5" value="${m.almoco.feijaoProntoG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🥩 Carne/Frango (g)
                <input type="number" class="form-control" data-quick-field="almoco.carneProntaG" min="0" max="1500" step="5" value="${m.almoco.carneProntaG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🍝 Macarrão (g)
                <input type="number" class="form-control" data-quick-field="almoco.macarraoProntoG" min="0" max="1500" step="5" value="${m.almoco.macarraoProntoG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🍠 Batata-Doce (g)
                <input type="number" class="form-control" data-quick-field="almoco.batataDoceProntaG" min="0" max="1500" step="5" value="${m.almoco.batataDoceProntaG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
              <label style="font-size: 0.68rem; font-weight: 700; color: var(--text-secondary);">🥕 Legumes (g)
                <input type="number" class="form-control" data-quick-field="almoco.legumesProntoG" min="0" max="1500" step="5" value="${m.almoco.legumesProntoG || 0}" style="padding: 0.25rem 0.4rem; font-weight: 800;" />
              </label>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.45rem;">
            <div style="background: var(--bg-card); padding: 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);">
              <div style="font-size: 0.7rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.35rem;">🌅 Café da Manhã</div>
              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.35rem;">
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥖 Pães
                  <input type="number" class="form-control" data-quick-field="manha.paes" min="0" max="20" value="${m.manha.paes || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🍎 Frutas
                  <input type="number" class="form-control" data-quick-field="manha.frutas" min="0" max="20" value="${m.manha.frutas || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥚 Ovos
                  <input type="number" class="form-control" data-quick-field="manha.ovos" min="0" max="20" value="${m.manha.ovos || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🧀 Queijo (g)
                  <input type="number" class="form-control" data-quick-field="manha.queijoG" min="0" max="500" step="5" value="${m.manha.queijoG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥄 Requeijão (g)
                  <input type="number" class="form-control" data-quick-field="manha.requeijaoG" min="0" max="500" step="5" value="${m.manha.requeijaoG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
              </div>
            </div>

            <div style="background: var(--bg-card); padding: 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);">
              <div style="font-size: 0.7rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.35rem;">☕ Tarde & 🌙 Noite</div>
              <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.35rem;">
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🍎 Fruta Tarde
                  <input type="number" class="form-control" data-quick-field="tarde.frutas" min="0" max="20" value="${m.tarde.frutas || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥤 Iogurte Prot.
                  <input type="number" class="form-control" data-quick-field="tarde.yopro" min="0" max="20" value="${m.tarde.yopro || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">💪 Whey (g)
                  <input type="number" class="form-control" data-quick-field="tarde.wheyG" min="0" max="500" step="5" value="${m.tarde.wheyG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥛 Leite Pó (g)
                  <input type="number" class="form-control" data-quick-field="tarde.leiteEmPoG" min="0" max="500" step="5" value="${m.tarde.leiteEmPoG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥖 Pão Noite
                  <input type="number" class="form-control" data-quick-field="noite.paes" min="0" max="20" value="${m.noite.paes || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥩 Carne Noite (g)
                  <input type="number" class="form-control" data-quick-field="noite.carneProntaG" min="0" max="1500" step="5" value="${m.noite.carneProntaG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🍚 Arroz Noite (g)
                  <input type="number" class="form-control" data-quick-field="noite.arrozProntoG" min="0" max="1500" step="5" value="${m.noite.arrozProntoG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🫘 Feijão Noite (g)
                  <input type="number" class="form-control" data-quick-field="noite.feijaoProntoG" min="0" max="1500" step="5" value="${m.noite.feijaoProntoG || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥚 Ovos Noite
                  <input type="number" class="form-control" data-quick-field="noite.ovos" min="0" max="20" value="${m.noite.ovos || 0}" style="padding: 0.2rem 0.35rem; font-weight: 800;" />
                </label>
              </div>
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 0.4rem;">
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-edit="${pd.id}">Cancelar</button>
            <button type="button" class="btn btn-xs btn-primary" data-marmitas-quick-save="${pd.id}" style="font-weight: 800; padding: 0.3rem 0.75rem;">
              💾 Salvar Cardápio
            </button>
          </div>
        </div>
      ` : ''}

      ${(isRawOpen && pd.rawText) ? `
        <div style="background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.65rem; max-height: 220px; overflow-y: auto;">
          <div style="font-size: 0.7rem; font-weight: 700; color: var(--text-muted); margin-bottom: 0.35rem;">Texto importado (${escapeHtml(pd.nome)}):</div>
          <pre style="margin: 0; white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 0.74rem; color: var(--text-secondary); line-height: 1.4;">${escapeHtml(pd.rawText)}</pre>
        </div>
      ` : ''}
    </div>
  `;
}

export function renderMarmitasTab() {
  if (!state.onboardingCompleted || !Array.isArray(state.profiles) || state.profiles.length === 0) {
    renderOnboardingView();
    return;
  }

  updateHeaderUI();

  const container = document.getElementById('marmitas-main-view');
  if (!container) return;

  const nutritionState = getNutritionState(state);
  const profiles = nutritionState.profiles;
  const activePerson = (state.activePerson === 'all' || nutritionState.byId[state.activePerson])
    ? state.activePerson
    : 'all';
  state.activePerson = activePerson;

  const calcOpts = state.calcOpts || defaultCalcOpts();
  const safePeriod = Math.max(1, Math.min(365, Math.round(Number(calcOpts.period) || 7)));
  const scope = calcOpts.scope || 'completo';
  const calcMode = calcOpts.calcMode === 'especifico' ? 'especifico' : 'periodo';
  const selectedGroups = Array.isArray(calcOpts.selectedGroups) ? calcOpts.selectedGroups : MARMITAS_ITEM_GROUPS;
  const selectedSet = new Set(selectedGroups);

  const rawSpecItem = calcOpts.specificItem === 'carne' ? 'carne_vermelha' : calcOpts.specificItem;
  const specificItem = SPECIFIC_QUANTITY_ITEMS.includes(rawSpecItem) ? rawSpecItem : 'carne_vermelha';
  const specificDirection = calcOpts.specificDirection === 'cru_para_pronto' ? 'cru_para_pronto' : 'pronto_para_cru';
  const specificGrams = Math.max(1, Math.round(Number(calcOpts.specificGrams) || 500));

  const meatSplitOpt = calcOpts.meatSplit || { mode: 'padrao' };
  const carbSplitOpt = calcOpts.carbSplit || { mode: 'padrao' };
  const breadOpt = calcOpts.breadOpt || { mode: 'padrao' };
  const selectedHortifruti = Array.isArray(calcOpts.selectedHortifruti) ? calcOpts.selectedHortifruti : DEFAULT_HORTIFRUTI_IDS;

  const plan = calculateMarmitasPlan(safePeriod, scope, profiles, COOKING_FACTORS, activePerson, selectedGroups, meatSplitOpt, selectedHortifruti, carbSplitOpt, breadOpt);
  const daily = getDailyNutritionSummary(profiles, COOKING_FACTORS, activePerson);
  const prodPlan = calculateMarmitasProductionPlan({
    dias: safePeriod,
    meals: profiles,
    factors: COOKING_FACTORS,
    meatSplit: meatSplitOpt,
    carbSplit: carbSplitOpt,
    person: activePerson,
    escopo: scope
  });
  const specificResult = calculateCustomQuantityConversion({
    item: specificItem,
    mode: specificDirection,
    grams: specificGrams,
    meals: profiles,
    factors: COOKING_FACTORS,
    person: activePerson
  });

  const activeProfileObj = activePerson !== 'all' ? nutritionState.byId[activePerson] : null;
  const personScopeLabel = activeProfileObj
    ? activeProfileObj.nome
    : (profiles.length === 1 ? profiles[0].nome : `Todos (${profiles.length} pessoas)`);

  const isAllSelected = MARMITAS_ITEM_GROUPS.every(g => selectedSet.has(g));
  const isOnlyCarne = selectedSet.size === 1 && selectedSet.has('carne');
  const isOnlyArroz = selectedSet.size === 1 && selectedSet.has('arroz');
  const isOnlyFeijao = selectedSet.size === 1 && selectedSet.has('feijao');
  const isMarmitaTrio = selectedSet.size === 3 && selectedSet.has('carne') && selectedSet.has('arroz') && selectedSet.has('feijao');

  const cardStateCls = (groupKey) => (selectedSet.has(groupKey) ? 'is-selected' : 'is-muted');
  const cardCheckLabel = (groupKey) => (selectedSet.has(groupKey) ? '✓ Incluído' : '+ Incluir');

  const mb = plan.meatBreakdown || resolveMeatDaysSplit(safePeriod, meatSplitOpt);
  const cb = plan.carbBreakdown || resolveCarbDaysSplit(safePeriod, carbSplitOpt);
  const bb = plan.breadBreakdown || resolveBreadPlan(safePeriod, profiles, activePerson, breadOpt, scope);
  const hortiItems = Array.isArray(plan.hortifrutiItems) ? plan.hortifrutiItems : [];
  const hortiSaladas = hortiItems.filter(i => i.section === 'saladas');
  const hortiLegumes = hortiItems.filter(i => i.section === 'legumes');
  const hortiFrutas = hortiItems.filter(i => i.section === 'frutas');
  const selectedHortiCount = hortiItems.filter(i => i.selected).length;

  const prepChecks = nutritionState.prepChecklist || {};
  const prepDoneCount = prodPlan.checklistSteps.filter(st => !!prepChecks[st.id]).length;
  const prepTotalCount = prodPlan.checklistSteps.length;
  const prepPct = prepTotalCount > 0 ? Math.round((prepDoneCount / prepTotalCount) * 100) : 0;

  const visibleProfiles = activePerson === 'all' ? profiles : profiles.filter(p => p.id === activePerson);

  container.innerHTML = `
    <div class="dash-card" style="background: linear-gradient(135deg, rgba(22, 163, 74, 0.08), rgba(13, 148, 136, 0.08)); border: 1px solid rgba(22, 163, 74, 0.25); margin-bottom: 1rem; padding: 1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.6rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span style="font-size: 1.8rem; line-height: 1;">🍱</span>
          <div>
            <h2 style="font-size: 1.15rem; font-weight: 800; color: var(--brand-forest); margin: 0;">Cardápio & Marmitas — ${escapeHtml(personScopeLabel)}</h2>
            <p style="font-size: 0.76rem; color: var(--text-muted); margin: 0;">
              Planeje compras <strong>in natura</strong>, divida carnes e carboidratos, monte seus potes na balança e personalize a lista de mercado.
            </p>
          </div>
        </div>
        <span style="font-size: 0.7rem; font-weight: 700; color: #15803d; background: rgba(22, 163, 74, 0.12); padding: 0.2rem 0.55rem; border-radius: var(--radius-full); white-space: nowrap;">
          🥩 Bov x1.67 • 🍗 Frango x1.39 • 🐷 Suína x1.47 • 🍚 Arroz /2.2 • 🍝 Macarrão /2.5 • 🍠 Batata 0.90x • 🫘 Feijão /2.6
        </span>
      </div>

      <div style="display: flex; gap: 0.4rem; margin-top: 0.65rem; flex-wrap: wrap; align-items: center;">
        ${profiles.length > 1 ? `
          <button type="button" class="btn btn-xs ${activePerson === 'all' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-person="all" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
            👥 Todos Consolidado (${profiles.length})
          </button>
          ${profiles.map(p => `
            <button type="button" class="btn btn-xs ${activePerson === p.id ? 'btn-primary' : 'btn-secondary'}" data-marmitas-person="${p.id}" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
              ${p.avatar} ${escapeHtml(p.nome)}
            </button>
          `).join('')}
        ` : `
          <span style="font-size: 0.76rem; font-weight: 800; color: var(--brand-forest); background: rgba(255,255,255,0.8); padding: 0.25rem 0.65rem; border-radius: var(--radius-full); border: 1px solid rgba(22, 163, 74, 0.25);">
            ${profiles[0].avatar} Planejamento de ${escapeHtml(profiles[0].nome)}
          </span>
        `}
        <button type="button" class="btn btn-xs btn-secondary" id="btn-open-profile-manager" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
          ➕ Gerenciar Pessoas
        </button>
      </div>

      <div class="marmitas-daily-kpi-strip" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 0.45rem; margin-top: 0.75rem;">
        <div style="background: rgba(255,255,255,0.75); border: 1px solid rgba(22, 163, 74, 0.2); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem;">
          <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-muted);">🍽️ Almoço Pronto / Dia (${escapeHtml(personScopeLabel)})</div>
          <div style="font-size: 0.78rem; font-weight: 800; color: var(--brand-forest);">
            ${daily.prontoDiario.arrozAlmocoProntoG}g arroz • ${daily.prontoDiario.feijaoAlmocoProntoG}g feijão • ${daily.prontoDiario.carneAlmocoProntaG}g carne
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.75); border: 1px solid rgba(22, 163, 74, 0.2); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem;">
          <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-muted);">🌙 Jantar & Pães / Dia</div>
          <div style="font-size: 0.78rem; font-weight: 800; color: var(--text-primary);">
            ${daily.prontoDiario.carneNoiteProntaG}g carne noite${daily.prontoDiario.arrozNoiteProntoG > 0 ? ` • ${daily.prontoDiario.arrozNoiteProntoG}g arroz` : ''} • ${daily.prontoDiario.paesTotal} pães/dia
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.75); border: 1px solid rgba(22, 163, 74, 0.2); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem;">
          <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-muted);">🌾 Total In Natura / Dia</div>
          <div style="font-size: 0.78rem; font-weight: 800; color: #b91c1c;">
            ${daily.inNaturaDiario.carneTotalCruaG}g carne crua • ${daily.inNaturaDiario.arrozCruG}g arroz • ${daily.inNaturaDiario.feijaoCruG}g feijão
          </div>
        </div>
      </div>
    </div>

    ${renderNutritionPlanUploadSection(profiles, activePerson)}

    <!-- Calculadora In Natura -->
    <div class="dash-card" style="padding: 1rem; border: 1px solid var(--border-subtle); margin-bottom: 1rem;">
      <div class="marmitas-calc-header">
        <h3 class="marmitas-calc-title"><span>⚖️</span> Calculadora In Natura (${escapeHtml(personScopeLabel)})</h3>
      </div>

      <div class="marmitas-mode-switch">
        <button type="button" class="btn btn-xs ${calcMode === 'periodo' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-calc-mode="periodo" style="justify-content: center; font-weight: 700;">
          📅 Por Período (Dias)
        </button>
        <button type="button" class="btn btn-xs ${calcMode === 'especifico' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-calc-mode="especifico" style="justify-content: center; font-weight: 700;">
          🔢 Quantidade Específica
        </button>
      </div>

      ${calcMode === 'periodo' ? `
        <div class="marmitas-period-bar">
          <div class="marmitas-period-presets">
            <button type="button" class="btn btn-xs ${safePeriod === 7 ? 'btn-primary' : 'btn-secondary'}" data-marmitas-period="7" style="font-weight: 700;">7 dias</button>
            <button type="button" class="btn btn-xs ${safePeriod === 15 ? 'btn-primary' : 'btn-secondary'}" data-marmitas-period="15" style="font-weight: 700;">15 dias</button>
            <button type="button" class="btn btn-xs ${safePeriod === 30 ? 'btn-primary' : 'btn-secondary'}" data-marmitas-period="30" style="font-weight: 700;">30 dias</button>
          </div>
          <div class="marmitas-custom-days">
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-days-step="-1" style="padding: 0.2rem 0.5rem; font-weight: 800;">−</button>
            <input type="number" id="input-marmitas-custom-days" class="form-control marmitas-days-input" min="1" max="365" value="${safePeriod}" />
            <span style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted);">${safePeriod === 1 ? 'dia' : 'dias'}</span>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-days-step="1" style="padding: 0.2rem 0.5rem; font-weight: 800;">+</button>
          </div>
        </div>

        <div class="marmitas-mode-switch" style="margin-bottom: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
          <button type="button" class="btn btn-xs ${scope === 'completo' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-scope="completo" style="justify-content: center; font-weight: 700;">
            🌟 Dia Todo
          </button>
          <button type="button" class="btn btn-xs ${scope === 'almoco' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-scope="almoco" style="justify-content: center; font-weight: 700;">
            🍱 Só Marmitas de Almoço
          </button>
          <button type="button" class="btn btn-xs ${scope === 'jantar' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-scope="jantar" style="justify-content: center; font-weight: 700;">
            🌙 Só Jantar
          </button>
        </div>

        <div class="marmitas-filter-pills">
          <span style="font-size: 0.72rem; font-weight: 700; color: var(--text-muted); margin-right: 0.15rem;">Incluir:</span>
          <button type="button" class="btn btn-xs ${isAllSelected ? 'btn-primary' : 'btn-secondary'}" data-marmitas-preset="todos" style="border-radius: var(--radius-full); font-weight: 700;">✨ Todos</button>
          <button type="button" class="btn btn-xs ${isMarmitaTrio ? 'btn-primary' : 'btn-secondary'}" data-marmitas-preset="marmita" style="border-radius: var(--radius-full); font-weight: 700;">🍱 Carne+Arroz+Feijão</button>
          <button type="button" class="btn btn-xs ${isOnlyCarne ? 'btn-primary' : 'btn-secondary'}" data-marmitas-preset="carne" style="border-radius: var(--radius-full); font-weight: 700;">🥩 Só Carne</button>
          <button type="button" class="btn btn-xs ${isOnlyArroz ? 'btn-primary' : 'btn-secondary'}" data-marmitas-preset="arroz" style="border-radius: var(--radius-full); font-weight: 700;">🍚 Só Arroz</button>
          <button type="button" class="btn btn-xs ${isOnlyFeijao ? 'btn-primary' : 'btn-secondary'}" data-marmitas-preset="feijao" style="border-radius: var(--radius-full); font-weight: 700;">🫘 Só Feijão</button>
        </div>

        <!-- Divisão de Carnes -->
        <div class="marmitas-meat-split-box" style="background: var(--bg-surface); border: 1px solid rgba(220, 38, 38, 0.22); border-radius: var(--radius-md); padding: 0.75rem; margin-bottom: 0.85rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.45rem;">
            <strong style="font-size: 0.8rem; color: #b91c1c; display: flex; align-items: center; gap: 0.35rem;">
              <span>🥩🍗🐷</span> Dividir Carnes por Tipo (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'}${scope === 'almoco' ? ' • Só Almoço' : (scope === 'jantar' ? ' • Só Jantar' : '')})
            </strong>
            <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
              <button type="button" class="btn btn-xs ${mb.mode === 'padrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="padrao" style="font-size: 0.7rem; font-weight: 700;">🥩 Padrão (x1.67)</button>
              <button type="button" class="btn btn-xs ${mb.mode === 'misto' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="misto" style="font-size: 0.7rem; font-weight: 700;">⚖️ Misto (Bov+Frango+Suína)</button>
              <button type="button" class="btn btn-xs ${mb.mode === 'bovina_frango' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="bovina_frango" style="font-size: 0.7rem; font-weight: 700;">🥩🍗 Meio a Meio</button>
              <button type="button" class="btn btn-xs ${mb.mode === 'so_frango' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="so_frango" style="font-size: 0.7rem; font-weight: 700;">🍗 100% Frango</button>
              ${scope === 'completo' ? `
                <button type="button" class="btn btn-xs ${mb.mode === 'almoco_frango_janta_bovina' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="almoco_frango_janta_bovina" style="font-size: 0.7rem; font-weight: 700;">
                  🍗 Almoço Frango + 🥩 Janta Bovina
                </button>
                <button type="button" class="btn btn-xs ${mb.mode === 'almoco_bovina_janta_frango' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="almoco_bovina_janta_frango" style="font-size: 0.7rem; font-weight: 700;">
                  🥩 Almoço Bovina + 🍗 Janta Frango
                </button>
                <button type="button" class="btn btn-xs ${mb.mode === 'split_meal' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meat-mode="split_meal" style="font-size: 0.7rem; font-weight: 700;">
                  🔀 Separar Almoço vs Jantar
                </button>
              ` : ''}
            </div>
          </div>

          ${(scope === 'completo' && mb.splitByMeal && mb.almoco && mb.jantar) ? `
            <div style="display: flex; flex-direction: column; gap: 0.6rem;">
              ${[
                { mealKey: 'almoco', title: `🍱 Carnes do Almoço (${daily.prontoDiario.carneAlmocoProntaG}g pronta/dia • ${mb.almoco.totalDays}d)`, color: '#b45309', bg: 'rgba(217, 119, 6, 0.05)', border: 'rgba(217, 119, 6, 0.35)', data: mb.almoco },
                { mealKey: 'jantar', title: `🌙 Carnes do Jantar (${daily.prontoDiario.carneNoiteProntaG}g pronta/noite • ${mb.jantar.totalDays}d)`, color: '#b91c1c', bg: 'rgba(220, 38, 38, 0.04)', border: 'rgba(220, 38, 38, 0.32)', data: mb.jantar }
              ].map(mealRow => `
                <div style="background: ${mealRow.bg}; border: 1px dashed ${mealRow.border}; border-radius: var(--radius-sm); padding: 0.55rem;">
                  <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.4rem;">
                    <strong style="font-size: 0.75rem; color: ${mealRow.color};">${mealRow.title}</strong>
                    <div style="display: flex; gap: 0.25rem; flex-wrap: wrap;">
                      <button type="button" class="btn btn-xs ${mealRow.data.frango.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="${mealRow.mealKey}:so_frango" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🍗 100% Frango</button>
                      <button type="button" class="btn btn-xs ${mealRow.data.bovina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="${mealRow.mealKey}:so_bovina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🥩 100% Bovina</button>
                      <button type="button" class="btn btn-xs ${mealRow.data.suina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="${mealRow.mealKey}:so_suina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🐷 100% Suína</button>
                      <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-preset="${mealRow.mealKey}:misto" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">⚖️ Misto</button>
                    </div>
                  </div>
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 0.4rem;">
                    ${[
                      { key: 'bovina', label: '🥩 Bovina', color: '#b91c1c', factor: 'x1.67', data: mealRow.data.bovina },
                      { key: 'frango', label: '🍗 Frango', color: '#b45309', factor: 'x1.39', data: mealRow.data.frango },
                      { key: 'suina', label: '🐷 Suína', color: '#9d174d', factor: 'x1.47', data: mealRow.data.suina }
                    ].map(mItem => `
                      <div style="background: var(--bg-card); border: 1px solid ${mItem.data.days > 0 ? mealRow.border : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.4rem 0.45rem; display: flex; justify-content: space-between; align-items: center; gap: 0.35rem;">
                        <div>
                          <div style="font-size: 0.72rem; font-weight: 800; color: ${mItem.color};">${mItem.label}</div>
                          <div style="font-size: 0.7rem; color: var(--text-secondary);"><strong>${mItem.data.cruaKgStr} kg</strong> cru <span style="color: var(--text-muted);">(${mItem.factor})</span></div>
                        </div>
                        <div style="display: inline-flex; align-items: center; gap: 0.2rem;">
                          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="${mealRow.mealKey}:${mItem.key}:-1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">−</button>
                          <span style="font-size: 0.76rem; font-weight: 800; min-width: 30px; text-align: center;">${mItem.data.days}d</span>
                          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="${mealRow.mealKey}:${mItem.key}:1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">+</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="marmitas-meat-split-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.5rem;">
              ${[
                { key: 'bovina', label: '🥩 Carne Vermelha', color: '#b91c1c', border: 'rgba(220, 38, 38, 0.35)', factor: 'x1.67', data: mb.bovina },
                { key: 'frango', label: '🍗 Peito de Frango', color: '#b45309', border: 'rgba(217, 119, 6, 0.4)', factor: 'x1.39', data: mb.frango },
                { key: 'suina', label: '🐷 Carne Suína', color: '#9d174d', border: 'rgba(190, 24, 93, 0.35)', factor: 'x1.47', data: mb.suina }
              ].map(mItem => `
                <div style="background: var(--bg-card); border: 1px solid ${mItem.data.days > 0 ? mItem.border : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                  <div>
                    <div style="font-size: 0.74rem; font-weight: 800; color: ${mItem.color};">${mItem.label}</div>
                    <div style="font-size: 0.72rem; color: var(--text-secondary);"><strong>${mItem.data.cruaKgStr} kg</strong> cru <span style="color: var(--text-muted);">(${mItem.factor})</span></div>
                  </div>
                  <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meat-step="${mItem.key}:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                    <span style="font-size: 0.78rem; font-weight: 800; min-width: 34px; text-align: center;">${mItem.data.days}d</span>
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meat-step="${mItem.key}:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        ${(scope !== 'jantar' || cb.totalProntoG > 0) ? `
          <!-- Divisão / Substituição de Carboidratos -->
          <div class="marmitas-carb-split-box" style="background: var(--bg-surface); border: 1px solid rgba(234, 179, 8, 0.35); border-radius: var(--radius-md); padding: 0.75rem; margin-bottom: 0.85rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.45rem;">
              <strong style="font-size: 0.8rem; color: #a16207; display: flex; align-items: center; gap: 0.35rem;">
                <span>🍚🍝🍠</span> Substituir / Dividir Arroz por Macarrão ou Batata-Doce (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'})
              </strong>
              <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs ${cb.mode === 'padrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="padrao" style="font-size: 0.7rem; font-weight: 700;">🍚 Padrão (/2.2)</button>
                <button type="button" class="btn btn-xs ${cb.mode === 'misto' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="misto" style="font-size: 0.7rem; font-weight: 700;">⚖️ Misto (Arroz+Macarrão+Batata)</button>
                <button type="button" class="btn btn-xs ${cb.mode === 'arroz_macarrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="arroz_macarrao" style="font-size: 0.7rem; font-weight: 700;">🍚🍝 Arroz + Macarrão</button>
                <button type="button" class="btn btn-xs ${cb.mode === 'so_macarrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="so_macarrao" style="font-size: 0.7rem; font-weight: 700;">🍝 100% Macarrão</button>
                <button type="button" class="btn btn-xs ${cb.mode === 'so_batata_doce' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="so_batata_doce" style="font-size: 0.7rem; font-weight: 700;">🍠 100% Batata-Doce</button>
              </div>
            </div>
            <div class="marmitas-carb-split-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.5rem;">
              <div style="background: var(--bg-card); border: 1px solid ${cb.arroz.days > 0 ? 'rgba(234, 179, 8, 0.45)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <div>
                  <div style="font-size: 0.74rem; font-weight: 800; color: #a16207;">🍚 Arroz Cru</div>
                  <div style="font-size: 0.72rem; color: var(--text-secondary);"><strong>${cb.arroz.cruG}g</strong> cru <span style="color: var(--text-muted);">(/2.2)</span></div>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="arroz:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                  <span style="font-size: 0.78rem; font-weight: 800; min-width: 34px; text-align: center;">${cb.arroz.days}d</span>
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="arroz:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                </div>
              </div>
              <div style="background: var(--bg-card); border: 1px solid ${cb.macarrao.days > 0 ? 'rgba(217, 119, 6, 0.45)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <div>
                  <div style="font-size: 0.74rem; font-weight: 800; color: #b45309;">🍝 Macarrão Cru</div>
                  <div style="font-size: 0.72rem; color: var(--text-secondary);"><strong>${cb.macarrao.cruG}g</strong> cru <span style="color: var(--text-muted);">(/2.5)</span></div>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="macarrao:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                  <span style="font-size: 0.78rem; font-weight: 800; min-width: 34px; text-align: center;">${cb.macarrao.days}d</span>
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="macarrao:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                </div>
              </div>
              <div style="background: var(--bg-card); border: 1px solid ${cb.batataDoce.days > 0 ? 'rgba(180, 83, 9, 0.4)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <div>
                  <div style="font-size: 0.74rem; font-weight: 800; color: #9a3412;">🍠 Batata-Doce</div>
                  <div style="font-size: 0.72rem; color: var(--text-secondary);"><strong>${cb.batataDoce.cruaKgStr} kg</strong> c/ casca <span style="color: var(--text-muted);">(0.90x)</span></div>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="batata_doce:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                  <span style="font-size: 0.78rem; font-weight: 800; min-width: 34px; text-align: center;">${cb.batataDoce.days}d</span>
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-carb-step="batata_doce:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        <!-- Cards Principais -->
        <div class="marmitas-cards-grid-core">
          <button type="button" class="marmitas-nutri-card ${cardStateCls('carne')}" data-marmitas-toggle-group="carne" style="--card-accent-color: #b91c1c; --card-accent-border: rgba(220, 38, 38, 0.35);">
            <div class="marmitas-card-top">
              <span class="marmitas-card-title"><span>🥩</span> Carnes / Frango${scope === 'jantar' ? ' (Jantar)' : ''}</span>
              <span class="marmitas-card-badges">
                <span class="marmitas-card-badge">${mb.splitByMeal ? 'Almoço ≠ Janta' : (mb.isSplitActive ? 'Dividido' : 'x1.67')}</span>
                <span class="marmitas-card-check">${cardCheckLabel('carne')}</span>
              </span>
            </div>
            <div class="marmitas-card-value">
              <span>${Number(plan.totaisInNatura.carneCruaKg).toFixed(2)} kg</span>
              <span class="marmitas-card-unit">crua</span>
            </div>
            <div class="marmitas-card-meta">
              Rende ~<strong>${(plan.totaisProntos.carneProntaG / 1000).toFixed(2)} kg</strong> cozida (${mb.totalDays} ${mb.totalDays === 1 ? 'dia' : 'dias'}).
              <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 0.2rem;">
                ${mb.isSplitActive
                  ? [
                      mb.bovina.cruaG > 0 ? `🥩 Bovina ${mb.bovina.cruaKgStr}kg${mb.splitByMeal ? ` (Alm:${mb.almoco.bovina.cruaKgStr}kg/Jan:${mb.jantar.bovina.cruaKgStr}kg)` : ` (${mb.bovina.days}d)`}` : '',
                      mb.frango.cruaG > 0 ? `🍗 Frango ${mb.frango.cruaKgStr}kg${mb.splitByMeal ? ` (Alm:${mb.almoco.frango.cruaKgStr}kg/Jan:${mb.jantar.frango.cruaKgStr}kg)` : ` (${mb.frango.days}d)`}` : '',
                      mb.suina.cruaG > 0 ? `🐷 Suína ${mb.suina.cruaKgStr}kg${mb.splitByMeal ? ` (Alm:${mb.almoco.suina.cruaKgStr}kg/Jan:${mb.jantar.suina.cruaKgStr}kg)` : ` (${mb.suina.days}d)`}` : ''
                    ].filter(Boolean).join(' • ')
                  : `🥩 Bovina ${((plan.totaisProntos.carneProntaG * COOKING_FACTORS.carneVermelhaCruaMult) / 1000).toFixed(2)}kg • 🐷 Suína ${((plan.totaisProntos.carneProntaG * COOKING_FACTORS.carneSuinaCruaMult) / 1000).toFixed(2)}kg • 🍗 Frango ${((plan.totaisProntos.carneProntaG * COOKING_FACTORS.frangoCruaMult) / 1000).toFixed(2)}kg`}
              </div>
            </div>
          </button>

          <button type="button" class="marmitas-nutri-card ${cardStateCls('arroz')}" data-marmitas-toggle-group="arroz" style="--card-accent-color: #a16207; --card-accent-border: rgba(234, 179, 8, 0.45);">
            <div class="marmitas-card-top">
              <span class="marmitas-card-title">
                <span>${cb.mode === 'so_macarrao' ? '🍝' : (cb.mode === 'so_batata_doce' ? '🍠' : '🍚')}</span>
                ${cb.mode === 'so_macarrao' ? 'Macarrão Cru' : (cb.mode === 'so_batata_doce' ? 'Batata-Doce' : (cb.isSplitActive ? 'Arroz / Carbo' : 'Arroz Cru'))}
              </span>
              <span class="marmitas-card-badges">
                <span class="marmitas-card-badge">${cb.mode === 'so_macarrao' ? '/2.5' : (cb.mode === 'so_batata_doce' ? '0.90x' : (cb.isSplitActive ? 'Dividido' : '/2.2'))}</span>
                <span class="marmitas-card-check">${cardCheckLabel('arroz')}</span>
              </span>
            </div>
            <div class="marmitas-card-value">
              ${cb.mode === 'so_macarrao' ? `
                <span>${cb.macarrao.cruG}g</span>
                <span class="marmitas-card-unit">(~${cb.macarrao.pacotes500g} pct 500g)</span>
              ` : (cb.mode === 'so_batata_doce' ? `
                <span>${cb.batataDoce.cruaKgStr} kg</span>
                <span class="marmitas-card-unit">c/ casca</span>
              ` : (cb.isSplitActive ? `
                <span>${cb.totalCruG >= 1000 ? `${(cb.totalCruG / 1000).toFixed(2)} kg` : `${cb.totalCruG}g`}</span>
                <span class="marmitas-card-unit">in natura</span>
              ` : `
                <span>${plan.totaisInNatura.arrozCruG}g</span>
                <span class="marmitas-card-unit">(~${plan.totaisInNatura.arrozPacotes1Kg} pct 1kg)</span>
              `))}
            </div>
            <div class="marmitas-card-meta">
              Rende ~<strong>${cb.totalProntoG}g</strong> cozido (${cb.totalDays} ${cb.totalDays === 1 ? 'dia' : 'dias'}).
              <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 0.2rem;">
                ${cb.isSplitActive
                  ? [
                      cb.arroz.days > 0 ? `🍚 Arroz ${cb.arroz.cruG}g (${cb.arroz.days}d)` : '',
                      cb.macarrao.days > 0 ? `🍝 Macarrão ${cb.macarrao.cruG}g (${cb.macarrao.days}d)` : '',
                      cb.batataDoce.days > 0 ? `🍠 Batata-Doce ${cb.batataDoce.cruaKgStr}kg (${cb.batataDoce.days}d)` : ''
                    ].filter(Boolean).join(' • ')
                  : `🍚 Arroz ${cb.equivFullPeriod.arrozCruG}g • 🍝 Macarrão ${cb.equivFullPeriod.macarraoCruG}g • 🍠 Batata-Doce ${cb.equivFullPeriod.batataDoceCruaKgStr}kg`}
              </div>
            </div>
          </button>

          <button type="button" class="marmitas-nutri-card ${cardStateCls('feijao')}" data-marmitas-toggle-group="feijao" style="--card-accent-color: #6d28d9; --card-accent-border: rgba(139, 92, 246, 0.4);">
            <div class="marmitas-card-top">
              <span class="marmitas-card-title"><span>🫘</span> Feijão Cru</span>
              <span class="marmitas-card-badges">
                <span class="marmitas-card-badge">/2.6</span>
                <span class="marmitas-card-check">${cardCheckLabel('feijao')}</span>
              </span>
            </div>
            <div class="marmitas-card-value">
              <span>${plan.totaisInNatura.feijaoCruG}g</span>
              <span class="marmitas-card-unit">(~${plan.totaisInNatura.feijaoPacotes1Kg} pct 1kg)</span>
            </div>
            <div class="marmitas-card-meta">
              Rende ~<strong>${plan.totaisProntos.feijaoProntoG}g</strong> cozido (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'}).
            </div>
          </button>
        </div>

        ${(scope === 'completo' || scope === 'jantar') ? `
          <div class="marmitas-cards-grid-extras">
            <button type="button" class="marmitas-nutri-card ${cardStateCls('paes_frutas')}" data-marmitas-toggle-group="paes_frutas" style="--card-accent-color: var(--brand-forest); --card-accent-border: rgba(22, 163, 74, 0.25);">
              <div class="marmitas-card-top">
                <span class="marmitas-card-title"><span>🥖</span> ${scope === 'jantar' ? 'Pães & Ovos do Jantar' : 'Pães, Ovos, Frutas & Saladas'}</span>
                <span class="marmitas-card-badges">
                  <span class="marmitas-card-badge">${bb.effectivePerDay}p${scope === 'jantar' ? '/noite' : ` • ${daily.prontoDiario.frutasTotal}f/dia`}</span>
                  <span class="marmitas-card-check">${cardCheckLabel('paes_frutas')}</span>
                </span>
              </div>
              <div class="marmitas-card-value">
                <span>${plan.totaisProntos.paes} ${plan.totaisProntos.paes === 1 ? 'pão' : 'pães'}${scope === 'jantar' ? (plan.totaisProntos.ovos > 0 ? ` • ${plan.totaisProntos.ovos} ovos` : ' (noite)') : ` • ${plan.totaisProntos.frutas} frutas`}</span>
              </div>
              <div class="marmitas-card-meta">
                ${scope === 'jantar'
                  ? `Pães e ovos para o jantar em ${safePeriod} ${safePeriod === 1 ? 'noite' : 'noites'}.`
                  : `Inclui ovos (${plan.totaisProntos.ovos} un) e os itens de hortifrúti selecionados para ${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'}.`}
                <div style="font-size: 0.68rem; color: var(--brand-forest); font-weight: 700; margin-top: 0.2rem;">
                  🥖 ${bb.profiles.map(p => `${p.avatar} ${escapeHtml(p.nome)}: ${p.paes} un`).join(' • ')}
                </div>
              </div>
            </button>

            ${scope === 'completo' ? `
              <button type="button" class="marmitas-nutri-card ${cardStateCls('laticinios')}" data-marmitas-toggle-group="laticinios" style="--card-accent-color: #0f766e; --card-accent-border: rgba(13, 148, 136, 0.28);">
                <div class="marmitas-card-top">
                  <span class="marmitas-card-title"><span>🥛</span> Laticínios, Iogurte & Whey</span>
                  <span class="marmitas-card-badges">
                    <span class="marmitas-card-badge">Lanches & Frios</span>
                    <span class="marmitas-card-check">${cardCheckLabel('laticinios')}</span>
                  </span>
                </div>
                <div class="marmitas-card-value">
                  <span>${plan.totaisProntos.yopro} un • ${plan.totaisProntos.wheyG}g Whey</span>
                </div>
                <div class="marmitas-card-meta">
                  Leite em pó (${plan.totaisProntos.leiteEmPoG}g), queijo (${plan.totaisProntos.queijoG}g) e requeijão (${plan.totaisProntos.requeijaoG}g).
                </div>
              </button>
            ` : ''}
          </div>

          <!-- Controle Rápido para Editar Quantidade de Pães -->
          <div class="marmitas-bread-edit-box" style="background: var(--bg-surface); border: 1px solid rgba(22, 163, 74, 0.28); border-radius: var(--radius-md); padding: 0.75rem; margin-top: 0.75rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.45rem;">
              <strong style="font-size: 0.8rem; color: var(--brand-forest); display: flex; align-items: center; gap: 0.35rem;">
                <span>🥖</span> Ajustar Quantidade de Pães (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'})
              </strong>
              <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs ${bb.mode === 'padrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="padrao" style="font-size: 0.7rem; font-weight: 700;">🥖 Padrão (${bb.defaultTotalPaes} un)</button>
                <button type="button" class="btn btn-xs ${bb.mode === 'um_por_dia' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="um_por_dia" style="font-size: 0.7rem; font-weight: 700;">½ 1 pão/dia</button>
                <button type="button" class="btn btn-xs ${bb.mode === 'sem_pao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="sem_pao" style="font-size: 0.7rem; font-weight: 700;">🚫 Sem pão (0 un)</button>
              </div>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.5rem;">
              ${bb.profiles.map(bp => `
                <div style="background: var(--bg-card); border: 1px solid ${bp.paes > 0 ? 'rgba(22, 163, 74, 0.35)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                  <div>
                    <div style="font-size: 0.74rem; font-weight: 800; color: var(--brand-forest);">${bp.avatar} Pães ${escapeHtml(bp.nome)}</div>
                    <div style="font-size: 0.7rem; color: var(--text-muted);">${bp.paes === 0 ? 'Sem pão neste período' : `~${+(bp.paes / safePeriod).toFixed(1)} pão/dia`}</div>
                  </div>
                  <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="${bp.id}:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                    <span style="font-size: 0.8rem; font-weight: 800; min-width: 40px; text-align: center;">${bp.paes} un</span>
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="${bp.id}:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                  </div>
                </div>
              `).join('')}
              <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <label for="input-marmitas-custom-bread" style="font-size: 0.74rem; font-weight: 800; color: var(--text-primary); margin: 0;">🔢 Total de Pães</label>
                <div style="display: inline-flex; align-items: center; gap: 0.3rem;">
                  <input type="number" id="input-marmitas-custom-bread" class="form-control" min="0" max="500" value="${bb.totalPaes}" style="width: 72px; font-weight: 800; text-align: center; padding: 0.2rem 0.35rem;" />
                  <span style="font-size: 0.74rem; font-weight: 700; color: var(--text-muted);">un</span>
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        ${scope !== 'jantar' ? `
          <!-- Hortifrúti da Semana -->
          <div class="marmitas-hortifruti-box" style="background: var(--bg-surface); border: 1px solid rgba(22, 163, 74, 0.28); border-radius: var(--radius-md); padding: 0.85rem; margin-top: 0.85rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.5rem;">
              <div>
                <strong style="font-size: 0.84rem; color: var(--brand-forest); display: flex; align-items: center; gap: 0.35rem;">
                  <span>🥗🍌</span> Hortifrúti do Período: Saladas, Legumes & Frutas (${selectedHortiCount} selecionados)
                </strong>
                <span style="font-size: 0.71rem; color: var(--text-muted);">Toque nos itens abaixo para incluir ou remover da sua compra.</span>
              </div>
              <button type="button" class="btn btn-xs btn-secondary" id="btn-send-hortifruti-to-market" style="font-weight: 800; color: var(--brand-forest); border-color: rgba(22, 163, 74, 0.35);">
                🥗 Enviar Só Hortifrúti (${selectedHortiCount})
              </button>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 0.6rem;">
              <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.55rem;">
                <div style="font-size: 0.72rem; font-weight: 800; color: var(--brand-forest); margin-bottom: 0.35rem;">🥬 Saladas Frescas</div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">
                  ${hortiSaladas.map(it => `<button type="button" class="btn btn-xs ${it.selected ? 'btn-primary' : 'btn-secondary'}" data-marmitas-horti-toggle="${it.id}" style="font-size: 0.72rem; font-weight: 700; border-radius: var(--radius-full);">${it.icon} ${it.name} (${it.qtyText}) ${it.selected ? '✓' : '+'}</button>`).join('')}
                </div>
              </div>
              <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.55rem;">
                <div style="font-size: 0.72rem; font-weight: 800; color: #b45309; margin-bottom: 0.35rem;">🥕 Legumes p/ Cozinhar (Marmitas)</div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">
                  ${hortiLegumes.map(it => `<button type="button" class="btn btn-xs ${it.selected ? 'btn-primary' : 'btn-secondary'}" data-marmitas-horti-toggle="${it.id}" style="font-size: 0.72rem; font-weight: 700; border-radius: var(--radius-full);">${it.icon} ${it.name.replace(' para cozinhar', '')} (${it.qtyText}) ${it.selected ? '✓' : '+'}</button>`).join('')}
                </div>
              </div>
              <div style="background: var(--bg-card); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.55rem;">
                <div style="font-size: 0.72rem; font-weight: 800; color: #0f766e; margin-bottom: 0.35rem;">🍌 Frutas & Opcionais</div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">
                  ${hortiFrutas.map(it => `<button type="button" class="btn btn-xs ${it.selected ? 'btn-primary' : 'btn-secondary'}" data-marmitas-horti-toggle="${it.id}" style="font-size: 0.72rem; font-weight: 700; border-radius: var(--radius-full); ${it.optional && !it.selected ? 'border-style: dashed;' : ''}">${it.icon} ${it.name} (${it.qtyText}) ${it.selected ? '✓' : (it.optional ? '+ Opcional' : '+')}</button>`).join('')}
                </div>
              </div>
            </div>
          </div>
        ` : ''}

        <div style="margin-top: 1rem;">
          <button type="button" class="btn btn-primary" id="btn-send-marmitas-to-market" ${plan.shoppingItems.length === 0 ? 'disabled' : ''} style="width: 100%; justify-content: center; font-size: 0.95rem; padding: 0.85rem 1rem; font-weight: 700; background: linear-gradient(135deg, #15803d, #166534); box-shadow: 0 4px 14px rgba(21, 128, 61, 0.35);">
            <span>🛒</span> ${plan.shoppingItems.length > 0 ? `Adicionar ${plan.shoppingItems.length} ${plan.shoppingItems.length === 1 ? 'Item Selecionado' : 'Itens Selecionados'} à Lista de Mercado` : 'Toque nos cartões acima para selecionar itens'}
          </button>
        </div>
      ` : `
        <div class="marmitas-specific-box">
          <div class="marmitas-spec-items-grid">
            ${[
              { id: 'carne_vermelha', label: '🥩 Carne Vermelha' },
              { id: 'suina', label: '🐷 Carne Suína' },
              { id: 'frango', label: '🍗 Frango' },
              { id: 'arroz', label: '🍚 Arroz' },
              { id: 'feijao', label: '🫘 Feijão' },
              { id: 'macarrao', label: '🍝 Macarrão' },
              { id: 'batata_doce', label: '🍠 Batata-Doce' }
            ].map(it => `<button type="button" class="btn btn-xs ${specificItem === it.id ? 'btn-primary' : 'btn-secondary'}" data-marmitas-spec-item="${it.id}" style="font-weight: 700; justify-content: center;">${it.label}</button>`).join('')}
          </div>
          <div class="marmitas-mode-switch" style="margin-bottom: 0;">
            <button type="button" class="btn btn-xs ${specificDirection === 'pronto_para_cru' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-spec-dir="pronto_para_cru" style="justify-content: center; font-weight: 700;">🍽️ Pronto → Comprar Cru</button>
            <button type="button" class="btn btn-xs ${specificDirection === 'cru_para_pronto' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-spec-dir="cru_para_pronto" style="justify-content: center; font-weight: 700;">🌾 Cru → Quanto Rende</button>
          </div>
          <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <label for="input-marmitas-specific-grams" style="font-size: 0.78rem; font-weight: 700; color: var(--text-secondary);">
              ${specificDirection === 'pronto_para_cru' ? 'Quero fazer (pronto em g):' : 'Tenho in natura (cru em g):'}
            </label>
            <input type="number" id="input-marmitas-specific-grams" class="form-control" min="1" max="50000" step="10" value="${specificGrams}" style="width: 110px; font-weight: 800; text-align: center;" />
            <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
              ${[100, 250, 500, 1000, 2000].map(g => `<button type="button" class="btn btn-xs ${specificGrams === g ? 'btn-primary' : 'btn-secondary'}" data-marmitas-spec-preset="${g}" style="font-weight: 700;">${g >= 1000 ? `${g / 1000}kg` : `${g}g`}</button>`).join('')}
            </div>
          </div>
          <div class="marmitas-specific-result">
            <div>
              <div style="font-size: 0.72rem; font-weight: 700; color: var(--text-muted);">🌾 Peso In Natura (Cru)</div>
              <div style="font-size: 1.35rem; font-weight: 800; color: var(--brand-forest);">${specificResult.cruG >= 1000 ? `${specificResult.cruKgStr} kg` : `${specificResult.cruG}g`}</div>
              <div style="font-size: 0.7rem; color: var(--text-secondary);">${specificResult.cruG}g • ${specificResult.factorLabel}</div>
            </div>
            <div>
              <div style="font-size: 0.72rem; font-weight: 700; color: var(--text-muted);">🍽️ Rendimento Pronto (Cozido)</div>
              <div style="font-size: 1.35rem; font-weight: 800; color: #0f766e;">${specificResult.prontoG >= 1000 ? `${specificResult.prontoKgStr} kg` : `${specificResult.prontoG}g`}</div>
              <div style="font-size: 0.7rem; color: var(--text-secondary);">~<strong>${specificResult.almocosEquivalentes}</strong> porções de ${escapeHtml(personScopeLabel)}</div>
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="btn-send-specific-to-market" style="width: 100%; justify-content: center; font-size: 0.95rem; padding: 0.85rem 1rem; font-weight: 700; background: linear-gradient(135deg, #15803d, #166534);">
            <span>🛒</span> Enviar ${specificResult.icon} ${specificResult.label} (${specificResult.cruG >= 1000 ? `${specificResult.cruKgStr} kg` : `${specificResult.cruG}g`}) para a Lista
          </button>
        </div>
      `}
    </div>

    <!-- Planejador de Produção & Montagem de Potes -->
    <div class="dash-card" style="padding: 1rem; border: 1px solid rgba(13, 148, 136, 0.28); margin-bottom: 1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div>
          <h3 style="font-size: 0.96rem; font-weight: 800; color: var(--text-primary); margin: 0;">🍱 Planejador de Produção & Montagem (${prodPlan.totalPotes} Potes • ${prodPlan.dias} ${prodPlan.dias === 1 ? 'dia' : 'dias'})</h3>
          <p style="font-size: 0.74rem; color: var(--text-muted); margin: 0.1rem 0 0;">Pesagem exata na balança por pote, divisão por sabor e checklist da fornada.</p>
        </div>
        <div style="display: flex; align-items: center; gap: 0.4rem;">
          <span class="checklist-metric-pill">${prepDoneCount}/${prepTotalCount} (${prepPct}%)</span>
          ${prepDoneCount > 0 ? `<button type="button" class="btn btn-xs btn-secondary" id="btn-marmitas-reset-prep" style="font-size: 0.7rem; font-weight: 700;">🔄 Nova Fornada</button>` : ''}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(255px, 1fr)); gap: 0.65rem; margin-bottom: 0.85rem;">
        ${prodPlan.profiles.map((pp, idx) => {
          const theme = getProfileTheme(profiles.findIndex(pr => pr.id === pp.id) >= 0 ? profiles.findIndex(pr => pr.id === pp.id) : idx);
          return `
            <div style="background: ${theme.softBg}; border: 1px solid ${theme.border}; border-radius: var(--radius-md); padding: 0.7rem;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
                <strong style="font-size: 0.84rem; color: ${theme.accent};">${pp.avatar} Potes de ${escapeHtml(pp.nome)} (${pp.potesCount} un)</strong>
                <span style="font-size: 0.72rem; font-weight: 800; background: rgba(255,255,255,0.85); color: ${theme.accent}; padding: 0.12rem 0.48rem; border-radius: var(--radius-full); border: 1px solid ${theme.border};">⚖️ ${pp.porPote.totalPoteG}g / pote</span>
              </div>
              <div style="font-size: 0.76rem; color: var(--text-secondary); line-height: 1.45;">
                • <strong>Carboidrato:</strong> ${pp.porPote.carboBaseG}g/pote • <strong>Feijão:</strong> ${pp.porPote.feijaoG}g • <strong>Carne:</strong> ${pp.porPote.carneG}g pronta${pp.porPote.legumesG > 0 ? ` • <strong>Legumes:</strong> ${pp.porPote.legumesG}g` : ''}
              </div>
              ${pp.hasDinnerMarmita ? `
                <div style="font-size: 0.7rem; color: ${theme.accent}; font-weight: 700; margin-top: 0.25rem;">
                  🍽️ Almoço: ${pp.porPote.almocoTotalPoteG}g/pote • 🌙 Jantar: ${pp.porPote.jantarTotalPoteG}g/pote (${pp.potesPerDay} potes/dia)
                </div>
              ` : ''}
              <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.35rem; border-top: 1px dashed ${theme.border}; padding-top: 0.3rem;">
                📦 Carnes: ${[pp.potesPorCarne.bovina > 0 ? `🥩 ${pp.potesPorCarne.bovina} Bovina` : '', pp.potesPorCarne.frango > 0 ? `🍗 ${pp.potesPorCarne.frango} Frango` : '', pp.potesPorCarne.suina > 0 ? `🐷 ${pp.potesPorCarne.suina} Suína` : ''].filter(Boolean).join(' • ')} • Carbo: ${[pp.potesPorCarbo.arroz > 0 ? `🍚 ${pp.potesPorCarbo.arroz} Arroz` : '', pp.potesPorCarbo.macarrao > 0 ? `🍝 ${pp.potesPorCarbo.macarrao} Macarrão` : '', pp.potesPorCarbo.batataDoce > 0 ? `🍠 ${pp.potesPorCarbo.batataDoce} Batata` : ''].filter(Boolean).join(' • ')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div style="background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-md); padding: 0.75rem;">
        <div style="font-size: 0.78rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.45rem;">👩‍🍳 Checklist de Preparo da Fornada</div>
        <div style="display: flex; flex-direction: column; gap: 0.4rem;">
          ${prodPlan.checklistSteps.map(step => {
            const done = !!prepChecks[step.id];
            return `
              <label style="display: flex; align-items: flex-start; gap: 0.6rem; padding: 0.4rem 0.45rem; background: var(--bg-card); border: 1px solid ${done ? 'rgba(22, 163, 74, 0.35)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); cursor: pointer;">
                <input type="checkbox" data-marmitas-prep-check="${step.id}" ${done ? 'checked' : ''} style="width: 18px; height: 18px; margin-top: 2px; accent-color: var(--brand-forest); flex-shrink: 0;" />
                <div style="min-width: 0; flex: 1;">
                  <div style="font-size: 0.78rem; font-weight: 700; ${done ? 'text-decoration: line-through; color: var(--text-muted);' : 'color: var(--text-primary);'}">${step.icon} ${step.title}</div>
                  <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 1px;">${step.detail}</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Cardápio Individual & Edição Rápida -->
    <div style="margin-bottom: 1.25rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.5rem;">
        <h3 style="font-size: 0.95rem; font-weight: 800; color: var(--text-primary); margin: 0;">📋 Cardápio Detalhado & Edição Rápida</h3>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.75rem;">
        ${visibleProfiles.map(pd => {
          const idx = profiles.findIndex(pr => pr.id === pd.id);
          return renderPersonDiaryCard(pd, getProfileTheme(idx >= 0 ? idx : 0));
        }).join('')}
      </div>
    </div>
  `;

  renderShoppingListPanel();
}

// ============================================================
//  LISTA DE MERCADO EDITÁVEL + ITENS PRÓPRIOS DO USUÁRIO
// ============================================================

function renderShoppingListPanel() {
  const panel = document.getElementById('marmitas-shopping-list-panel');
  const badge = document.getElementById('header-cart-count');
  const items = Array.isArray(state.compras) ? state.compras : [];
  const pendingCount = items.filter(i => !i.bought).length;
  const boughtCount = items.filter(i => i.bought).length;
  if (badge) badge.textContent = String(pendingCount);
  if (!panel) return;

  const filteredItems = items.filter(it => {
    if (shoppingListFilter === 'pending') return !it.bought;
    if (shoppingListFilter === 'bought') return !!it.bought;
    return true;
  });

  panel.innerHTML = `
    <div class="dash-card" style="padding: 1rem; border: 1px solid rgba(22, 163, 74, 0.3);">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div>
          <h3 style="font-size: 0.98rem; font-weight: 800; color: var(--brand-forest); margin: 0;">🛒 Minha Lista de Mercado (${pendingCount} pendentes / ${items.length} total)</h3>
          <p style="font-size: 0.73rem; color: var(--text-muted); margin: 0.1rem 0 0;">Adicione itens das marmitas, inclua seus próprios itens, edite quantidades e envie para o WhatsApp.</p>
        </div>
        <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
          <button type="button" class="btn btn-xs btn-primary" id="btn-copy-whatsapp-list" ${items.length === 0 ? 'disabled' : ''} style="font-weight: 800;">
            📲 Copiar p/ WhatsApp
          </button>
          <button type="button" class="btn btn-xs btn-secondary" id="btn-clear-bought-items" ${boughtCount > 0 ? '' : 'disabled'}>
            🧹 Limpar Comprados
          </button>
          <button type="button" class="btn btn-xs btn-secondary" id="btn-clear-all-items" ${items.length === 0 ? 'disabled' : ''} style="color: #b91c1c;">
            🗑️ Zerar Lista
          </button>
        </div>
      </div>

      <!-- Formulário para Adicionar Item Próprio -->
      <form id="form-shopping-add-custom" class="shopping-add-bar">
        <div style="font-size: 0.76rem; font-weight: 800; color: var(--brand-forest); margin-bottom: 0.45rem;">➕ Adicionar Item Próprio à Lista</div>
        <div class="shopping-add-grid">
          <div class="shopping-add-name">
            <label class="form-label" for="input-custom-item-name" style="font-size: 0.68rem;">Item *</label>
            <input type="text" id="input-custom-item-name" class="form-control" placeholder="Ex: Azeite, Alho, Temperos, Café..." required />
          </div>
          <div>
            <label class="form-label" for="input-custom-item-qty" style="font-size: 0.68rem;">Quantidade</label>
            <input type="text" id="input-custom-item-qty" class="form-control" value="1 un" placeholder="Ex: 2 kg, 500ml..." />
          </div>
          <div>
            <label class="form-label" for="input-custom-item-cat" style="font-size: 0.68rem;">Categoria</label>
            <select id="input-custom-item-cat" class="form-select">
              ${SHOPPING_CATEGORIES.map(c => `<option value="${c.id}" ${c.id === 'mercado' ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" for="input-custom-item-notes" style="font-size: 0.68rem;">Observação (opcional)</label>
            <input type="text" id="input-custom-item-notes" class="form-control" placeholder="Marca, tipo, etc." />
          </div>
          <div class="shopping-add-submit">
            <button type="submit" class="btn btn-primary" style="width: 100%; font-weight: 800; min-height: 38px;">➕ Adicionar</button>
          </div>
        </div>
        <div style="display: flex; gap: 0.3rem; flex-wrap: wrap; align-items: center; margin-top: 0.55rem;">
          <span style="font-size: 0.68rem; font-weight: 700; color: var(--text-muted);">Atalhos:</span>
          ${QUICK_ADD_STAPLES.map((st, idx) => `
            <button type="button" class="btn btn-xs btn-secondary" data-cart-quick-staple="${idx}" style="font-size: 0.68rem; border-radius: var(--radius-full); font-weight: 700;">
              + ${st.icon} ${st.name}
            </button>
          `).join('')}
        </div>
      </form>

      ${items.length > 0 ? `
        <div style="display: flex; gap: 0.35rem; flex-wrap: wrap; margin-bottom: 0.65rem;">
          <button type="button" class="btn btn-xs ${shoppingListFilter === 'all' ? 'btn-primary' : 'btn-secondary'}" data-cart-filter="all" style="border-radius: var(--radius-full); font-weight: 700;">Todos (${items.length})</button>
          <button type="button" class="btn btn-xs ${shoppingListFilter === 'pending' ? 'btn-primary' : 'btn-secondary'}" data-cart-filter="pending" style="border-radius: var(--radius-full); font-weight: 700;">Pendentes (${pendingCount})</button>
          <button type="button" class="btn btn-xs ${shoppingListFilter === 'bought' ? 'btn-primary' : 'btn-secondary'}" data-cart-filter="bought" style="border-radius: var(--radius-full); font-weight: 700;">Comprados (${boughtCount})</button>
        </div>
      ` : ''}

      ${items.length === 0 ? `
        <div style="text-align: center; padding: 1.25rem; color: var(--text-muted); font-size: 0.82rem; background: var(--bg-surface); border-radius: var(--radius-sm);">
          Sua lista está vazia. Clique em <strong>"🛒 Adicionar Itens Selecionados à Lista de Mercado"</strong> acima ou adicione seus próprios itens no formulário acima!
        </div>
      ` : (filteredItems.length === 0 ? `
        <div style="text-align: center; padding: 1rem; color: var(--text-muted); font-size: 0.8rem; background: var(--bg-surface); border-radius: var(--radius-sm);">
          Nenhum item neste filtro.
        </div>
      ` : `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.5rem;">
          ${filteredItems.map(it => {
            const isEditing = editingCartItemId === it.id;
            if (isEditing) {
              return `
                <div class="shopping-item-card" data-cart-edit-box="${it.id}" style="border-color: var(--brand-forest); background: var(--bg-card);">
                  <div style="font-size: 0.74rem; font-weight: 800; color: var(--brand-forest);">✏️ Alterar Item</div>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.35rem;">
                    <label style="grid-column: 1 / -1; font-size: 0.66rem; font-weight: 700;">Nome do item
                      <input type="text" class="form-control" data-edit-field="name" value="${escapeHtml(it.title || it.name)}" />
                    </label>
                    <label style="font-size: 0.66rem; font-weight: 700;">Quantidade
                      <input type="text" class="form-control" data-edit-field="quantity" value="${escapeHtml(it.quantity || '1 un')}" />
                    </label>
                    <label style="font-size: 0.66rem; font-weight: 700;">Categoria
                      <select class="form-select" data-edit-field="category">
                        ${SHOPPING_CATEGORIES.map(c => `<option value="${c.id}" ${c.id === (it.category || 'mercado') ? 'selected' : ''}>${c.label}</option>`).join('')}
                      </select>
                    </label>
                    <label style="grid-column: 1 / -1; font-size: 0.66rem; font-weight: 700;">Observação
                      <input type="text" class="form-control" data-edit-field="notes" value="${escapeHtml(it.notes || '')}" />
                    </label>
                  </div>
                  <div style="display: flex; justify-content: flex-end; gap: 0.35rem; margin-top: 0.2rem;">
                    <button type="button" class="btn btn-xs btn-secondary" data-cart-edit-cancel="${it.id}">Cancelar</button>
                    <button type="button" class="btn btn-xs btn-primary" data-cart-edit-save="${it.id}" style="font-weight: 800;">💾 Salvar</button>
                  </div>
                </div>
              `;
            }

            return `
              <div class="shopping-item-card ${it.bought ? 'is-bought' : ''}">
                <div style="display: flex; align-items: flex-start; gap: 0.55rem;">
                  <input type="checkbox" data-cart-toggle="${it.id}" ${it.bought ? 'checked' : ''} style="width: 18px; height: 18px; margin-top: 2px; accent-color: var(--brand-forest); cursor: pointer;" />
                  <div style="flex: 1; min-width: 0; cursor: pointer;" data-cart-label-toggle="${it.id}">
                    <div style="display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap;">
                      <span style="font-size: 0.82rem; font-weight: 800; ${it.bought ? 'text-decoration: line-through; color: var(--text-muted);' : 'color: var(--text-primary);'}">
                        ${escapeHtml(it.title || it.name)}
                      </span>
                      <span class="shopping-cat-badge">${getCategoryLabel(it.category)}</span>
                      ${it.isCustom ? `<span class="shopping-cat-badge" style="color: var(--brand-forest);">Próprio</span>` : ''}
                    </div>
                    <div style="font-size: 0.71rem; color: var(--text-muted); margin-top: 2px;">
                      Qtd: <strong>${escapeHtml(it.quantity || '1 un')}</strong>${it.notes ? ` • ${escapeHtml(it.notes)}` : ''}
                    </div>
                  </div>
                  <div style="display: flex; gap: 0.25rem; flex-shrink: 0;">
                    <button type="button" class="btn btn-xs btn-secondary" data-cart-edit="${it.id}" style="padding: 0.14rem 0.38rem; font-size: 0.72rem;" title="Editar item">✏️</button>
                    <button type="button" class="btn btn-xs btn-secondary" data-cart-remove="${it.id}" style="padding: 0.14rem 0.38rem; font-size: 0.72rem; color: #b91c1c;" title="Remover item">✕</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `)}
    </div>
  `;
}

function upsertShoppingItems(itemsToSend, toastMsg) {
  if (!Array.isArray(itemsToSend) || itemsToSend.length === 0) return;
  if (!Array.isArray(state.compras)) state.compras = [];

  for (const item of itemsToSend) {
    const existingIdx = state.compras.findIndex(i => !i.isCustom && (i.name || i.title || '').toLowerCase() === item.name.toLowerCase() && !i.bought);
    if (existingIdx !== -1) {
      const existing = state.compras[existingIdx];
      existing.quantity = item.quantity;
      existing.notes = item.notes;
      if (item.title) existing.title = item.title;
      if (item.estimatedUnitPrice) existing.price = item.estimatedUnitPrice;
    } else {
      state.compras.push({
        id: 'item_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        name: item.name,
        title: item.title || item.name,
        category: item.category || 'mercado',
        quantity: item.quantity || '1 un',
        price: item.estimatedUnitPrice || 0,
        notes: item.notes || '',
        bought: false,
        isCustom: Boolean(item.isCustom),
        createdAt: new Date().toISOString()
      });
    }
  }
  saveAppState(state);
  renderMarmitasTab();
  showToast(toastMsg, 'success', 3500);
}

// ============================================================
//  LEITURA DE PDF, IMAGENS E OCR (TESSERACT.JS)
// ============================================================

function compressImageFile(file, maxWidth = 1280, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      reject(new Error('O arquivo selecionado não é uma imagem válida.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
      img.onload = () => {
        const maxDim = maxWidth || 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageFromSource(source) {
  return new Promise((resolve, reject) => {
    if (!source) {
      reject(new Error('Imagem não fornecida.'));
      return;
    }
    const isStringUrl = typeof source === 'string';
    const url = isStringUrl ? source : URL.createObjectURL(source);
    const img = new Image();
    let settled = false;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!isStringUrl) {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
      fn(arg);
    };
    const timer = setTimeout(() => finish(reject, new Error('Tempo esgotado ao carregar a imagem.')), 12000);
    img.onload = () => finish(resolve, img);
    img.onerror = () => finish(reject, new Error('Não foi possível abrir a imagem.'));
    img.src = url;
  });
}

async function preprocessImageForOcr(blobOrDataUrl) {
  if (!blobOrDataUrl) return blobOrDataUrl;
  try {
    const img = await loadImageFromSource(blobOrDataUrl);
    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;

    let scale = 1.0;
    if (origW < 900) scale = Math.min(2.5, 1200 / origW);
    else if (origW > 1650) scale = 1650 / origW;

    const w = Math.round(origW * scale);
    const h = Math.round(origH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    let minLum = 255;
    let maxLum = 0;
    for (let i = 0; i < d.length; i += 16) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
    const range = Math.max(25, maxLum - minLum);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const val = Math.max(0, Math.min(255, Math.round(((lum - minLum) / range) * 255)));
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
    ctx.putImageData(imgData, 0, 0);

    const processedBlob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    return processedBlob || blobOrDataUrl;
  } catch (e) {
    return blobOrDataUrl;
  }
}

async function loadTesseractOcr() {
  if (window.Tesseract) return window.Tesseract;
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = setInterval(() => {
      attempts++;
      if (window.Tesseract) {
        clearInterval(check);
        resolve(window.Tesseract);
      } else if (attempts > 50) {
        clearInterval(check);
        const script = document.createElement('script');
        script.src = './js/vendor/tesseract.min.js';
        script.onload = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract não encontrado.'));
        script.onerror = () => reject(new Error('Não foi possível carregar o módulo OCR.'));
        document.head.appendChild(script);
      }
    }, 50);
  });
}

async function recognizeWithTesseract(imageSource, statusCallback, docLabel = 'plano alimentar') {
  const Tesseract = await loadTesseractOcr();
  let worker = null;
  let workerUrl = './js/vendor/tesseract-worker.min.js';
  try {
    workerUrl = new URL('js/vendor/tesseract-worker.min.js', window.location.href).href;
  } catch (e) {}

  const workerOptions = {
    workerPath: workerUrl,
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1',
    langPath: 'https://tessdata.projectnaptha.com/4.0.0_fast',
    logger: (m) => {
      if (statusCallback && m && m.status) {
        if (m.status === 'recognizing text') {
          const p = m.progress != null ? Math.round(m.progress * 100) : 0;
          statusCallback(`🔍 Lendo texto do ${docLabel} (${p}%)...`);
        } else if (m.status.includes('loading') || m.status.includes('downloading')) {
          statusCallback('⏳ Preparando leitor OCR...');
        }
      }
    }
  };

  try {
    worker = await Tesseract.createWorker('por', 1, workerOptions);
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
  } catch (errPor) {
    try {
      worker = await Tesseract.createWorker('eng', 1, workerOptions);
      await worker.setParameters({ tessedit_pageseg_mode: '6' });
    } catch (errEng) {
      worker = await Tesseract.createWorker('eng', 1);
    }
  }

  try {
    const ret = await worker.recognize(imageSource);
    return (ret && ret.data && ret.data.text) ? ret.data.text : '';
  } finally {
    if (worker) {
      try { await worker.terminate(); } catch (e) {}
    }
  }
}

/**
 * Processa qualquer arquivo (PDF, TXT ou Imagem) e extrai texto + previews.
 */
async function extractPlanFromUploadedFile(file, personName = '', onStatus = () => {}) {
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  const isImage = type.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|bmp|heic)$/i.test(name);
  const isTxt = type === 'text/plain' || /\.txt$/i.test(name);

  if (isImage) {
    onStatus('🖼️ Processando imagem do plano...');
    let compressedPhoto = '';
    try {
      compressedPhoto = await compressImageFile(file, 1280, 0.82);
    } catch (e) {}

    let extractedText = '';
    try {
      const preprocessed = await preprocessImageForOcr(file);
      extractedText = await recognizeWithTesseract(preprocessed, onStatus, 'plano alimentar');
    } catch (e) {}

    const parsed = extractedText && extractedText.trim().length >= 8
      ? parseNutritionDiaryText(extractedText, { personName })
      : null;

    return {
      sourceName: file.name || 'Foto do Plano',
      sourceType: 'image',
      rawText: parsed ? (parsed.rawText || extractedText.trim()) : (extractedText || '').trim(),
      photo: compressedPhoto,
      pages: compressedPhoto ? [compressedPhoto] : [],
      parsed
    };
  }

  if (isTxt) {
    const txt = await file.text();
    const parsed = parseNutritionDiaryText(txt, { personName });
    return {
      sourceName: file.name || 'Plano.txt',
      sourceType: 'text',
      rawText: parsed.rawText || txt,
      photo: '',
      pages: [],
      parsed
    };
  }

  onStatus('⏳ Lendo arquivo PDF...');
  const pdfRes = await extractPdfTextAndPreviews(file, { maxPreviewPages: 4, maxWidth: 1240, quality: 0.82 });
  let extractedText = pdfRes.text || '';
  const pageImages = Array.isArray(pdfRes.pageImages) ? pdfRes.pageImages : [];

  if (!extractedText.trim() && pageImages.length > 0) {
    onStatus('🔍 PDF escaneado detectado! Lendo via OCR...');
    try {
      const preprocessed = await preprocessImageForOcr(pageImages[0]);
      extractedText = await recognizeWithTesseract(preprocessed, onStatus, 'PDF do plano');
    } catch (e) {}
  }

  const parsed = parseNutritionDiaryText(extractedText, { personName });
  return {
    sourceName: file.name || 'Plano.pdf',
    sourceType: 'pdf',
    rawText: parsed.rawText || extractedText,
    photo: pageImages[0] || '',
    pages: pageImages,
    parsed
  };
}

// ============================================================
//  MODAIS (DIÁRIO, VISUALIZADOR DE FOTO/PDF, PERFIL)
// ============================================================

function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.style.display = 'flex';
  el.classList.add('active');
}

function closeModal(modalId) {
  const el = document.getElementById(modalId);
  if (!el) return;
  el.classList.remove('active');
  el.style.display = 'none';
}

function openPlanPhotoViewer(profileId, initialPageIdx = 0, overridePages = null, overrideTitle = '') {
  let pages = Array.isArray(overridePages) && overridePages.length > 0 ? overridePages : [];
  let titleText = overrideTitle || 'Plano Alimentar';

  if (pages.length === 0 && profileId) {
    const pd = getNutritionState(state).byId[profileId];
    if (pd) {
      pages = (Array.isArray(pd.pages) && pd.pages.length > 0) ? pd.pages : (pd.photo ? [pd.photo] : []);
      titleText = `${pd.nome}${pd.sourceName ? ` (${pd.sourceName})` : ''}`;
    }
  }

  if (pages.length === 0) {
    showToast('Nenhum PDF ou imagem anexada para visualizar.', 'info');
    return;
  }

  currentViewerPages = pages;
  currentViewerPageIdx = Math.max(0, Math.min(pages.length - 1, initialPageIdx || 0));
  currentViewerZoomed = false;

  const titleEl = document.getElementById('shopping-photo-viewer-title');
  if (titleEl) titleEl.textContent = `📄 Plano Alimentar — ${titleText}`;

  updatePhotoViewerPage();
  openModal('modal-shopping-photo-viewer');
}

function updatePhotoViewerPage() {
  const imgEl = document.getElementById('shopping-photo-viewer-img');
  const pagEl = document.getElementById('photo-viewer-pagination');
  const indEl = document.getElementById('photo-viewer-page-indicator');
  const prevBtn = document.getElementById('btn-photo-viewer-prev');
  const nextBtn = document.getElementById('btn-photo-viewer-next');
  const dlBtn = document.getElementById('btn-photo-viewer-download');
  const zoomBtn = document.getElementById('btn-photo-viewer-zoom');

  const currentSrc = currentViewerPages[currentViewerPageIdx] || '';
  if (imgEl) {
    imgEl.src = currentSrc;
    imgEl.style.maxWidth = currentViewerZoomed ? 'none' : '100%';
    imgEl.style.width = currentViewerZoomed ? '155%' : 'auto';
  }
  if (zoomBtn) zoomBtn.textContent = currentViewerZoomed ? '🔍 Ajustar Tela' : '🔍 Zoom +';
  if (dlBtn) {
    dlBtn.href = currentSrc;
    dlBtn.download = `plano-alimentar-pagina-${currentViewerPageIdx + 1}.jpg`;
  }
  if (pagEl) {
    if (currentViewerPages.length > 1) {
      pagEl.style.display = 'flex';
      if (indEl) indEl.textContent = `Página ${currentViewerPageIdx + 1} de ${currentViewerPages.length}`;
      if (prevBtn) prevBtn.disabled = currentViewerPageIdx <= 0;
      if (nextBtn) nextBtn.disabled = currentViewerPageIdx >= currentViewerPages.length - 1;
    } else {
      pagEl.style.display = 'none';
    }
  }
}

function setDiaryModalPhotoPreview(photoUrl = '', pages = [], sourceType = '', sourceName = '') {
  const cleanPages = Array.isArray(pages) && pages.length > 0 ? pages : (photoUrl ? [photoUrl] : []);
  pendingModalPhotoDataUrl = cleanPages[0] || photoUrl || '';
  pendingModalPages = cleanPages;

  const box = document.getElementById('nutrition-diary-photo-preview-container');
  const img = document.getElementById('nutrition-diary-photo-preview-img');
  const badge = document.getElementById('nutrition-diary-preview-badge');
  const thumbs = document.getElementById('nutrition-diary-preview-thumbs');

  if (!box || !img) return;

  if (pendingModalPhotoDataUrl) {
    img.src = pendingModalPhotoDataUrl;
    box.style.display = 'block';
    const isPdf = sourceType === 'pdf' || /\.pdf$/i.test(sourceName || '');
    if (badge) {
      badge.textContent = isPdf
        ? `📄 PDF anexado${sourceName ? `: ${sourceName}` : ''}${cleanPages.length > 1 ? ` (${cleanPages.length} páginas)` : ''}`
        : `🖼️ Imagem anexada${sourceName ? `: ${sourceName}` : ''}`;
    }
    if (thumbs) {
      thumbs.innerHTML = cleanPages.length > 1
        ? cleanPages.map((_, idx) => `
          <button type="button" class="btn btn-xs btn-secondary" data-modal-preview-page="${idx}" style="padding: 0.15rem 0.45rem; font-size: 0.68rem; font-weight: 700;">
            Pág. ${idx + 1}
          </button>
        `).join('')
        : '';
    }
  } else {
    img.src = '';
    box.style.display = 'none';
    if (thumbs) thumbs.innerHTML = '';
  }
}

function setDiaryFeedback(message, type = 'info') {
  const fb = document.getElementById('nutrition-diary-parse-feedback');
  if (!fb) return;
  fb.textContent = message || '';
  fb.style.color = type === 'error' ? '#b91c1c' : (type === 'success' ? '#15803d' : '#0f766e');
}

function fillDiaryModalFields(meals, rawText = '', sourceName = '', feedbackMsg = '', photoUrl = undefined, pages = undefined, sourceType = '') {
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val !== undefined && val !== null ? String(val) : '';
  };

  setVal('nutrition-diary-source-name', sourceName || '');
  setVal('nutrition-diary-source-type', sourceType || '');
  setVal('nutrition-diary-raw-text', rawText || '');

  if (photoUrl !== undefined || pages !== undefined) {
    setDiaryModalPhotoPreview(photoUrl || '', pages || [], sourceType, sourceName);
  }

  const m = normalizeMealsShape(meals);
  setVal('nutri-manha-desc', m.manha.descricao);
  setVal('nutri-manha-paes', m.manha.paes);
  setVal('nutri-manha-frutas', m.manha.frutas);
  setVal('nutri-manha-ovos', m.manha.ovos);
  setVal('nutri-manha-queijo', m.manha.queijoG);
  setVal('nutri-manha-requeijao', m.manha.requeijaoG);

  setVal('nutri-almoco-desc', m.almoco.descricao);
  setVal('nutri-almoco-arroz', m.almoco.arrozProntoG);
  setVal('nutri-almoco-feijao', m.almoco.feijaoProntoG);
  setVal('nutri-almoco-carne', m.almoco.carneProntaG);
  setVal('nutri-almoco-macarrao', m.almoco.macarraoProntoG);
  setVal('nutri-almoco-batata', m.almoco.batataDoceProntaG);
  setVal('nutri-almoco-legumes', m.almoco.legumesProntoG);

  setVal('nutri-tarde-desc', m.tarde.descricao);
  setVal('nutri-tarde-frutas', m.tarde.frutas);
  setVal('nutri-tarde-yopro', m.tarde.yopro);
  setVal('nutri-tarde-whey', m.tarde.wheyG);
  setVal('nutri-tarde-leite', m.tarde.leiteEmPoG);

  setVal('nutri-noite-desc', m.noite.descricao);
  setVal('nutri-noite-paes', m.noite.paes);
  setVal('nutri-noite-carne', m.noite.carneProntaG);
  setVal('nutri-noite-ovos', m.noite.ovos);
  setVal('nutri-noite-arroz', m.noite.arrozProntoG);
  setVal('nutri-noite-feijao', m.noite.feijaoProntoG);
  setVal('nutri-noite-macarrao', m.noite.macarraoProntoG);
  setVal('nutri-noite-batata', m.noite.batataDoceProntaG);
  setVal('nutri-noite-legumes', m.noite.legumesProntoG);

  setDiaryFeedback(feedbackMsg || '', /^✅/.test(feedbackMsg || '') ? 'success' : (/^⚠️/.test(feedbackMsg || '') ? 'error' : 'info'));
}

function openNutritionDiaryModal(profileId, parsedOverride = null, sourceOverride = null, feedbackMsg = '', photoOverride = undefined, pagesOverride = undefined, sourceTypeOverride = '') {
  const ns = getNutritionState(state);
  const current = ns.byId[profileId] || ns.profiles[0];
  if (!current) return;

  const titleEl = document.getElementById('nutrition-diary-modal-title');
  if (titleEl) titleEl.textContent = `${current.avatar} Plano Alimentar — ${current.nome}`;

  const personInput = document.getElementById('nutrition-diary-person');
  if (personInput) personInput.value = current.id;

  const tabsContainer = document.getElementById('modal-person-tabs');
  if (tabsContainer) {
    if (ns.profiles.length > 1) {
      tabsContainer.style.display = 'flex';
      tabsContainer.innerHTML = ns.profiles.map(p => `
        <button type="button" class="btn btn-xs ${p.id === current.id ? 'btn-primary' : 'btn-secondary'}" data-modal-switch-person="${p.id}" style="flex: 1; min-width: 120px; justify-content: center; font-weight: 800;">
          ${p.avatar} ${escapeHtml(p.nome)}
        </button>
      `).join('');
    } else {
      tabsContainer.style.display = 'none';
      tabsContainer.innerHTML = '';
    }
  }

  const resolvedPhoto = photoOverride !== undefined ? photoOverride : (current.photo || '');
  const resolvedPages = pagesOverride !== undefined ? pagesOverride : (current.pages || (resolvedPhoto ? [resolvedPhoto] : []));
  const resolvedType = sourceTypeOverride || current.sourceType || '';

  if (parsedOverride) {
    fillDiaryModalFields(
      parsedOverride.meals,
      parsedOverride.rawText,
      sourceOverride || '',
      feedbackMsg,
      resolvedPhoto,
      resolvedPages,
      resolvedType
    );
  } else {
    fillDiaryModalFields(
      current.meals,
      current.rawText || '',
      current.sourceName || '',
      feedbackMsg,
      resolvedPhoto,
      resolvedPages,
      resolvedType
    );
  }

  openModal('modal-nutrition-diary');
}

function persistUploadedNutritionPlan(profileId, { sourceName, sourceType, rawText, photo, pages, meals }) {
  const idx = state.profiles.findIndex(p => p.id === profileId);
  if (idx === -1) return;
  const current = state.profiles[idx];
  const cleanPages = Array.isArray(pages) && pages.length > 0 ? pages : (photo ? [photo] : []);
  state.profiles[idx] = normalizeProfile({
    ...current,
    sourceName: sourceName || 'Plano da Nutri',
    sourceType: sourceType || (cleanPages.length > 0 ? 'image' : 'manual'),
    rawText: String(rawText || '').slice(0, 8000),
    photo: cleanPages[0] || photo || '',
    pages: cleanPages,
    updatedAt: new Date().toISOString(),
    meals: normalizeMealsShape(meals, current.nome, current.avatar)
  }, idx);
  saveAppState(state);
  renderMarmitasTab();
}

async function handleDashboardFileUpload(file, profileId) {
  if (!file) return;
  const pd = getNutritionState(state).byId[profileId] || getNutritionState(state).profiles[0];
  if (!pd) return;

  showToast(`⏳ Processando plano de ${pd.nome}...`, 'info', 2500);
  try {
    const res = await extractPlanFromUploadedFile(file, pd.nome, (msg) => setDiaryFeedback(msg, 'info'));
    const nextMeals = (res.parsed && res.parsed.detectedMealsCount > 0) ? res.parsed.meals : pd.meals;

    persistUploadedNutritionPlan(pd.id, {
      sourceName: res.sourceName,
      sourceType: res.sourceType,
      rawText: res.rawText || pd.rawText,
      photo: res.photo,
      pages: res.pages,
      meals: nextMeals
    });

    const detected = res.parsed ? res.parsed.detectedMealsCount : 0;
    const feedback = detected > 0
      ? `✅ Arquivo importado (${res.sourceName}): ${detected} refeições reconhecidas automaticamente! Confira ou ajuste os campos abaixo.`
      : `📄 Arquivo anexado (${res.sourceName})! Confira o texto ou ajuste as gramas abaixo.`;

    openNutritionDiaryModal(pd.id, res.parsed || null, res.sourceName, feedback, res.photo, res.pages, res.sourceType);
    showToast(`✅ Plano de ${pd.nome} atualizado!`, 'success', 3500);
  } catch (err) {
    console.error('[Marmitas] Erro ao ler arquivo:', err);
    showToast(err.message || 'Não foi possível ler o arquivo.', 'error', 4500);
    openNutritionDiaryModal(pd.id, null, file.name || '', '⚠️ Não foi possível extrair texto automático deste arquivo. Tente outra foto ou preencha manualmente abaixo.');
  }
}

async function handleOnboardingFileUpload(file) {
  if (!file) return;
  syncOnboardingStep2InputsToDraft();
  const draft = onboardingDrafts[onboardingActiveIdx];
  if (!draft) return;

  onboardingFeedback = { message: '⏳ Lendo arquivo do plano alimentar...', type: 'info' };
  renderOnboardingView();

  try {
    const res = await extractPlanFromUploadedFile(file, draft.nome, (msg) => {
      const fbEl = document.getElementById('onb-parse-feedback');
      if (fbEl) {
        fbEl.textContent = msg;
        fbEl.style.color = '#0f766e';
      }
    });

    draft.sourceName = res.sourceName;
    draft.sourceType = res.sourceType;
    draft.rawText = res.rawText;
    draft.photo = res.photo;
    draft.pages = res.pages;
    if (res.parsed && res.parsed.detectedMealsCount > 0) {
      draft.meals = normalizeMealsShape(res.parsed.meals, draft.nome, draft.avatar);
      onboardingFeedback = {
        message: `✅ ${res.parsed.detectedMealsCount} refeições reconhecidas automaticamente de "${res.sourceName}"! Confira ou ajuste abaixo.`,
        type: 'success'
      };
    } else {
      onboardingFeedback = {
        message: `📄 Arquivo "${res.sourceName}" anexado! Confira o texto ou preencha as quantidades manualmente abaixo.`,
        type: 'info'
      };
    }
    renderOnboardingView();
    showToast('✅ Arquivo processado!', 'success', 2500);
  } catch (err) {
    onboardingFeedback = {
      message: `⚠️ ${err.message || 'Não foi possível ler automaticamente. Preencha manualmente abaixo.'}`,
      type: 'error'
    };
    renderOnboardingView();
  }
}

function renderProfileManagerModal() {
  const body = document.getElementById('profile-manager-body');
  if (!body) return;
  const profiles = state.profiles || [];

  body.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 0.75rem;">
      <p style="font-size: 0.78rem; color: var(--text-muted); margin: 0;">
        Edite seu nome, adicione mais pessoas ao planejamento ou reinicie o aplicativo para um novo usuário.
      </p>

      ${profiles.map((p, idx) => `
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.6rem;">
          <span style="font-size: 1.3rem;">${p.avatar}</span>
          <input type="text" class="form-control" data-pm-name="${p.id}" value="${escapeHtml(p.nome)}" style="flex: 1; min-width: 140px;" />
          <div style="display: flex; gap: 0.2rem;">
            ${['👤', '🧑‍🍳', '🥗', '💪', '👩‍💼', '👨‍💻'].map(av => `
              <button type="button" class="btn btn-xs ${p.avatar === av ? 'btn-primary' : 'btn-secondary'}" data-pm-avatar="${p.id}:${av}" style="padding: 0.18rem 0.35rem;">${av}</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-xs btn-primary" data-pm-save="${p.id}" style="font-weight: 800;">💾</button>
          ${profiles.length > 1 ? `
            <button type="button" class="btn btn-xs btn-secondary" data-pm-remove="${p.id}" style="color: #b91c1c;" title="Remover pessoa">🗑️</button>
          ` : ''}
        </div>
      `).join('')}

      <form id="form-pm-add-person" style="display: flex; gap: 0.4rem; flex-wrap: wrap; border-top: 1px solid var(--border-subtle); padding-top: 0.75rem;">
        <input type="text" id="input-pm-new-name" class="form-control" placeholder="Nome de nova pessoa..." style="flex: 1; min-width: 150px;" required />
        <button type="submit" class="btn btn-xs btn-primary" style="font-weight: 800;">➕ Adicionar Pessoa</button>
      </form>

      <div style="border-top: 1px solid var(--border-subtle); padding-top: 0.75rem; display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
        <button type="button" class="btn btn-xs btn-secondary" id="btn-pm-reset-app" style="color: #b91c1c; font-weight: 700;">
          🔄 Trocar Usuário / Reiniciar App
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-close-modal>Fechar</button>
      </div>
    </div>
  `;
}

// ============================================================
//  INICIALIZAÇÃO DE EVENTOS
// ============================================================

function triggerFilePick(kind, mode, profileId = null) {
  activeUploadTarget = { mode, profileId };
  const map = {
    any: 'input-nutrition-any-active',
    pdf: 'input-nutrition-pdf-active',
    camera: 'input-nutrition-photo-camera-active',
    gallery: 'input-nutrition-photo-gallery-active'
  };
  const input = document.getElementById(map[kind] || map.any);
  if (input) input.click();
}

function initEvents() {
  const root = document.getElementById('tab-marmitas');
  if (!root) return;

  root.addEventListener('click', async (e) => {
    // ---- EVENTOS DO ONBOARDING ----
    const onbAvatarBtn = e.target.closest('[data-onb-avatar]');
    if (onbAvatarBtn) {
      syncOnboardingStep1InputsToDrafts();
      const [idxStr, av] = onbAvatarBtn.getAttribute('data-onb-avatar').split(':');
      const idx = parseInt(idxStr, 10) || 0;
      if (onboardingDrafts[idx]) onboardingDrafts[idx].avatar = av;
      renderOnboardingView();
      return;
    }

    const onbModeBtn = e.target.closest('[data-onb-mode]');
    if (onbModeBtn) {
      syncOnboardingStep1InputsToDrafts();
      const mode = onbModeBtn.getAttribute('data-onb-mode');
      onboardingMultiMode = mode === 'multi';
      if (onboardingMultiMode && onboardingDrafts.length < 2) {
        onboardingDrafts.push({
          id: 'user_2',
          nome: '',
          avatar: '🥗',
          sourceName: '',
          sourceType: '',
          rawText: '',
          photo: '',
          pages: [],
          meals: createEmptyMeals('Pessoa 2', '🥗')
        });
      } else if (!onboardingMultiMode && onboardingDrafts.length > 1) {
        onboardingDrafts = [onboardingDrafts[0]];
      }
      renderOnboardingView();
      return;
    }

    if (e.target.closest('#btn-onb-add-person')) {
      syncOnboardingStep1InputsToDrafts();
      const nextNum = onboardingDrafts.length + 1;
      const av = PROFILE_AVATARS[(nextNum - 1) % PROFILE_AVATARS.length];
      onboardingDrafts.push({
        id: `user_${Date.now()}`,
        nome: '',
        avatar: av,
        sourceName: '',
        sourceType: '',
        rawText: '',
        photo: '',
        pages: [],
        meals: createEmptyMeals(`Pessoa ${nextNum}`, av)
      });
      renderOnboardingView();
      return;
    }

    const onbRemoveBtn = e.target.closest('[data-onb-remove-person]');
    if (onbRemoveBtn) {
      syncOnboardingStep1InputsToDrafts();
      const idx = parseInt(onbRemoveBtn.getAttribute('data-onb-remove-person'), 10);
      if (idx > 0 && onboardingDrafts.length > 2) {
        onboardingDrafts.splice(idx, 1);
        renderOnboardingView();
      }
      return;
    }

    if (e.target.closest('#btn-onb-restore-backup')) {
      document.getElementById('input-import-backup-json')?.click();
      return;
    }

    if (e.target.closest('#btn-onb-next-step')) {
      syncOnboardingStep1InputsToDrafts();
      const primaryName = onboardingDrafts[0]?.nome?.trim();
      if (!primaryName) {
        showToast('Por favor, informe seu nome para continuar.', 'error');
        document.getElementById('onb-primary-name')?.focus();
        return;
      }
      if (onboardingMultiMode) {
        onboardingDrafts.forEach((d, idx) => {
          if (!d.nome.trim()) d.nome = `Pessoa ${idx + 1}`;
        });
      }
      const usedIds = [];
      onboardingDrafts.forEach((d) => {
        d.id = makeProfileId(d.nome, usedIds);
        usedIds.push(d.id);
        d.meals.nome = d.nome;
        d.meals.avatar = d.avatar;
      });
      onboardingStep = 2;
      onboardingActiveIdx = 0;
      onboardingFeedback = { message: '', type: 'info' };
      renderOnboardingView();
      return;
    }

    if (e.target.closest('#btn-onb-back-step') || e.target.closest('#btn-onb-back-pill')) {
      syncOnboardingStep2InputsToDraft();
      onboardingStep = 1;
      renderOnboardingView();
      return;
    }

    const onbSwitchIdxBtn = e.target.closest('[data-onb-switch-idx]');
    if (onbSwitchIdxBtn) {
      syncOnboardingStep2InputsToDraft();
      const nextIdx = parseInt(onbSwitchIdxBtn.getAttribute('data-onb-switch-idx'), 10) || 0;
      onboardingActiveIdx = Math.max(0, Math.min(onboardingDrafts.length - 1, nextIdx));
      onboardingFeedback = { message: '', type: 'info' };
      renderOnboardingView();
      return;
    }

    const onbPickBtn = e.target.closest('[data-onb-pick]');
    if (onbPickBtn) {
      triggerFilePick(onbPickBtn.getAttribute('data-onb-pick'), 'onboarding', null);
      return;
    }

    if (e.target.closest('#btn-onb-view-photo')) {
      const d = onboardingDrafts[onboardingActiveIdx];
      if (d && (d.pages?.length || d.photo)) {
        openPlanPhotoViewer(null, 0, d.pages?.length ? d.pages : [d.photo], d.nome || 'Meu Plano');
      }
      return;
    }

    if (e.target.closest('#btn-onb-remove-photo')) {
      syncOnboardingStep2InputsToDraft();
      const d = onboardingDrafts[onboardingActiveIdx];
      if (d) {
        d.photo = '';
        d.pages = [];
        d.sourceName = '';
        d.sourceType = '';
      }
      renderOnboardingView();
      return;
    }

    if (e.target.closest('#btn-onb-fill-example')) {
      const d = onboardingDrafts[onboardingActiveIdx];
      if (d) {
        d.meals = createExampleMeals(d.nome, d.avatar);
        d.sourceName = 'Plano Exemplo';
        d.sourceType = 'manual';
        onboardingFeedback = { message: '✨ Plano exemplo preenchido! Você pode editar qualquer quantidade abaixo.', type: 'success' };
        renderOnboardingView();
      }
      return;
    }

    if (e.target.closest('#btn-onb-parse-text')) {
      const rawEl = document.getElementById('onb-raw-text');
      const text = rawEl ? rawEl.value : '';
      const d = onboardingDrafts[onboardingActiveIdx];
      if (!text.trim()) {
        showToast('Cole o texto do seu plano antes de reconhecer.', 'info');
        return;
      }
      const parsed = parseNutritionDiaryText(text, { personName: d?.nome || '' });
      if (d) {
        d.rawText = text;
        d.sourceName = d.sourceName || 'Texto da Nutri';
        d.sourceType = d.sourceType || 'text';
        d.meals = normalizeMealsShape(parsed.meals, d.nome, d.avatar);
      }
      onboardingFeedback = parsed.detectedMealsCount > 0
        ? { message: `✅ ${parsed.detectedMealsCount} refeições reconhecidas do texto! Confira os campos abaixo.`, type: 'success' }
        : { message: 'ℹ️ Texto processado. Preencha ou ajuste os campos abaixo se necessário.', type: 'info' };
      renderOnboardingView();
      return;
    }

    if (e.target.closest('#btn-onb-finish')) {
      syncOnboardingStep2InputsToDraft();
      const hasAnyValid = onboardingDrafts.some(d => hasAnyMealQuantity(d.meals) || d.photo || d.rawText.trim());
      if (!hasAnyValid) {
        showToast('Insira seu plano (PDF, Foto ou preencha ao menos uma refeição — ou clique em "Usar plano exemplo").', 'error', 4200);
        return;
      }
      state.profiles = onboardingDrafts.map((d, idx) => normalizeProfile({
        ...d,
        sourceName: d.sourceName || (d.photo ? 'Foto/PDF da Nutri' : 'Inserido manualmente'),
        sourceType: d.sourceType || (d.photo ? 'image' : 'manual'),
        updatedAt: new Date().toISOString()
      }, idx));
      state.onboardingCompleted = true;
      state.activePerson = 'all';
      saveAppState(state);
      playTaskCompleteSound(state?.settings?.soundEnabled);
      renderMarmitasTab();
      showToast('🎉 Tudo pronto! Suas marmitas e lista de compras foram montadas.', 'success', 3800);
      return;
    }

    // ---- EVENTOS DO DASHBOARD ----
    const pickUploadBtn = e.target.closest('[data-pick-upload]');
    if (pickUploadBtn) {
      const [kind, profileId] = pickUploadBtn.getAttribute('data-pick-upload').split(':');
      triggerFilePick(kind, 'dashboard', profileId);
      return;
    }

    if (e.target.closest('#btn-open-profile-manager')) {
      renderProfileManagerModal();
      openModal('modal-profile-manager');
      return;
    }

    const editDiaryBtn = e.target.closest('[data-marmitas-edit-diary]');
    if (editDiaryBtn) {
      const pk = editDiaryBtn.getAttribute('data-marmitas-edit-diary');
      playSubtleClick(state?.settings?.soundEnabled);
      openNutritionDiaryModal(pk);
      return;
    }

    const viewPhotoBtn = e.target.closest('[data-marmitas-view-photo]');
    if (viewPhotoBtn) {
      const pk = viewPhotoBtn.getAttribute('data-marmitas-view-photo');
      playSubtleClick(state?.settings?.soundEnabled);
      openPlanPhotoViewer(pk, 0);
      return;
    }

    const toggleRawBtn = e.target.closest('[data-marmitas-toggle-raw]');
    if (toggleRawBtn) {
      const pk = toggleRawBtn.getAttribute('data-marmitas-toggle-raw');
      currentExpandedRaw[pk] = !currentExpandedRaw[pk];
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const quickPresetBtn = e.target.closest('[data-marmitas-quick-preset]');
    if (quickPresetBtn) {
      const [pk, preset] = (quickPresetBtn.getAttribute('data-marmitas-quick-preset') || '').split(':');
      const box = root.querySelector(`[data-quick-edit-box="${pk}"]`);
      if (!box) return;
      const setField = (mealField, val) => {
        const input = box.querySelector(`[data-quick-field="${mealField}"]`);
        if (input) input.value = String(val);
      };
      const cur = getNutritionState(state).byId[pk];
      const baseCarb = cur ? (cur.meals.almoco.arrozProntoG || cur.meals.almoco.macarraoProntoG || cur.meals.almoco.batataDoceProntaG || 100) : 100;
      if (preset === 'trocar_macarrao') {
        setField('almoco.arrozProntoG', 0);
        setField('almoco.macarraoProntoG', baseCarb + 20);
        setField('almoco.batataDoceProntaG', 0);
      } else if (preset === 'trocar_batata') {
        setField('almoco.arrozProntoG', 0);
        setField('almoco.macarraoProntoG', 0);
        setField('almoco.batataDoceProntaG', baseCarb + 30);
      } else if (preset === 'manha_ovos') {
        setField('manha.ovos', 2);
        setField('manha.queijoG', 0);
      } else if (preset === 'manha_queijo') {
        setField('manha.ovos', 0);
        setField('manha.queijoG', 40);
      }
      playSubtleClick(state?.settings?.soundEnabled);
      showToast('⚡ Substituição aplicada nos campos! Clique em Salvar para confirmar.', 'info', 2200);
      return;
    }

    const personBtn = e.target.closest('[data-marmitas-person]');
    if (personBtn) {
      state.activePerson = personBtn.getAttribute('data-marmitas-person') || 'all';
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const quickEditBtn = e.target.closest('[data-marmitas-quick-edit]');
    if (quickEditBtn) {
      const pk = quickEditBtn.getAttribute('data-marmitas-quick-edit');
      currentExpandedRaw[`quickEdit_${pk}`] = !currentExpandedRaw[`quickEdit_${pk}`];
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const quickSaveBtn = e.target.closest('[data-marmitas-quick-save]');
    if (quickSaveBtn) {
      const pk = quickSaveBtn.getAttribute('data-marmitas-quick-save');
      const box = root.querySelector(`[data-quick-edit-box="${pk}"]`);
      const curPerson = getNutritionState(state).byId[pk];
      if (!box || !curPerson) return;

      const readNum = (mealKey, fieldKey) => {
        const input = box.querySelector(`[data-quick-field="${mealKey}.${fieldKey}"]`);
        const val = parseFloat(input ? input.value : 0);
        return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
      };

      const nextMeals = normalizeMealsShape({
        nome: curPerson.nome,
        avatar: curPerson.avatar,
        manha: {
          paes: readNum('manha', 'paes'),
          frutas: readNum('manha', 'frutas'),
          ovos: readNum('manha', 'ovos'),
          queijoG: readNum('manha', 'queijoG'),
          requeijaoG: readNum('manha', 'requeijaoG')
        },
        almoco: {
          arrozProntoG: readNum('almoco', 'arrozProntoG'),
          feijaoProntoG: readNum('almoco', 'feijaoProntoG'),
          carneProntaG: readNum('almoco', 'carneProntaG'),
          macarraoProntoG: readNum('almoco', 'macarraoProntoG'),
          batataDoceProntaG: readNum('almoco', 'batataDoceProntaG'),
          legumesProntoG: readNum('almoco', 'legumesProntoG')
        },
        tarde: {
          frutas: readNum('tarde', 'frutas'),
          yopro: readNum('tarde', 'yopro'),
          wheyG: readNum('tarde', 'wheyG'),
          leiteEmPoG: readNum('tarde', 'leiteEmPoG')
        },
        noite: {
          paes: readNum('noite', 'paes'),
          carneProntaG: readNum('noite', 'carneProntaG'),
          arrozProntoG: readNum('noite', 'arrozProntoG'),
          feijaoProntoG: readNum('noite', 'feijaoProntoG'),
          ovos: readNum('noite', 'ovos'),
          macarraoProntoG: curPerson.meals.noite.macarraoProntoG || 0,
          batataDoceProntaG: curPerson.meals.noite.batataDoceProntaG || 0,
          legumesProntoG: curPerson.meals.noite.legumesProntoG || 0
        }
      }, curPerson.nome, curPerson.avatar);

      const descs = buildAutoMealDescriptions(nextMeals);
      nextMeals.manha.descricao = descs.manha;
      nextMeals.almoco.descricao = descs.almoco;
      nextMeals.tarde.descricao = descs.tarde;
      nextMeals.noite.descricao = descs.noite;

      currentExpandedRaw[`quickEdit_${pk}`] = false;
      persistUploadedNutritionPlan(pk, {
        sourceName: curPerson.sourceName || 'Editado no card',
        sourceType: curPerson.sourceType || 'manual',
        rawText: curPerson.rawText || '',
        photo: curPerson.photo || '',
        pages: curPerson.pages || [],
        meals: nextMeals
      });
      showToast(`✅ Cardápio de ${curPerson.nome} atualizado!`, 'success');
      return;
    }

    const meatModeBtn = e.target.closest('[data-marmitas-meat-mode]');
    if (meatModeBtn) {
      const mode = meatModeBtn.getAttribute('data-marmitas-meat-mode') || 'padrao';
      if (mode === 'almoco_frango_janta_bovina') {
        state.calcOpts.meatSplit = { mode, splitByMeal: true, almoco: { mode: 'so_frango' }, jantar: { mode: 'so_bovina' } };
      } else if (mode === 'almoco_bovina_janta_frango') {
        state.calcOpts.meatSplit = { mode, splitByMeal: true, almoco: { mode: 'so_bovina' }, jantar: { mode: 'so_frango' } };
      } else if (mode === 'split_meal') {
        const cur = state.calcOpts.meatSplit || {};
        state.calcOpts.meatSplit = { mode: 'split_meal', splitByMeal: true, almoco: cur.almoco || { mode: 'so_frango' }, jantar: cur.jantar || { mode: 'so_bovina' } };
      } else {
        state.calcOpts.meatSplit = { mode, splitByMeal: false };
      }
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const mealMeatPresetBtn = e.target.closest('[data-marmitas-meal-meat-preset]');
    if (mealMeatPresetBtn) {
      const [mealKey, presetMode] = (mealMeatPresetBtn.getAttribute('data-marmitas-meal-meat-preset') || '').split(':');
      const cur = state.calcOpts.meatSplit || {};
      const next = { mode: 'split_meal', splitByMeal: true, almoco: cur.almoco || { mode: 'so_frango' }, jantar: cur.jantar || { mode: 'so_bovina' } };
      if (mealKey === 'almoco' || mealKey === 'jantar') next[mealKey] = { mode: presetMode || 'so_frango' };
      state.calcOpts.meatSplit = next;
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const mealMeatStepBtn = e.target.closest('[data-marmitas-meal-meat-step]');
    if (mealMeatStepBtn) {
      const [mealKey, meatType, deltaStr] = (mealMeatStepBtn.getAttribute('data-marmitas-meal-meat-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const cur = state.calcOpts.meatSplit || {};
      const curAlmoco = resolveMeatDaysSplit(state.calcOpts.period, cur.almoco || { mode: 'so_frango' });
      const curJantar = resolveMeatDaysSplit(state.calcOpts.period, cur.jantar || { mode: 'so_bovina' });
      const target = mealKey === 'jantar' ? curJantar : curAlmoco;
      const updated = { mode: 'custom', bovinaDays: target.bovinaDays, frangoDays: target.frangoDays, suinaDays: target.suinaDays };
      if (meatType === 'bovina') updated.bovinaDays = Math.max(0, updated.bovinaDays + delta);
      else if (meatType === 'frango') updated.frangoDays = Math.max(0, updated.frangoDays + delta);
      else if (meatType === 'suina') updated.suinaDays = Math.max(0, updated.suinaDays + delta);
      state.calcOpts.meatSplit = { mode: 'split_meal', splitByMeal: true, almoco: mealKey === 'almoco' ? updated : curAlmoco, jantar: mealKey === 'jantar' ? updated : curJantar };
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const meatStepBtn = e.target.closest('[data-marmitas-meat-step]');
    if (meatStepBtn) {
      const [meatType, deltaStr] = (meatStepBtn.getAttribute('data-marmitas-meat-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curSplit = resolveMeatDaysSplit(state.calcOpts.period, state.calcOpts.meatSplit);
      const next = { mode: 'custom', bovinaDays: curSplit.bovinaDays, frangoDays: curSplit.frangoDays, suinaDays: curSplit.suinaDays };
      if (meatType === 'bovina') next.bovinaDays = Math.max(0, next.bovinaDays + delta);
      else if (meatType === 'frango') next.frangoDays = Math.max(0, next.frangoDays + delta);
      else if (meatType === 'suina') next.suinaDays = Math.max(0, next.suinaDays + delta);
      const sumDays = next.bovinaDays + next.frangoDays + next.suinaDays;
      state.calcOpts.period = sumDays > 0 ? sumDays : 1;
      if (sumDays === 0) next.bovinaDays = 1;
      state.calcOpts.meatSplit = next;
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const carbModeBtn = e.target.closest('[data-marmitas-carb-mode]');
    if (carbModeBtn) {
      state.calcOpts.carbSplit = { mode: carbModeBtn.getAttribute('data-marmitas-carb-mode') || 'padrao' };
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const carbStepBtn = e.target.closest('[data-marmitas-carb-step]');
    if (carbStepBtn) {
      const [carbType, deltaStr] = (carbStepBtn.getAttribute('data-marmitas-carb-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curSplit = resolveCarbDaysSplit(state.calcOpts.period, state.calcOpts.carbSplit);
      const next = { mode: 'custom', arrozDays: curSplit.arrozDays, macarraoDays: curSplit.macarraoDays, batataDoceDays: curSplit.batataDoceDays };
      if (carbType === 'arroz') next.arrozDays = Math.max(0, next.arrozDays + delta);
      else if (carbType === 'macarrao') next.macarraoDays = Math.max(0, next.macarraoDays + delta);
      else if (carbType === 'batata_doce') next.batataDoceDays = Math.max(0, next.batataDoceDays + delta);
      const sumDays = next.arrozDays + next.macarraoDays + next.batataDoceDays;
      state.calcOpts.period = sumDays > 0 ? sumDays : 1;
      if (sumDays === 0) next.arrozDays = 1;
      state.calcOpts.carbSplit = next;
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const breadModeBtn = e.target.closest('[data-marmitas-bread-mode]');
    if (breadModeBtn) {
      state.calcOpts.breadOpt = { mode: breadModeBtn.getAttribute('data-marmitas-bread-mode') || 'padrao' };
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const breadStepBtn = e.target.closest('[data-marmitas-bread-step]');
    if (breadStepBtn) {
      const [profileId, deltaStr] = (breadStepBtn.getAttribute('data-marmitas-bread-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curBread = resolveBreadPlan(state.calcOpts.period, state.profiles, state.activePerson, state.calcOpts.breadOpt, state.calcOpts.scope);
      const byPerson = { ...curBread.byPerson };
      byPerson[profileId] = Math.max(0, (byPerson[profileId] || 0) + delta);
      state.calcOpts.breadOpt = { mode: 'custom', byPerson };
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const hortiToggleBtn = e.target.closest('[data-marmitas-horti-toggle]');
    if (hortiToggleBtn) {
      const hortiId = hortiToggleBtn.getAttribute('data-marmitas-horti-toggle');
      const curSet = new Set(Array.isArray(state.calcOpts.selectedHortifruti) ? state.calcOpts.selectedHortifruti : DEFAULT_HORTIFRUTI_IDS);
      if (curSet.has(hortiId)) curSet.delete(hortiId);
      else curSet.add(hortiId);
      state.calcOpts.selectedHortifruti = Array.from(curSet);
      saveAppState(state);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const calcModeBtn = e.target.closest('[data-marmitas-calc-mode]');
    if (calcModeBtn) {
      state.calcOpts.calcMode = calcModeBtn.getAttribute('data-marmitas-calc-mode') === 'especifico' ? 'especifico' : 'periodo';
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const periodBtn = e.target.closest('[data-marmitas-period]');
    if (periodBtn) {
      state.calcOpts.period = Math.max(1, Math.min(365, parseInt(periodBtn.getAttribute('data-marmitas-period'), 10) || 7));
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const stepBtn = e.target.closest('[data-marmitas-days-step]');
    if (stepBtn) {
      const delta = parseInt(stepBtn.getAttribute('data-marmitas-days-step'), 10) || 0;
      state.calcOpts.period = Math.max(1, Math.min(365, (state.calcOpts.period || 7) + delta));
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const scopeBtn = e.target.closest('[data-marmitas-scope]');
    if (scopeBtn) {
      state.calcOpts.scope = scopeBtn.getAttribute('data-marmitas-scope') || 'completo';
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const presetBtn = e.target.closest('[data-marmitas-preset]');
    if (presetBtn) {
      const preset = presetBtn.getAttribute('data-marmitas-preset');
      if (preset === 'todos') state.calcOpts.selectedGroups = [...MARMITAS_ITEM_GROUPS];
      else if (preset === 'marmita') state.calcOpts.selectedGroups = ['carne', 'arroz', 'feijao'];
      else if (preset === 'carne' || preset === 'arroz' || preset === 'feijao') state.calcOpts.selectedGroups = [preset];
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const toggleGroupCard = e.target.closest('[data-marmitas-toggle-group]');
    if (toggleGroupCard) {
      const grp = toggleGroupCard.getAttribute('data-marmitas-toggle-group');
      const cur = new Set(state.calcOpts.selectedGroups || MARMITAS_ITEM_GROUPS);
      if (cur.has(grp)) cur.delete(grp);
      else cur.add(grp);
      state.calcOpts.selectedGroups = Array.from(cur);
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const specItemBtn = e.target.closest('[data-marmitas-spec-item]');
    if (specItemBtn) {
      state.calcOpts.specificItem = specItemBtn.getAttribute('data-marmitas-spec-item') || 'carne_vermelha';
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const specDirBtn = e.target.closest('[data-marmitas-spec-dir]');
    if (specDirBtn) {
      state.calcOpts.specificDirection = specDirBtn.getAttribute('data-marmitas-spec-dir') || 'pronto_para_cru';
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    const specPresetBtn = e.target.closest('[data-marmitas-spec-preset]');
    if (specPresetBtn) {
      state.calcOpts.specificGrams = Math.max(1, parseInt(specPresetBtn.getAttribute('data-marmitas-spec-preset'), 10) || 500);
      saveAppState(state);
      renderMarmitasTab();
      return;
    }

    if (e.target.closest('#btn-marmitas-reset-prep')) {
      state.prepChecklist = {};
      saveAppState(state);
      renderMarmitasTab();
      showToast('🔄 Checklist reiniciado para nova fornada!');
      return;
    }

    if (e.target.closest('#btn-send-hortifruti-to-market')) {
      const plan = calculateMarmitasPlan(state.calcOpts.period, 'completo', state.profiles, COOKING_FACTORS, state.activePerson, ['paes_frutas'], state.calcOpts.meatSplit, state.calcOpts.selectedHortifruti, state.calcOpts.carbSplit, state.calcOpts.breadOpt);
      const hortiOnly = (plan.allShoppingItems || []).filter(it => it && it.hortiId);
      upsertShoppingItems(hortiOnly, `🥗🍌 ${hortiOnly.length} itens de hortifrúti adicionados à lista!`);
      return;
    }

    if (e.target.closest('#btn-send-marmitas-to-market')) {
      const plan = calculateMarmitasPlan(state.calcOpts.period, state.calcOpts.scope, state.profiles, COOKING_FACTORS, state.activePerson, state.calcOpts.selectedGroups, state.calcOpts.meatSplit, state.calcOpts.selectedHortifruti, state.calcOpts.carbSplit, state.calcOpts.breadOpt);
      upsertShoppingItems(plan.shoppingItems, `🛒 ${plan.shoppingItems.length} itens adicionados à Lista de Mercado!`);
      return;
    }

    if (e.target.closest('#btn-send-specific-to-market')) {
      const res = calculateCustomQuantityConversion({ item: state.calcOpts.specificItem, mode: state.calcOpts.specificDirection, grams: state.calcOpts.specificGrams, meals: state.profiles, factors: COOKING_FACTORS, person: state.activePerson });
      upsertShoppingItems([res.shoppingItem], `🛒 ${res.label} adicionado à Lista de Mercado!`);
      return;
    }

    // ---- EVENTOS DA LISTA DE MERCADO (CRUD + FILTRO + WHATSAPP) ----
    const quickStapleBtn = e.target.closest('[data-cart-quick-staple]');
    if (quickStapleBtn) {
      const idx = parseInt(quickStapleBtn.getAttribute('data-cart-quick-staple'), 10);
      const st = QUICK_ADD_STAPLES[idx];
      if (st) {
        upsertShoppingItems([{
          name: st.name,
          title: `${st.icon} ${st.name}`,
          quantity: st.quantity,
          category: st.category,
          notes: 'Item próprio',
          isCustom: true
        }], `✅ ${st.name} adicionado à lista!`);
      }
      return;
    }

    const filterBtn = e.target.closest('[data-cart-filter]');
    if (filterBtn) {
      shoppingListFilter = filterBtn.getAttribute('data-cart-filter') || 'all';
      renderShoppingListPanel();
      return;
    }

    const labelToggle = e.target.closest('[data-cart-label-toggle]');
    if (labelToggle) {
      const id = labelToggle.getAttribute('data-cart-label-toggle');
      const item = (state.compras || []).find(i => i.id === id);
      if (item) {
        item.bought = !item.bought;
        saveAppState(state);
        renderShoppingListPanel();
      }
      return;
    }

    const editCartBtn = e.target.closest('[data-cart-edit]');
    if (editCartBtn) {
      editingCartItemId = editCartBtn.getAttribute('data-cart-edit');
      renderShoppingListPanel();
      return;
    }

    const editCancelBtn = e.target.closest('[data-cart-edit-cancel]');
    if (editCancelBtn) {
      editingCartItemId = null;
      renderShoppingListPanel();
      return;
    }

    const editSaveBtn = e.target.closest('[data-cart-edit-save]');
    if (editSaveBtn) {
      const id = editSaveBtn.getAttribute('data-cart-edit-save');
      const box = root.querySelector(`[data-cart-edit-box="${id}"]`);
      const item = (state.compras || []).find(i => i.id === id);
      if (box && item) {
        const nextName = box.querySelector('[data-edit-field="name"]')?.value.trim();
        const nextQty = box.querySelector('[data-edit-field="quantity"]')?.value.trim();
        const nextCat = box.querySelector('[data-edit-field="category"]')?.value || 'mercado';
        const nextNotes = box.querySelector('[data-edit-field="notes"]')?.value.trim() || '';
        if (nextName) {
          item.name = nextName;
          item.title = nextName;
          item.quantity = nextQty || '1 un';
          item.category = nextCat;
          item.notes = nextNotes;
          item.edited = true;
          editingCartItemId = null;
          saveAppState(state);
          renderShoppingListPanel();
          showToast('💾 Item atualizado!', 'success', 2000);
        }
      }
      return;
    }

    const rmBtn = e.target.closest('[data-cart-remove]');
    if (rmBtn) {
      const id = rmBtn.getAttribute('data-cart-remove');
      state.compras = (state.compras || []).filter(i => i.id !== id);
      if (editingCartItemId === id) editingCartItemId = null;
      saveAppState(state);
      renderShoppingListPanel();
      return;
    }

    if (e.target.closest('#btn-clear-bought-items')) {
      state.compras = (state.compras || []).filter(i => !i.bought);
      saveAppState(state);
      renderShoppingListPanel();
      showToast('🧹 Itens comprados removidos.');
      return;
    }

    if (e.target.closest('#btn-clear-all-items')) {
      if (confirm('Deseja limpar toda a lista de mercado?')) {
        state.compras = [];
        editingCartItemId = null;
        saveAppState(state);
        renderShoppingListPanel();
      }
      return;
    }

    if (e.target.closest('#btn-copy-whatsapp-list')) {
      const lines = ['🍱 *Lista de Mercado — Marmitas & Nutri*'];
      for (const it of (state.compras || [])) {
        lines.push(`${it.bought ? '✅' : '⬜'} *${it.title || it.name}* — ${it.quantity || '1 un'}`);
      }
      const txt = lines.join('\n');
      try {
        await navigator.clipboard.writeText(txt);
        showToast('📋 Lista copiada para colar no WhatsApp!', 'success');
      } catch (err) {
        window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
      }
      return;
    }
  });

  // Submissão do formulário de item próprio na lista de mercado
  root.addEventListener('submit', (e) => {
    if (e.target.id === 'form-shopping-add-custom') {
      e.preventDefault();
      const nameEl = document.getElementById('input-custom-item-name');
      const qtyEl = document.getElementById('input-custom-item-qty');
      const catEl = document.getElementById('input-custom-item-cat');
      const notesEl = document.getElementById('input-custom-item-notes');

      const name = nameEl ? nameEl.value.trim() : '';
      if (!name) return;

      upsertShoppingItems([{
        name,
        title: name,
        quantity: (qtyEl && qtyEl.value.trim()) ? qtyEl.value.trim() : '1 un',
        category: catEl ? catEl.value : 'mercado',
        notes: notesEl ? notesEl.value.trim() : '',
        isCustom: true
      }], `✅ "${name}" adicionado à lista!`);
    }
  });

  root.addEventListener('change', (e) => {
    if (e.target.hasAttribute('data-marmitas-prep-check')) {
      const stepId = e.target.getAttribute('data-marmitas-prep-check');
      if (!state.prepChecklist) state.prepChecklist = {};
      if (e.target.checked) {
        state.prepChecklist[stepId] = true;
        playTaskCompleteSound(state?.settings?.soundEnabled);
      } else {
        delete state.prepChecklist[stepId];
      }
      saveAppState(state);
      renderMarmitasTab();
      return;
    }
    if (e.target.hasAttribute('data-cart-toggle')) {
      const id = e.target.getAttribute('data-cart-toggle');
      const item = (state.compras || []).find(i => i.id === id);
      if (item) {
        item.bought = !!e.target.checked;
        saveAppState(state);
        renderShoppingListPanel();
      }
      return;
    }
    if (e.target.id === 'input-marmitas-custom-days') {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val) && val >= 1) {
        state.calcOpts.period = Math.min(365, val);
        saveAppState(state);
        renderMarmitasTab();
      }
    }
    if (e.target.id === 'input-marmitas-custom-bread') {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val) && val >= 0) {
        state.calcOpts.breadOpt = { mode: 'custom', totalPaes: Math.min(500, val) };
        saveAppState(state);
        renderMarmitasTab();
      }
    }
    if (e.target.id === 'input-marmitas-specific-grams') {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val) && val >= 1) {
        state.calcOpts.specificGrams = Math.min(50000, val);
        saveAppState(state);
        renderMarmitasTab();
      }
    }
  });

  // Drag & Drop (Onboarding Step 2 e Cards do Dashboard)
  root.addEventListener('dragover', (e) => {
    const dz = e.target.closest('[data-plan-dropzone], [data-onb-dropzone]');
    if (dz) {
      e.preventDefault();
      dz.style.borderColor = '#15803d';
      dz.style.background = 'rgba(22, 163, 74, 0.1)';
    }
  });
  root.addEventListener('dragleave', (e) => {
    const dz = e.target.closest('[data-plan-dropzone], [data-onb-dropzone]');
    if (dz && !dz.contains(e.relatedTarget)) {
      dz.style.borderColor = '';
      dz.style.background = '';
    }
  });
  root.addEventListener('drop', async (e) => {
    const onbDz = e.target.closest('[data-onb-dropzone]');
    if (onbDz) {
      e.preventDefault();
      onbDz.style.borderColor = '';
      onbDz.style.background = '';
      const file = e.dataTransfer?.files?.[0];
      if (file) await handleOnboardingFileUpload(file);
      return;
    }
    const dz = e.target.closest('[data-plan-dropzone]');
    if (dz) {
      e.preventDefault();
      dz.style.borderColor = '';
      dz.style.background = '';
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        const pk = dz.getAttribute('data-plan-dropzone');
        await handleDashboardFileUpload(file, pk);
      }
    }
  });

  // Inputs ocultos genéricos
  const bindGlobalUpload = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (activeUploadTarget.mode === 'onboarding') {
        await handleOnboardingFileUpload(file);
      } else {
        await handleDashboardFileUpload(file, activeUploadTarget.profileId);
      }
    });
  };
  ['input-nutrition-any-active', 'input-nutrition-pdf-active', 'input-nutrition-photo-camera-active', 'input-nutrition-photo-gallery-active'].forEach(bindGlobalUpload);

  // Inputs ocultos do Modal do Diário
  const bindModalUpload = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const pk = document.getElementById('nutrition-diary-person')?.value;
      if (pk) await handleDashboardFileUpload(file, pk);
    });
  };
  ['input-nutrition-any-modal', 'input-nutrition-pdf-modal', 'input-nutrition-photo-camera-modal', 'input-nutrition-photo-gallery-modal'].forEach(bindModalUpload);

  // Eventos do Modal do Plano Alimentar
  const diaryModal = document.getElementById('modal-nutrition-diary');
  if (diaryModal) {
    // Injeta campos de refeição reutilizando o mesmo helper
    const fieldsPlaceholder = diaryModal.querySelector('#form-nutrition-diary');
    if (fieldsPlaceholder) {
      const oldFields = fieldsPlaceholder.querySelectorAll('div[style*="Café da Manhã"], div[style*="Almoço"], div[style*="Lanche da Tarde"], div[style*="Noite"]');
      // Mantemos o HTML estático do modal sincronizado (já possui todos os campos `nutri-*` no index.html!)
    }

    diaryModal.addEventListener('click', (e) => {
      if (e.target === diaryModal || e.target.closest('[data-close-modal]')) {
        closeModal('modal-nutrition-diary');
        return;
      }
      const pickBtn = e.target.closest('[data-pick-file]');
      if (pickBtn) {
        document.getElementById(pickBtn.getAttribute('data-pick-file'))?.click();
        return;
      }
      const switchBtn = e.target.closest('[data-modal-switch-person]');
      if (switchBtn) {
        const pk = switchBtn.getAttribute('data-modal-switch-person');
        playSubtleClick(state?.settings?.soundEnabled);
        openNutritionDiaryModal(pk);
        return;
      }
      const pageThumbBtn = e.target.closest('[data-modal-preview-page]');
      if (pageThumbBtn) {
        const idx = parseInt(pageThumbBtn.getAttribute('data-modal-preview-page'), 10) || 0;
        const img = document.getElementById('nutrition-diary-photo-preview-img');
        if (img && pendingModalPages[idx]) img.src = pendingModalPages[idx];
        return;
      }
      if (e.target.closest('#btn-modal-open-fullscreen-preview') || e.target.closest('#nutrition-diary-preview-click-area')) {
        const pk = document.getElementById('nutrition-diary-person')?.value;
        const srcName = document.getElementById('nutrition-diary-source-name')?.value || '';
        openPlanPhotoViewer(pk, 0, pendingModalPages, srcName);
        return;
      }
      if (e.target.closest('#btn-remove-nutrition-photo')) {
        setDiaryModalPhotoPreview('', []);
        return;
      }
      if (e.target.closest('#btn-parse-nutrition-text')) {
        playSubtleClick(state?.settings?.soundEnabled);
        const rawInput = document.getElementById('nutrition-diary-raw-text');
        const sourceInput = document.getElementById('nutrition-diary-source-name');
        const typeInput = document.getElementById('nutrition-diary-source-type');
        const pk = document.getElementById('nutrition-diary-person')?.value;
        const pd = getNutritionState(state).byId[pk];
        const text = rawInput ? rawInput.value : '';
        if (!text.trim()) {
          showToast('Cole o texto ou suba um PDF/foto antes de reconhecer.', 'info');
          return;
        }
        const parsed = parseNutritionDiaryText(text, { personName: pd?.nome || '' });
        const feedback = parsed.detectedMealsCount > 0
          ? `✅ ${parsed.detectedMealsCount} refeições reconhecidas! Confira os campos abaixo e clique em Salvar.`
          : 'ℹ️ Texto processado. Confira ou ajuste os campos abaixo.';
        fillDiaryModalFields(
          parsed.meals,
          text,
          sourceInput?.value || 'Texto da Nutri',
          feedback,
          undefined,
          undefined,
          typeInput?.value || 'text'
        );
      }
    });

    const modalDropzone = document.getElementById('modal-nutrition-dropzone');
    if (modalDropzone) {
      modalDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        modalDropzone.style.borderColor = '#15803d';
        modalDropzone.style.background = 'rgba(22, 163, 74, 0.14)';
      });
      modalDropzone.addEventListener('dragleave', (e) => {
        if (!modalDropzone.contains(e.relatedTarget)) {
          modalDropzone.style.borderColor = 'rgba(22, 163, 74, 0.38)';
          modalDropzone.style.background = 'rgba(22, 163, 74, 0.06)';
        }
      });
      modalDropzone.addEventListener('drop', async (e) => {
        e.preventDefault();
        modalDropzone.style.borderColor = 'rgba(22, 163, 74, 0.38)';
        modalDropzone.style.background = 'rgba(22, 163, 74, 0.06)';
        const file = e.dataTransfer?.files?.[0];
        const pk = document.getElementById('nutrition-diary-person')?.value;
        if (file && pk) await handleDashboardFileUpload(file, pk);
      });
    }
  }

  const diaryForm = document.getElementById('form-nutrition-diary');
  if (diaryForm) {
    diaryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const str = (id) => document.getElementById(id)?.value.trim() || '';
      const pk = str('nutrition-diary-person');
      const pd = getNutritionState(state).byId[pk];
      if (!pd) return;

      const rawText = str('nutrition-diary-raw-text');
      const sourceType = str('nutrition-diary-source-type') || (pendingModalPages.length > 0 ? 'image' : (rawText ? 'text' : 'manual'));
      const sourceName = str('nutrition-diary-source-name') || (pendingModalPages.length > 0 ? 'Plano da Nutri' : (rawText ? 'Texto da Nutri' : 'Editado manualmente'));
      const nextMeals = readMealFieldsFromDOM('nutri', pd.nome, pd.avatar);

      persistUploadedNutritionPlan(pk, {
        sourceName,
        sourceType,
        rawText,
        photo: pendingModalPhotoDataUrl || '',
        pages: pendingModalPages,
        meals: nextMeals
      });

      closeModal('modal-nutrition-diary');
      showToast(`✅ Plano alimentar de ${pd.nome} salvo!`, 'success', 3500);
    });
  }

  // Modal Gerenciador de Perfis
  const profileModal = document.getElementById('modal-profile-manager');
  if (profileModal) {
    profileModal.addEventListener('click', (e) => {
      if (e.target === profileModal || e.target.closest('[data-close-modal]')) {
        closeModal('modal-profile-manager');
        return;
      }
      const avBtn = e.target.closest('[data-pm-avatar]');
      if (avBtn) {
        const [pid, av] = avBtn.getAttribute('data-pm-avatar').split(':');
        const p = state.profiles.find(pr => pr.id === pid);
        if (p) {
          p.avatar = av;
          p.meals.avatar = av;
          saveAppState(state);
          renderProfileManagerModal();
          renderMarmitasTab();
        }
        return;
      }
      const saveBtn = e.target.closest('[data-pm-save]');
      if (saveBtn) {
        const pid = saveBtn.getAttribute('data-pm-save');
        const input = profileModal.querySelector(`[data-pm-name="${pid}"]`);
        const p = state.profiles.find(pr => pr.id === pid);
        if (p && input && input.value.trim()) {
          p.nome = input.value.trim();
          p.meals.nome = p.nome;
          saveAppState(state);
          renderProfileManagerModal();
          renderMarmitasTab();
          showToast('✅ Nome atualizado!', 'success', 2000);
        }
        return;
      }
      const rmBtn = e.target.closest('[data-pm-remove]');
      if (rmBtn) {
        const pid = rmBtn.getAttribute('data-pm-remove');
        if (state.profiles.length > 1 && confirm('Remover esta pessoa do planejamento?')) {
          state.profiles = state.profiles.filter(pr => pr.id !== pid);
          if (state.activePerson === pid) state.activePerson = 'all';
          saveAppState(state);
          renderProfileManagerModal();
          renderMarmitasTab();
        }
        return;
      }
      if (e.target.closest('#btn-pm-reset-app')) {
        if (confirm('Isso limpará os perfis atuais para iniciar um novo usuário. Deseja continuar?')) {
          state = createInitialState();
          saveAppState(state);
          onboardingStep = 1;
          onboardingMultiMode = false;
          onboardingDrafts = [{
            id: 'user_1',
            nome: '',
            avatar: '👤',
            sourceName: '',
            sourceType: '',
            rawText: '',
            photo: '',
            pages: [],
            meals: createEmptyMeals('Meu Plano', '👤')
          }];
          closeModal('modal-profile-manager');
          renderMarmitasTab();
        }
      }
    });

    profileModal.addEventListener('submit', (e) => {
      if (e.target.id === 'form-pm-add-person') {
        e.preventDefault();
        const input = document.getElementById('input-pm-new-name');
        const nome = input ? input.value.trim() : '';
        if (!nome) return;
        const idx = state.profiles.length;
        const av = PROFILE_AVATARS[idx % PROFILE_AVATARS.length];
        const newId = makeProfileId(nome, state.profiles.map(p => p.id));
        const newProfile = normalizeProfile({
          id: newId,
          nome,
          avatar: av,
          meals: createEmptyMeals(nome, av)
        }, idx);
        state.profiles.push(newProfile);
        saveAppState(state);
        renderProfileManagerModal();
        renderMarmitasTab();
        showToast(`✅ ${nome} adicionado(a)! Insira o plano alimentar dela(e).`, 'success', 3000);
      }
    });
  }

  // Modal Visualizador em Tela Cheia
  const photoViewerModal = document.getElementById('modal-shopping-photo-viewer');
  if (photoViewerModal) {
    photoViewerModal.addEventListener('click', (e) => {
      if (e.target === photoViewerModal || e.target.closest('#btn-close-photo-viewer') || e.target.closest('[data-close-modal]')) {
        closeModal('modal-shopping-photo-viewer');
        return;
      }
      if (e.target.closest('#btn-photo-viewer-prev') && currentViewerPageIdx > 0) {
        currentViewerPageIdx--;
        updatePhotoViewerPage();
        return;
      }
      if (e.target.closest('#btn-photo-viewer-next') && currentViewerPageIdx < currentViewerPages.length - 1) {
        currentViewerPageIdx++;
        updatePhotoViewerPage();
        return;
      }
      if (e.target.closest('#btn-photo-viewer-zoom')) {
        currentViewerZoomed = !currentViewerZoomed;
        updatePhotoViewerPage();
      }
    });
  }

  // ESC fecha modais abertos
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['modal-shopping-photo-viewer', 'modal-nutrition-diary', 'modal-profile-manager'].forEach(closeModal);
    }
  });

  // Botões do Cabeçalho
  document.getElementById('btn-header-profile')?.addEventListener('click', () => {
    renderProfileManagerModal();
    openModal('modal-profile-manager');
  });

  document.getElementById('btn-header-open-plan')?.addEventListener('click', () => {
    const targetId = state.activePerson !== 'all' ? state.activePerson : state.profiles[0]?.id;
    if (targetId) openNutritionDiaryModal(targetId);
  });

  document.getElementById('btn-header-open-cart')?.addEventListener('click', () => {
    document.getElementById('marmitas-shopping-list-panel')?.scrollIntoView({ behavior: 'smooth' });
  });

  document.getElementById('btn-export-backup')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `marmitas-nutri-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });

  document.getElementById('btn-import-backup')?.addEventListener('click', () => {
    document.getElementById('input-import-backup-json')?.click();
  });

  document.getElementById('input-import-backup-json')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
          state.profiles = parsed.profiles.map((p, i) => normalizeProfile(p, i));
          state.onboardingCompleted = true;
          state.activePerson = parsed.activePerson || 'all';
        } else if (parsed.nutrition && typeof parsed.nutrition === 'object') {
          const ns = getNutritionState({ nutrition: parsed.nutrition });
          if (ns.profiles.length > 0) {
            state.profiles = ns.profiles;
            state.onboardingCompleted = true;
            state.activePerson = 'all';
          }
        }
        if (parsed.calcOpts) state.calcOpts = { ...state.calcOpts, ...parsed.calcOpts };
        if (parsed.prepChecklist) state.prepChecklist = parsed.prepChecklist;
        if (Array.isArray(parsed.compras)) state.compras = parsed.compras;
        saveAppState(state);
        renderMarmitasTab();
        showToast('✅ Backup restaurado com sucesso!', 'success');
      }
    } catch (err) {
      showToast('Arquivo JSON inválido.', 'error');
    }
  });
}

if (typeof document !== 'undefined' && document.getElementById('marmitas-main-view')) {
  renderMarmitasTab();
  initEvents();
}
