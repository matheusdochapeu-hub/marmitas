// ============================================================
//  MARMITAS & NUTRI - APP DEDICADO (v1.0.0)
//  Compartilha o motor nutricional com o Casa Maracaju 88
// ============================================================

import {
  DEFAULT_NUTRITION_MEALS,
  COOKING_FACTORS,
  MARMITAS_ITEM_GROUPS,
  SPECIFIC_QUANTITY_ITEMS,
  DEFAULT_HORTIFRUTI_IDS,
  resolveMeatDaysSplit,
  resolveCarbDaysSplit,
  resolveBreadPlan,
  calculateMarmitasProductionPlan,
  buildAutoMealDescriptions,
  getDailyNutritionSummary,
  calculateMarmitasPlan,
  calculateCustomQuantityConversion,
  getNutritionState,
  getEffectiveNutritionMeals,
  parseNutritionDiaryText
} from './nutrition.js';
import { playTaskCompleteSound, playSubtleClick } from './audio.js';
import { extractTextFromPdfFile } from './pdf-parser.js';

const STORAGE_KEY = 'MARMITAS_NUTRI_STATE_v1';
const MARACAJU_SHARED_KEY = 'MARACAJU_STATE_v1';

function loadAppState() {
  let own = null;
  let shared = null;
  try {
    own = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  } catch (e) {}
  try {
    shared = JSON.parse(localStorage.getItem(MARACAJU_SHARED_KEY) || 'null');
  } catch (e) {}

  const base = {
    nutrition: {},
    compras: [],
    settings: { soundEnabled: true },
    updatedAt: null
  };

  if (shared && typeof shared === 'object') {
    if (shared.nutrition) base.nutrition = { ...shared.nutrition };
    if (Array.isArray(shared.compras)) base.compras = [...shared.compras];
  }
  if (own && typeof own === 'object') {
    if (own.nutrition) base.nutrition = { ...base.nutrition, ...own.nutrition };
    if (Array.isArray(own.compras) && own.compras.length > 0) base.compras = [...own.compras];
    if (own.settings) base.settings = { ...base.settings, ...own.settings };
  }
  return base;
}

function saveAppState(st) {
  st.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
  } catch (e) {}
  // Sincroniza também com a chave local do Casa Maracaju 88 se existir no mesmo navegador
  try {
    const rawShared = localStorage.getItem(MARACAJU_SHARED_KEY);
    if (rawShared) {
      const parsedShared = JSON.parse(rawShared);
      if (parsedShared && typeof parsedShared === 'object') {
        parsedShared.nutrition = st.nutrition;
        parsedShared.compras = st.compras;
        parsedShared.updatedAt = st.updatedAt;
        localStorage.setItem(MARACAJU_SHARED_KEY, JSON.stringify(parsedShared));
      }
    }
  } catch (e) {}
}

let state = loadAppState();
let currentMarmitasPerson = 'casal';
let currentMarmitasPeriod = 7;
let currentMarmitasScope = 'completo';
let currentMarmitasExpandedRaw = { matheus: false, scarlet: false };
let currentMarmitasCalcOpts = {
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
  toast.style.cssText = 'background: var(--bg-card); color: var(--text-primary); border-left: 4px solid var(--brand-forest); padding: 0.7rem 1rem; border-radius: var(--radius-sm); box-shadow: 0 6px 20px rgba(0,0,0,0.14); margin-bottom: 0.5rem; font-size: 0.82rem; font-weight: 700;';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

function renderPersonDiaryCard(personKey, personData, theme, expandedRaw = {}) {
  const m = personData.meals;
  const isRawOpen = !!expandedRaw[personKey];
  const isQuickEditOpen = !!expandedRaw[`quickEdit_${personKey}`];
  const updatedDate = personData.updatedAt
    ? new Date(personData.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null;

  const badgeText = personData.isCustom
    ? `✅ ${personData.sourceName ? escapeHtml(personData.sourceName) : 'Personalizado'}${updatedDate ? ` (${updatedDate})` : ''}`
    : '📋 Cardápio padrão da Nutri';

  return `
    <div style="background: var(--bg-card); border: 1px solid ${theme.border}; border-radius: var(--radius-md); padding: 0.85rem; box-shadow: 0 1px 3px rgba(0,0,0,0.03); display: flex; flex-direction: column; gap: 0.65rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; border-bottom: 1px solid var(--border-subtle); padding-bottom: 0.45rem;">
        <div style="display: flex; align-items: center; gap: 0.4rem;">
          <span style="font-size: 1.25rem;">${theme.avatar}</span>
          <strong style="color: ${theme.accent}; font-size: 0.95rem;">Diário ${theme.label}</strong>
        </div>
        <span style="font-size: 0.68rem; font-weight: 700; color: ${theme.accent}; background: ${theme.softBg}; padding: 0.18rem 0.5rem; border-radius: var(--radius-full);">
          ${badgeText}
        </span>
      </div>

      <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
        <button type="button" class="btn btn-xs ${isQuickEditOpen ? 'btn-primary' : 'btn-secondary'}" data-marmitas-quick-edit="${personKey}" style="font-weight: 800; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          ⚡ ${isQuickEditOpen ? 'Fechar Edição' : 'Editar Gramas / Substituir'}
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-pdf-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📄 Subir PDF
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-camera-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📸 Câmera
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-gallery-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          🖼️ Foto
        </button>
        ${personData.rawText ? `
          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-toggle-raw="${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
            ${isRawOpen ? '🙈 Ocultar Texto' : '👁️ Ver Texto'}
          </button>
        ` : ''}
        ${personData.isCustom ? `
          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-reset="${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.5rem; color: var(--brand-terracotta);">
            ↩️ Padrão
          </button>
        ` : ''}
      </div>

      <div style="display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.78rem;">
        <div><strong>🌅 Manhã:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.manha.descricao)}</span></div>
        <div style="background: ${theme.softBg}; padding: 0.35rem 0.5rem; border-radius: var(--radius-sm); border-left: 2px solid ${theme.solid};">
          <strong>🍽️ Almoço (Marmita):</strong> <span style="color: ${theme.accent}; font-weight: 600;">${escapeHtml(m.almoco.descricao)}</span>
        </div>
        <div><strong>☕ Tarde:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.tarde.descricao)}</span></div>
        <div><strong>🌙 Noite:</strong> <span style="color: var(--text-secondary);">${escapeHtml(m.noite.descricao)}</span></div>
      </div>

      ${isQuickEditOpen ? `
        <div data-quick-edit-box="${personKey}" style="background: var(--bg-surface); border: 1px solid ${theme.border}; border-radius: var(--radius-sm); padding: 0.7rem; display: flex; flex-direction: column; gap: 0.55rem;">
          <div style="font-size: 0.74rem; font-weight: 800; color: ${theme.accent};">
            ⚡ Edição Rápida (${theme.label}) — Altere gramas ou substitua alimentos
          </div>
          <div style="background: var(--bg-card); padding: 0.5rem; border-radius: var(--radius-sm); border: 1px solid var(--border-subtle);">
            <div style="font-size: 0.7rem; font-weight: 800; color: var(--brand-forest); margin-bottom: 0.35rem;">🍽️ Almoço (Marmita — Peso Pronto/Cozido por Pote)</div>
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
                <label style="font-size: 0.66rem; font-weight: 700; color: var(--text-secondary);">🥤 YoPRO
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
              </div>
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 0.4rem;">
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-edit="${personKey}">Cancelar</button>
            <button type="button" class="btn btn-xs btn-primary" data-marmitas-quick-save="${personKey}" style="font-weight: 800; padding: 0.3rem 0.75rem;">
              💾 Salvar Cardápio de ${theme.label}
            </button>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export function renderMarmitasTab(appState = state, activePerson = currentMarmitasPerson, period = currentMarmitasPeriod, scope = currentMarmitasScope, expandedRaw = currentMarmitasExpandedRaw, calcOpts = currentMarmitasCalcOpts) {
  const container = document.getElementById('marmitas-main-view');
  if (!container) return;

  const safePeriod = Math.max(1, Math.min(365, Math.round(Number(period) || 7)));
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

  const nutritionState = getNutritionState(appState);
  const effectiveMeals = getEffectiveNutritionMeals(appState);
  const plan = calculateMarmitasPlan(safePeriod, scope, effectiveMeals, COOKING_FACTORS, activePerson, selectedGroups, meatSplitOpt, selectedHortifruti, carbSplitOpt, breadOpt);
  const daily = getDailyNutritionSummary(effectiveMeals, COOKING_FACTORS, activePerson);
  const prodPlan = calculateMarmitasProductionPlan({
    dias: safePeriod,
    meals: effectiveMeals,
    factors: COOKING_FACTORS,
    meatSplit: meatSplitOpt,
    carbSplit: carbSplitOpt,
    person: activePerson
  });
  const specificResult = calculateCustomQuantityConversion({
    item: specificItem,
    mode: specificDirection,
    grams: specificGrams,
    meals: effectiveMeals,
    factors: COOKING_FACTORS,
    person: activePerson
  });

  const personScopeLabel = activePerson === 'matheus' ? 'Matheus' : (activePerson === 'scarlet' ? 'Scarlet' : 'Casal');
  const isAllSelected = MARMITAS_ITEM_GROUPS.every(g => selectedSet.has(g));
  const isOnlyCarne = selectedSet.size === 1 && selectedSet.has('carne');
  const isOnlyArroz = selectedSet.size === 1 && selectedSet.has('arroz');
  const isOnlyFeijao = selectedSet.size === 1 && selectedSet.has('feijao');
  const isMarmitaTrio = selectedSet.size === 3 && selectedSet.has('carne') && selectedSet.has('arroz') && selectedSet.has('feijao');

  const cardStateCls = (groupKey) => (selectedSet.has(groupKey) ? 'is-selected' : 'is-muted');
  const cardCheckLabel = (groupKey) => (selectedSet.has(groupKey) ? '✓ Incluído' : '+ Incluir');

  const mb = plan.meatBreakdown || resolveMeatDaysSplit(safePeriod, meatSplitOpt);
  const cb = plan.carbBreakdown || resolveCarbDaysSplit(safePeriod, carbSplitOpt);
  const bb = plan.breadBreakdown || resolveBreadPlan(safePeriod, effectiveMeals, activePerson, breadOpt, scope);
  const hortiItems = Array.isArray(plan.hortifrutiItems) ? plan.hortifrutiItems : [];
  const hortiSaladas = hortiItems.filter(i => i.section === 'saladas');
  const hortiLegumes = hortiItems.filter(i => i.section === 'legumes');
  const hortiFrutas = hortiItems.filter(i => i.section === 'frutas');
  const selectedHortiCount = hortiItems.filter(i => i.selected).length;

  const prepChecks = nutritionState.prepChecklist || {};
  const prepDoneCount = prodPlan.checklistSteps.filter(st => !!prepChecks[st.id]).length;
  const prepTotalCount = prodPlan.checklistSteps.length;
  const prepPct = prepTotalCount > 0 ? Math.round((prepDoneCount / prepTotalCount) * 100) : 0;

  container.innerHTML = `
    <div class="dash-card" style="background: linear-gradient(135deg, rgba(22, 163, 74, 0.08), rgba(13, 148, 136, 0.08)); border: 1px solid rgba(22, 163, 74, 0.25); margin-bottom: 1rem; padding: 1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.6rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem;">
          <span style="font-size: 1.8rem; line-height: 1;">🍱</span>
          <div>
            <h2 style="font-size: 1.15rem; font-weight: 800; color: var(--brand-forest); margin: 0;">Cardápio & Marmitas da Nutri</h2>
            <p style="font-size: 0.76rem; color: var(--text-muted); margin: 0;">
              Planeje compras <strong>in natura</strong>, separe carnes de Almoço e Jantar, substitua arroz por macarrão ou batata-doce e monte os potes na balança.
            </p>
          </div>
        </div>
        <span style="font-size: 0.7rem; font-weight: 700; color: #15803d; background: rgba(22, 163, 74, 0.12); padding: 0.2rem 0.55rem; border-radius: var(--radius-full); white-space: nowrap;">
          🥩 Bov x1.67 • 🍗 Frango x1.39 • 🐷 Suína x1.47 • 🍚 Arroz /2.2 • 🍝 Macarrão /2.5 • 🍠 Batata 0.90x • 🫘 Feijão /2.6
        </span>
      </div>

      <div style="display: flex; gap: 0.4rem; margin-top: 0.65rem; flex-wrap: wrap;">
        <button type="button" class="btn btn-xs ${activePerson === 'casal' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-person="casal" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
          👥 Casal Consolidado
        </button>
        <button type="button" class="btn btn-xs ${activePerson === 'matheus' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-person="matheus" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
          👨‍💻 Diário do Matheus
        </button>
        <button type="button" class="btn btn-xs ${activePerson === 'scarlet' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-person="scarlet" style="border-radius: var(--radius-full); font-weight: 700; padding: 0.25rem 0.65rem;">
          👩‍💼 Diário da Scarlet
        </button>
      </div>

      <div class="marmitas-daily-kpi-strip" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 0.45rem; margin-top: 0.75rem;">
        <div style="background: rgba(255,255,255,0.75); border: 1px solid rgba(22, 163, 74, 0.2); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem;">
          <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-muted);">🍽️ Almoço Pronto / Dia (${personScopeLabel})</div>
          <div style="font-size: 0.78rem; font-weight: 800; color: var(--brand-forest);">
            ${daily.prontoDiario.arrozAlmocoProntoG}g arroz • ${daily.prontoDiario.feijaoAlmocoProntoG}g feijão • ${daily.prontoDiario.carneAlmocoProntaG}g carne
          </div>
        </div>
        <div style="background: rgba(255,255,255,0.75); border: 1px solid rgba(22, 163, 74, 0.2); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem;">
          <div style="font-size: 0.67rem; font-weight: 700; color: var(--text-muted);">🌙 Jantar & Pães / Dia</div>
          <div style="font-size: 0.78rem; font-weight: 800; color: var(--text-primary);">
            ${daily.prontoDiario.carneNoiteProntaG}g carne noite • ${daily.prontoDiario.paesTotal} pães/dia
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

    <!-- Calculadora In Natura -->
    <div class="dash-card" style="padding: 1rem; border: 1px solid var(--border-subtle); margin-bottom: 1rem;">
      <div class="marmitas-calc-header">
        <h3 class="marmitas-calc-title"><span>⚖️</span> Calculadora In Natura (${personScopeLabel})</h3>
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
              <div style="background: rgba(217, 119, 6, 0.05); border: 1px dashed rgba(217, 119, 6, 0.35); border-radius: var(--radius-sm); padding: 0.55rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.4rem;">
                  <strong style="font-size: 0.75rem; color: #b45309;">🍱 Carnes do Almoço (${daily.prontoDiario.carneAlmocoProntaG}g pronta/dia • ${mb.almoco.totalDays}d)</strong>
                  <div style="display: flex; gap: 0.25rem; flex-wrap: wrap;">
                    <button type="button" class="btn btn-xs ${mb.almoco.frango.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="almoco:so_frango" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🍗 100% Frango</button>
                    <button type="button" class="btn btn-xs ${mb.almoco.bovina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="almoco:so_bovina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🥩 100% Bovina</button>
                    <button type="button" class="btn btn-xs ${mb.almoco.suina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="almoco:so_suina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🐷 100% Suína</button>
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-preset="almoco:misto" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">⚖️ Misto</button>
                  </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 0.4rem;">
                  ${[
                    { key: 'bovina', label: '🥩 Bovina Almoço', color: '#b91c1c', factor: 'x1.67', data: mb.almoco.bovina },
                    { key: 'frango', label: '🍗 Frango Almoço', color: '#b45309', factor: 'x1.39', data: mb.almoco.frango },
                    { key: 'suina', label: '🐷 Suína Almoço', color: '#9d174d', factor: 'x1.47', data: mb.almoco.suina }
                  ].map(mItem => `
                    <div style="background: var(--bg-card); border: 1px solid ${mItem.data.days > 0 ? 'rgba(217, 119, 6, 0.4)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.4rem 0.45rem; display: flex; justify-content: space-between; align-items: center; gap: 0.35rem;">
                      <div>
                        <div style="font-size: 0.72rem; font-weight: 800; color: ${mItem.color};">${mItem.label}</div>
                        <div style="font-size: 0.7rem; color: var(--text-secondary);"><strong>${mItem.data.cruaKgStr} kg</strong> cru <span style="color: var(--text-muted);">(${mItem.factor})</span></div>
                      </div>
                      <div style="display: inline-flex; align-items: center; gap: 0.2rem;">
                        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="almoco:${mItem.key}:-1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">−</button>
                        <span style="font-size: 0.76rem; font-weight: 800; min-width: 30px; text-align: center;">${mItem.data.days}d</span>
                        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="almoco:${mItem.key}:1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">+</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>

              <div style="background: rgba(220, 38, 38, 0.04); border: 1px dashed rgba(220, 38, 38, 0.32); border-radius: var(--radius-sm); padding: 0.55rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.4rem;">
                  <strong style="font-size: 0.75rem; color: #b91c1c;">🌙 Carnes do Jantar (${daily.prontoDiario.carneNoiteProntaG}g pronta/noite • ${mb.jantar.totalDays}d)</strong>
                  <div style="display: flex; gap: 0.25rem; flex-wrap: wrap;">
                    <button type="button" class="btn btn-xs ${mb.jantar.bovina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="jantar:so_bovina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🥩 100% Bovina</button>
                    <button type="button" class="btn btn-xs ${mb.jantar.frango.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="jantar:so_frango" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🍗 100% Frango</button>
                    <button type="button" class="btn btn-xs ${mb.jantar.suina.days === safePeriod ? 'btn-primary' : 'btn-secondary'}" data-marmitas-meal-meat-preset="jantar:so_suina" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">🐷 100% Suína</button>
                    <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-preset="jantar:misto" style="font-size: 0.66rem; padding: 0.12rem 0.4rem; font-weight: 700;">⚖️ Misto</button>
                  </div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 0.4rem;">
                  ${[
                    { key: 'bovina', label: '🥩 Bovina Jantar', color: '#b91c1c', factor: 'x1.67', data: mb.jantar.bovina },
                    { key: 'frango', label: '🍗 Frango Jantar', color: '#b45309', factor: 'x1.39', data: mb.jantar.frango },
                    { key: 'suina', label: '🐷 Suína Jantar', color: '#9d174d', factor: 'x1.47', data: mb.jantar.suina }
                  ].map(mItem => `
                    <div style="background: var(--bg-card); border: 1px solid ${mItem.data.days > 0 ? 'rgba(220, 38, 38, 0.35)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.4rem 0.45rem; display: flex; justify-content: space-between; align-items: center; gap: 0.35rem;">
                      <div>
                        <div style="font-size: 0.72rem; font-weight: 800; color: ${mItem.color};">${mItem.label}</div>
                        <div style="font-size: 0.7rem; color: var(--text-secondary);"><strong>${mItem.data.cruaKgStr} kg</strong> cru <span style="color: var(--text-muted);">(${mItem.factor})</span></div>
                      </div>
                      <div style="display: inline-flex; align-items: center; gap: 0.2rem;">
                        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="jantar:${mItem.key}:-1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">−</button>
                        <span style="font-size: 0.76rem; font-weight: 800; min-width: 30px; text-align: center;">${mItem.data.days}d</span>
                        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-meal-meat-step="jantar:${mItem.key}:1" style="min-width: 26px; min-height: 26px; padding: 0; font-weight: 800;">+</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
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

        ${scope !== 'jantar' ? `
          <!-- Divisão / Substituição de Carboidratos -->
          <div class="marmitas-carb-split-box" style="background: var(--bg-surface); border: 1px solid rgba(234, 179, 8, 0.35); border-radius: var(--radius-md); padding: 0.75rem; margin-bottom: 0.85rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.45rem;">
              <strong style="font-size: 0.8rem; color: #a16207; display: flex; align-items: center; gap: 0.35rem;">
                <span>🍚🍝🍠</span> Substituir / Dividir Arroz por Macarrão ou Batata-Doce (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'})
              </strong>
              <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs ${cb.mode === 'padrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-carb-mode="padrao" style="font-size: 0.7rem; font-weight: 700;">🍚 100% Arroz (/2.2)</button>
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
                  : `🥩 Bovina ${((plan.totaisProntos.carneProntaG * (COOKING_FACTORS.carneVermelhaCruaMult || 1.6667)) / 1000).toFixed(2)}kg • 🐷 Suína ${((plan.totaisProntos.carneProntaG * (COOKING_FACTORS.carneSuinaCruaMult || 1.4706)) / 1000).toFixed(2)}kg • 🍗 Frango ${((plan.totaisProntos.carneProntaG * (COOKING_FACTORS.frangoCruaMult || 1.3889)) / 1000).toFixed(2)}kg`}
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
              Rende ~<strong>${cb.totalProntoG}g</strong> cozido (${cb.totalDays} ${cb.totalDays === 1 ? 'almoço' : 'almoços'}).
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
              Rende ~<strong>${plan.totaisProntos.feijaoProntoG}g</strong> cozido (${safePeriod} ${safePeriod === 1 ? 'almoço' : 'almoços'}).
            </div>
          </button>
        </div>

        ${(scope === 'completo' || scope === 'jantar') ? `
          <div class="marmitas-cards-grid-extras">
            <button type="button" class="marmitas-nutri-card ${cardStateCls('paes_frutas')}" data-marmitas-toggle-group="paes_frutas" style="--card-accent-color: var(--brand-forest); --card-accent-border: rgba(22, 163, 74, 0.25);">
              <div class="marmitas-card-top">
                <span class="marmitas-card-title"><span>🥖</span> ${scope === 'jantar' ? 'Pães do Jantar' : 'Pães, Frutas & Saladas'}</span>
                <span class="marmitas-card-badges">
                  <span class="marmitas-card-badge">${bb.effectivePerDay}p${scope === 'jantar' ? '/noite' : ` • ${daily.prontoDiario.frutasTotal}f/dia`}</span>
                  <span class="marmitas-card-check">${cardCheckLabel('paes_frutas')}</span>
                </span>
              </div>
              <div class="marmitas-card-value">
                <span>${plan.totaisProntos.paes} ${plan.totaisProntos.paes === 1 ? 'pão' : 'pães'}${scope === 'jantar' ? ' (noite)' : ` • ${plan.totaisProntos.frutas} frutas`}</span>
              </div>
              <div class="marmitas-card-meta">
                ${scope === 'jantar'
                  ? `Pães para o jantar da noite em ${safePeriod} ${safePeriod === 1 ? 'noite' : 'noites'}.`
                  : `Inclui ovos (${plan.totaisProntos.ovos} un), banana, maçã, uva 500g, mamão, cenoura, beterraba, chuchu, alface e tomates para ${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'}.`}
                <div style="font-size: 0.68rem; color: var(--brand-forest); font-weight: 700; margin-top: 0.2rem;">
                  🥖 Pães: 👨‍💻 Matheus ${bb.matheusPaes} un • 👩‍💼 Scarlet ${bb.scarletPaes} un${bb.scarletPaes === 0 ? ' (sem pão)' : ''}
                </div>
              </div>
            </button>

            ${scope === 'completo' ? `
              <button type="button" class="marmitas-nutri-card ${cardStateCls('laticinios')}" data-marmitas-toggle-group="laticinios" style="--card-accent-color: #0f766e; --card-accent-border: rgba(13, 148, 136, 0.28);">
                <div class="marmitas-card-top">
                  <span class="marmitas-card-title"><span>🥛</span> YoPRO & Whey</span>
                  <span class="marmitas-card-badges">
                    <span class="marmitas-card-badge">Lanches & Frios</span>
                    <span class="marmitas-card-check">${cardCheckLabel('laticinios')}</span>
                  </span>
                </div>
                <div class="marmitas-card-value">
                  <span>${plan.totaisProntos.yopro} YoPROs • ${plan.totaisProntos.wheyG}g Whey</span>
                </div>
                <div class="marmitas-card-meta">
                  Leite em pó (+${plan.totaisProntos.leiteEmPoG}g), queijo (${plan.totaisProntos.queijoG}g) e requeijão (${plan.totaisProntos.requeijaoG}g).
                </div>
              </button>
            ` : ''}
          </div>

          <!-- Controle Rápido para Editar Quantidade de Pães -->
          <div class="marmitas-bread-edit-box" style="background: var(--bg-surface); border: 1px solid rgba(22, 163, 74, 0.28); border-radius: var(--radius-md); padding: 0.75rem; margin-top: 0.75rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.45rem; flex-wrap: wrap; margin-bottom: 0.45rem;">
              <strong style="font-size: 0.8rem; color: var(--brand-forest); display: flex; align-items: center; gap: 0.35rem;">
                <span>🥖</span> Editar Quantidade de Pães (${safePeriod} ${safePeriod === 1 ? 'dia' : 'dias'})
              </strong>
              <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs ${bb.mode === 'padrao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="padrao" style="font-size: 0.7rem; font-weight: 700;">🥖 Padrão (${bb.defaultTotalPaes} un)</button>
                <button type="button" class="btn btn-xs ${bb.mode === 'scarlet_sem_pao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="scarlet_sem_pao" style="font-size: 0.7rem; font-weight: 700;">👩‍💼🚫 Scarlet sem pão (${bb.defaultMatheusPaes} un)</button>
                <button type="button" class="btn btn-xs ${bb.mode === 'scarlet_1_pao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="scarlet_1_pao" style="font-size: 0.7rem; font-weight: 700;">👩‍💼½ Scarlet 1 pão/dia (${bb.defaultMatheusPaes + (activePerson === 'matheus' ? 0 : safePeriod)} un)</button>
                <button type="button" class="btn btn-xs ${bb.mode === 'sem_pao' ? 'btn-primary' : 'btn-secondary'}" data-marmitas-bread-mode="sem_pao" style="font-size: 0.7rem; font-weight: 700;">🚫 Sem pão (0 un)</button>
              </div>
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 0.5rem;">
              <div style="background: var(--bg-card); border: 1px solid ${bb.scarletPaes > 0 ? 'rgba(13, 148, 136, 0.4)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <div>
                  <div style="font-size: 0.74rem; font-weight: 800; color: #0f766e;">👩‍💼 Pães Scarlet</div>
                  <div style="font-size: 0.7rem; color: var(--text-muted);">${bb.scarletPaes === 0 ? 'Sem pão neste período' : `~${+(bb.scarletPaes / safePeriod).toFixed(1)} pão/dia`}</div>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="scarlet:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                  <span style="font-size: 0.8rem; font-weight: 800; min-width: 40px; text-align: center;">${bb.scarletPaes} un</span>
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="scarlet:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                </div>
              </div>
              <div style="background: var(--bg-card); border: 1px solid ${bb.matheusPaes > 0 ? 'rgba(22, 163, 74, 0.4)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); padding: 0.5rem; display: flex; justify-content: space-between; align-items: center; gap: 0.4rem;">
                <div>
                  <div style="font-size: 0.74rem; font-weight: 800; color: var(--brand-forest);">👨‍💻 Pães Matheus</div>
                  <div style="font-size: 0.7rem; color: var(--text-muted);">${bb.matheusPaes === 0 ? 'Sem pão neste período' : `~${+(bb.matheusPaes / safePeriod).toFixed(1)} pão/dia`}</div>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 0.25rem;">
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="matheus:-1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">−</button>
                  <span style="font-size: 0.8rem; font-weight: 800; min-width: 40px; text-align: center;">${bb.matheusPaes} un</span>
                  <button type="button" class="btn btn-xs btn-secondary" data-marmitas-bread-step="matheus:1" style="min-width: 28px; min-height: 28px; padding: 0; font-weight: 800;">+</button>
                </div>
              </div>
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
                  <span>🥗🍌</span> Hortifrúti da Semana: Saladas, Legumes & Frutas (${selectedHortiCount} selecionados)
                </strong>
                <span style="font-size: 0.71rem; color: var(--text-muted);">Toque nos itens abaixo para incluir ou tirar da compra.</span>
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
                <div style="font-size: 0.72rem; font-weight: 800; color: #0f766e; margin-bottom: 0.35rem;">🍌 Frutas da Semana & Opcionais</div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.3rem;">
                  ${hortiFrutas.map(it => `<button type="button" class="btn btn-xs ${it.selected ? 'btn-primary' : 'btn-secondary'}" data-marmitas-horti-toggle="${it.id}" style="font-size: 0.72rem; font-weight: 700; border-radius: var(--radius-full); ${it.optional && !it.selected ? 'border-style: dashed;' : ''}">${it.icon} ${it.name} (${it.qtyText}) ${it.selected ? '✓' : (it.optional ? '+ Às vezes' : '+')}</button>`).join('')}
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
              <div style="font-size: 0.7rem; color: var(--text-secondary);">~<strong>${specificResult.almocosEquivalentes}</strong> almoços de ${personScopeLabel}</div>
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
        ${(activePerson === 'casal' || activePerson === 'matheus') ? `
          <div style="background: rgba(22, 163, 74, 0.05); border: 1px solid rgba(22, 163, 74, 0.25); border-radius: var(--radius-md); padding: 0.7rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
              <strong style="font-size: 0.84rem; color: var(--brand-forest);">👨‍💻 Potes do Matheus (${prodPlan.matheus.potesCount} un)</strong>
              <span style="font-size: 0.72rem; font-weight: 800; background: rgba(22, 163, 74, 0.14); color: var(--brand-forest); padding: 0.12rem 0.48rem; border-radius: var(--radius-full);">⚖️ ${prodPlan.matheus.porPote.totalPoteG}g / pote</span>
            </div>
            <div style="font-size: 0.76rem; color: var(--text-secondary); line-height: 1.45;">
              • <strong>Carboidrato:</strong> ${prodPlan.matheus.porPote.carboBaseG}g/pote • <strong>Feijão:</strong> ${prodPlan.matheus.porPote.feijaoG}g • <strong>Carne:</strong> ${prodPlan.matheus.porPote.carneG}g pronta
            </div>
            <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.35rem; border-top: 1px dashed rgba(22, 163, 74, 0.25); padding-top: 0.3rem;">
              📦 Carnes: ${[prodPlan.matheus.potesPorCarne.bovina > 0 ? `🥩 ${prodPlan.matheus.potesPorCarne.bovina} Bovina` : '', prodPlan.matheus.potesPorCarne.frango > 0 ? `🍗 ${prodPlan.matheus.potesPorCarne.frango} Frango` : '', prodPlan.matheus.potesPorCarne.suina > 0 ? `🐷 ${prodPlan.matheus.potesPorCarne.suina} Suína` : ''].filter(Boolean).join(' • ')} • Carbo: ${[prodPlan.matheus.potesPorCarbo.arroz > 0 ? `🍚 ${prodPlan.matheus.potesPorCarbo.arroz} Arroz` : '', prodPlan.matheus.potesPorCarbo.macarrao > 0 ? `🍝 ${prodPlan.matheus.potesPorCarbo.macarrao} Macarrão` : '', prodPlan.matheus.potesPorCarbo.batataDoce > 0 ? `🍠 ${prodPlan.matheus.potesPorCarbo.batataDoce} Batata` : ''].filter(Boolean).join(' • ')}
            </div>
          </div>
        ` : ''}

        ${(activePerson === 'casal' || activePerson === 'scarlet') ? `
          <div style="background: rgba(13, 148, 136, 0.05); border: 1px solid rgba(13, 148, 136, 0.25); border-radius: var(--radius-md); padding: 0.7rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
              <strong style="font-size: 0.84rem; color: #0f766e;">👩‍💼 Potes da Scarlet (${prodPlan.scarlet.potesCount} un)</strong>
              <span style="font-size: 0.72rem; font-weight: 800; background: rgba(13, 148, 136, 0.14); color: #0f766e; padding: 0.12rem 0.48rem; border-radius: var(--radius-full);">⚖️ ${prodPlan.scarlet.porPote.totalPoteG}g / pote</span>
            </div>
            <div style="font-size: 0.76rem; color: var(--text-secondary); line-height: 1.45;">
              • <strong>Carboidrato:</strong> ${prodPlan.scarlet.porPote.carboBaseG}g/pote • <strong>Feijão:</strong> ${prodPlan.scarlet.porPote.feijaoG}g • <strong>Carne:</strong> ${prodPlan.scarlet.porPote.carneG}g pronta
            </div>
            <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.35rem; border-top: 1px dashed rgba(13, 148, 136, 0.25); padding-top: 0.3rem;">
              📦 Carnes: ${[prodPlan.scarlet.potesPorCarne.bovina > 0 ? `🥩 ${prodPlan.scarlet.potesPorCarne.bovina} Bovina` : '', prodPlan.scarlet.potesPorCarne.frango > 0 ? `🍗 ${prodPlan.scarlet.potesPorCarne.frango} Frango` : '', prodPlan.scarlet.potesPorCarne.suina > 0 ? `🐷 ${prodPlan.scarlet.potesPorCarne.suina} Suína` : ''].filter(Boolean).join(' • ')} • Carbo: ${[prodPlan.scarlet.potesPorCarbo.arroz > 0 ? `🍚 ${prodPlan.scarlet.potesPorCarbo.arroz} Arroz` : '', prodPlan.scarlet.potesPorCarbo.macarrao > 0 ? `🍝 ${prodPlan.scarlet.potesPorCarbo.macarrao} Macarrão` : '', prodPlan.scarlet.potesPorCarbo.batataDoce > 0 ? `🍠 ${prodPlan.scarlet.potesPorCarbo.batataDoce} Batata` : ''].filter(Boolean).join(' • ')}
            </div>
          </div>
        ` : ''}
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
        <h3 style="font-size: 0.95rem; font-weight: 800; color: var(--text-primary); margin: 0;">📋 Cardápio Individual & Edição Rápida (Matheus e Scarlet)</h3>
      </div>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 0.75rem;">
        ${(activePerson === 'casal' || activePerson === 'matheus') ? renderPersonDiaryCard('matheus', nutritionState.matheus, {
          label: 'Matheus', avatar: '👨‍💻', accent: 'var(--brand-forest)', border: 'rgba(22, 163, 74, 0.25)', softBg: 'rgba(22, 163, 74, 0.06)', solid: '#16a34a'
        }, expandedRaw) : ''}
        ${(activePerson === 'casal' || activePerson === 'scarlet') ? renderPersonDiaryCard('scarlet', nutritionState.scarlet, {
          label: 'Scarlet', avatar: '👩‍💼', accent: '#0f766e', border: 'rgba(13, 148, 136, 0.25)', softBg: 'rgba(13, 148, 136, 0.06)', solid: '#0d9488'
        }, expandedRaw) : ''}
      </div>
    </div>
  `;

  renderShoppingListPanel();
}

function renderShoppingListPanel() {
  const panel = document.getElementById('marmitas-shopping-list-panel');
  const badge = document.getElementById('header-cart-count');
  const items = Array.isArray(state.compras) ? state.compras : [];
  const pendingCount = items.filter(i => !i.bought).length;
  if (badge) badge.textContent = String(pendingCount);
  if (!panel) return;

  panel.innerHTML = `
    <div class="dash-card" style="padding: 1rem; border: 1px solid rgba(22, 163, 74, 0.3);">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div>
          <h3 style="font-size: 0.98rem; font-weight: 800; color: var(--brand-forest); margin: 0;">🛒 Lista de Mercado das Marmitas (${pendingCount} pendentes / ${items.length} total)</h3>
          <p style="font-size: 0.73rem; color: var(--text-muted); margin: 0.1rem 0 0;">Sincronizada com o Casa Maracaju 88 e pronta para enviar no WhatsApp.</p>
        </div>
        <div style="display: flex; gap: 0.35rem; flex-wrap: wrap;">
          <button type="button" class="btn btn-xs btn-primary" id="btn-copy-whatsapp-list" ${items.length === 0 ? 'disabled' : ''} style="font-weight: 800;">
            📲 Copiar p/ WhatsApp
          </button>
          <button type="button" class="btn btn-xs btn-secondary" id="btn-clear-bought-items" ${items.some(i => i.bought) ? '' : 'disabled'}>
            🧹 Limpar Comprados
          </button>
          <button type="button" class="btn btn-xs btn-secondary" id="btn-clear-all-items" ${items.length === 0 ? 'disabled' : ''} style="color: #b91c1c;">
            🗑️ Zerar Lista
          </button>
        </div>
      </div>

      ${items.length === 0 ? `
        <div style="text-align: center; padding: 1.25rem; color: var(--text-muted); font-size: 0.82rem; background: var(--bg-surface); border-radius: var(--radius-sm);">
          Sua lista está vazia. Clique em <strong>"🛒 Adicionar Itens Selecionados à Lista de Mercado"</strong> na calculadora acima para gerar a compra da semana!
        </div>
      ` : `
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0.45rem;">
          ${items.map(it => `
            <label style="display: flex; align-items: flex-start; gap: 0.55rem; padding: 0.5rem 0.6rem; background: var(--bg-surface); border: 1px solid ${it.bought ? 'rgba(22, 163, 74, 0.3)' : 'var(--border-subtle)'}; border-radius: var(--radius-sm); cursor: pointer;">
              <input type="checkbox" data-cart-toggle="${it.id}" ${it.bought ? 'checked' : ''} style="width: 18px; height: 18px; margin-top: 2px; accent-color: var(--brand-forest);" />
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 0.8rem; font-weight: 800; ${it.bought ? 'text-decoration: line-through; color: var(--text-muted);' : 'color: var(--text-primary);'}">
                  ${escapeHtml(it.title || it.name)}
                </div>
                <div style="font-size: 0.7rem; color: var(--text-muted);">
                  Qtd: <strong>${escapeHtml(it.quantity || '1 un')}</strong>${it.notes ? ` • ${escapeHtml(it.notes)}` : ''}
                </div>
              </div>
              <button type="button" class="btn btn-xs btn-secondary" data-cart-remove="${it.id}" style="padding: 0.1rem 0.35rem; font-size: 0.7rem;" title="Remover item">✕</button>
            </label>
          `).join('')}
        </div>
      `}
    </div>
  `;
}

function upsertShoppingItems(itemsToSend, toastMsg) {
  if (!Array.isArray(itemsToSend) || itemsToSend.length === 0) return;
  if (!Array.isArray(state.compras)) state.compras = [];

  for (const item of itemsToSend) {
    const existingIdx = state.compras.findIndex(i => (i.name || i.title || '').toLowerCase() === item.name.toLowerCase() && !i.bought);
    if (existingIdx !== -1) {
      const existing = state.compras[existingIdx];
      existing.quantity = item.quantity;
      existing.notes = item.notes;
      if (item.title) existing.title = item.title;
      if (item.estimatedUnitPrice) existing.price = item.estimatedUnitPrice;
    } else {
      state.compras.push({
        id: 'marmita_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        name: item.name,
        title: item.title,
        category: item.category || 'mercado',
        quantity: item.quantity,
        price: item.estimatedUnitPrice || 0,
        notes: item.notes,
        bought: false,
        createdAt: new Date().toISOString()
      });
    }
  }
  saveAppState(state);
  renderMarmitasTab();
  showToast(toastMsg, 'success', 3500);
}

function initEvents() {
  const root = document.getElementById('tab-marmitas');
  if (!root) return;

  root.addEventListener('click', async (e) => {
    const pickBtn = e.target.closest('[data-pick-file]');
    if (pickBtn) {
      const inputEl = document.getElementById(pickBtn.getAttribute('data-pick-file'));
      if (inputEl) inputEl.click();
      return;
    }

    const personBtn = e.target.closest('[data-marmitas-person]');
    if (personBtn) {
      currentMarmitasPerson = personBtn.getAttribute('data-marmitas-person') || 'casal';
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const quickEditBtn = e.target.closest('[data-marmitas-quick-edit]');
    if (quickEditBtn) {
      const pk = quickEditBtn.getAttribute('data-marmitas-quick-edit') === 'scarlet' ? 'scarlet' : 'matheus';
      currentMarmitasExpandedRaw[`quickEdit_${pk}`] = !currentMarmitasExpandedRaw[`quickEdit_${pk}`];
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const quickSaveBtn = e.target.closest('[data-marmitas-quick-save]');
    if (quickSaveBtn) {
      const pk = quickSaveBtn.getAttribute('data-marmitas-quick-save') === 'scarlet' ? 'scarlet' : 'matheus';
      const label = pk === 'scarlet' ? 'Scarlet' : 'Matheus';
      const box = root.querySelector(`[data-quick-edit-box="${pk}"]`);
      if (!box) return;
      const readNum = (mealKey, fieldKey) => {
        const input = box.querySelector(`[data-quick-field="${mealKey}.${fieldKey}"]`);
        const val = parseFloat(input ? input.value : 0);
        return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
      };
      const curPerson = getNutritionState(state)[pk];
      const nextMeals = {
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
          carneProntaG: readNum('noite', 'carneProntaG')
        }
      };
      const descs = buildAutoMealDescriptions(nextMeals, pk);
      nextMeals.manha.descricao = descs.manha;
      nextMeals.almoco.descricao = descs.almoco;
      nextMeals.tarde.descricao = descs.tarde;
      nextMeals.noite.descricao = descs.noite;

      state.nutrition[pk] = {
        sourceName: 'Editado no card',
        rawText: curPerson.rawText || '',
        photo: curPerson.photo || '',
        updatedAt: new Date().toISOString(),
        meals: nextMeals
      };
      currentMarmitasExpandedRaw[`quickEdit_${pk}`] = false;
      saveAppState(state);
      renderMarmitasTab();
      showToast(`✅ Cardápio de ${label} atualizado!`, 'success');
      return;
    }

    const meatModeBtn = e.target.closest('[data-marmitas-meat-mode]');
    if (meatModeBtn) {
      const mode = meatModeBtn.getAttribute('data-marmitas-meat-mode') || 'padrao';
      if (mode === 'almoco_frango_janta_bovina') {
        currentMarmitasCalcOpts.meatSplit = { mode, splitByMeal: true, almoco: { mode: 'so_frango' }, jantar: { mode: 'so_bovina' } };
      } else if (mode === 'almoco_bovina_janta_frango') {
        currentMarmitasCalcOpts.meatSplit = { mode, splitByMeal: true, almoco: { mode: 'so_bovina' }, jantar: { mode: 'so_frango' } };
      } else if (mode === 'split_meal') {
        const cur = currentMarmitasCalcOpts.meatSplit || {};
        currentMarmitasCalcOpts.meatSplit = { mode: 'split_meal', splitByMeal: true, almoco: cur.almoco || { mode: 'so_frango' }, jantar: cur.jantar || { mode: 'so_bovina' } };
      } else {
        currentMarmitasCalcOpts.meatSplit = { mode, splitByMeal: false };
      }
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const mealMeatPresetBtn = e.target.closest('[data-marmitas-meal-meat-preset]');
    if (mealMeatPresetBtn) {
      const [mealKey, presetMode] = (mealMeatPresetBtn.getAttribute('data-marmitas-meal-meat-preset') || '').split(':');
      const cur = currentMarmitasCalcOpts.meatSplit || {};
      const next = { mode: 'split_meal', splitByMeal: true, almoco: cur.almoco || { mode: 'so_frango' }, jantar: cur.jantar || { mode: 'so_bovina' } };
      if (mealKey === 'almoco' || mealKey === 'jantar') next[mealKey] = { mode: presetMode || 'so_frango' };
      currentMarmitasCalcOpts.meatSplit = next;
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const mealMeatStepBtn = e.target.closest('[data-marmitas-meal-meat-step]');
    if (mealMeatStepBtn) {
      const [mealKey, meatType, deltaStr] = (mealMeatStepBtn.getAttribute('data-marmitas-meal-meat-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const cur = currentMarmitasCalcOpts.meatSplit || {};
      const curAlmoco = resolveMeatDaysSplit(currentMarmitasPeriod, cur.almoco || { mode: 'so_frango' });
      const curJantar = resolveMeatDaysSplit(currentMarmitasPeriod, cur.jantar || { mode: 'so_bovina' });
      const target = mealKey === 'jantar' ? curJantar : curAlmoco;
      const updated = { mode: 'custom', bovinaDays: target.bovinaDays, frangoDays: target.frangoDays, suinaDays: target.suinaDays };
      if (meatType === 'bovina') updated.bovinaDays = Math.max(0, updated.bovinaDays + delta);
      else if (meatType === 'frango') updated.frangoDays = Math.max(0, updated.frangoDays + delta);
      else if (meatType === 'suina') updated.suinaDays = Math.max(0, updated.suinaDays + delta);
      currentMarmitasCalcOpts.meatSplit = { mode: 'split_meal', splitByMeal: true, almoco: mealKey === 'almoco' ? updated : curAlmoco, jantar: mealKey === 'jantar' ? updated : curJantar };
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const meatStepBtn = e.target.closest('[data-marmitas-meat-step]');
    if (meatStepBtn) {
      const [meatType, deltaStr] = (meatStepBtn.getAttribute('data-marmitas-meat-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curSplit = resolveMeatDaysSplit(currentMarmitasPeriod, currentMarmitasCalcOpts.meatSplit);
      const next = { mode: 'custom', bovinaDays: curSplit.bovinaDays, frangoDays: curSplit.frangoDays, suinaDays: curSplit.suinaDays };
      if (meatType === 'bovina') next.bovinaDays = Math.max(0, next.bovinaDays + delta);
      else if (meatType === 'frango') next.frangoDays = Math.max(0, next.frangoDays + delta);
      else if (meatType === 'suina') next.suinaDays = Math.max(0, next.suinaDays + delta);
      const sumDays = next.bovinaDays + next.frangoDays + next.suinaDays;
      currentMarmitasPeriod = sumDays > 0 ? sumDays : 1;
      if (sumDays === 0) next.bovinaDays = 1;
      currentMarmitasCalcOpts.meatSplit = next;
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const carbModeBtn = e.target.closest('[data-marmitas-carb-mode]');
    if (carbModeBtn) {
      currentMarmitasCalcOpts.carbSplit = { mode: carbModeBtn.getAttribute('data-marmitas-carb-mode') || 'padrao' };
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const carbStepBtn = e.target.closest('[data-marmitas-carb-step]');
    if (carbStepBtn) {
      const [carbType, deltaStr] = (carbStepBtn.getAttribute('data-marmitas-carb-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curSplit = resolveCarbDaysSplit(currentMarmitasPeriod, currentMarmitasCalcOpts.carbSplit);
      const next = { mode: 'custom', arrozDays: curSplit.arrozDays, macarraoDays: curSplit.macarraoDays, batataDoceDays: curSplit.batataDoceDays };
      if (carbType === 'arroz') next.arrozDays = Math.max(0, next.arrozDays + delta);
      else if (carbType === 'macarrao') next.macarraoDays = Math.max(0, next.macarraoDays + delta);
      else if (carbType === 'batata_doce') next.batataDoceDays = Math.max(0, next.batataDoceDays + delta);
      const sumDays = next.arrozDays + next.macarraoDays + next.batataDoceDays;
      currentMarmitasPeriod = sumDays > 0 ? sumDays : 1;
      if (sumDays === 0) next.arrozDays = 1;
      currentMarmitasCalcOpts.carbSplit = next;
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const breadModeBtn = e.target.closest('[data-marmitas-bread-mode]');
    if (breadModeBtn) {
      currentMarmitasCalcOpts.breadOpt = { mode: breadModeBtn.getAttribute('data-marmitas-bread-mode') || 'padrao' };
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const breadStepBtn = e.target.closest('[data-marmitas-bread-step]');
    if (breadStepBtn) {
      const [who, deltaStr] = (breadStepBtn.getAttribute('data-marmitas-bread-step') || '').split(':');
      const delta = parseInt(deltaStr, 10) || 0;
      const curBread = resolveBreadPlan(currentMarmitasPeriod, getEffectiveNutritionMeals(state), currentMarmitasPerson, currentMarmitasCalcOpts.breadOpt, currentMarmitasScope);
      const next = { mode: 'custom', matheusPaes: curBread.matheusPaes, scarletPaes: curBread.scarletPaes };
      if (who === 'scarlet') next.scarletPaes = Math.max(0, next.scarletPaes + delta);
      else if (who === 'matheus') next.matheusPaes = Math.max(0, next.matheusPaes + delta);
      currentMarmitasCalcOpts.breadOpt = next;
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const hortiToggleBtn = e.target.closest('[data-marmitas-horti-toggle]');
    if (hortiToggleBtn) {
      const hortiId = hortiToggleBtn.getAttribute('data-marmitas-horti-toggle');
      const curSet = new Set(Array.isArray(currentMarmitasCalcOpts.selectedHortifruti) ? currentMarmitasCalcOpts.selectedHortifruti : DEFAULT_HORTIFRUTI_IDS);
      if (curSet.has(hortiId)) curSet.delete(hortiId);
      else curSet.add(hortiId);
      currentMarmitasCalcOpts.selectedHortifruti = Array.from(curSet);
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const calcModeBtn = e.target.closest('[data-marmitas-calc-mode]');
    if (calcModeBtn) {
      currentMarmitasCalcOpts.calcMode = calcModeBtn.getAttribute('data-marmitas-calc-mode') === 'especifico' ? 'especifico' : 'periodo';
      renderMarmitasTab();
      return;
    }

    const periodBtn = e.target.closest('[data-marmitas-period]');
    if (periodBtn) {
      currentMarmitasPeriod = Math.max(1, Math.min(365, parseInt(periodBtn.getAttribute('data-marmitas-period'), 10) || 7));
      renderMarmitasTab();
      return;
    }

    const stepBtn = e.target.closest('[data-marmitas-days-step]');
    if (stepBtn) {
      const delta = parseInt(stepBtn.getAttribute('data-marmitas-days-step'), 10) || 0;
      currentMarmitasPeriod = Math.max(1, Math.min(365, currentMarmitasPeriod + delta));
      renderMarmitasTab();
      return;
    }

    const scopeBtn = e.target.closest('[data-marmitas-scope]');
    if (scopeBtn) {
      currentMarmitasScope = scopeBtn.getAttribute('data-marmitas-scope') || 'completo';
      renderMarmitasTab();
      return;
    }

    const presetBtn = e.target.closest('[data-marmitas-preset]');
    if (presetBtn) {
      const preset = presetBtn.getAttribute('data-marmitas-preset');
      if (preset === 'todos') currentMarmitasCalcOpts.selectedGroups = [...MARMITAS_ITEM_GROUPS];
      else if (preset === 'marmita') currentMarmitasCalcOpts.selectedGroups = ['carne', 'arroz', 'feijao'];
      else if (preset === 'carne' || preset === 'arroz' || preset === 'feijao') currentMarmitasCalcOpts.selectedGroups = [preset];
      renderMarmitasTab();
      return;
    }

    const toggleGroupCard = e.target.closest('[data-marmitas-toggle-group]');
    if (toggleGroupCard) {
      const grp = toggleGroupCard.getAttribute('data-marmitas-toggle-group');
      const cur = new Set(currentMarmitasCalcOpts.selectedGroups || MARMITAS_ITEM_GROUPS);
      if (cur.has(grp)) cur.delete(grp);
      else cur.add(grp);
      currentMarmitasCalcOpts.selectedGroups = Array.from(cur);
      renderMarmitasTab();
      return;
    }

    const specItemBtn = e.target.closest('[data-marmitas-spec-item]');
    if (specItemBtn) {
      currentMarmitasCalcOpts.specificItem = specItemBtn.getAttribute('data-marmitas-spec-item') || 'carne_vermelha';
      renderMarmitasTab();
      return;
    }

    const specDirBtn = e.target.closest('[data-marmitas-spec-dir]');
    if (specDirBtn) {
      currentMarmitasCalcOpts.specificDirection = specDirBtn.getAttribute('data-marmitas-spec-dir') || 'pronto_para_cru';
      renderMarmitasTab();
      return;
    }

    const specPresetBtn = e.target.closest('[data-marmitas-spec-preset]');
    if (specPresetBtn) {
      currentMarmitasCalcOpts.specificGrams = Math.max(1, parseInt(specPresetBtn.getAttribute('data-marmitas-spec-preset'), 10) || 500);
      renderMarmitasTab();
      return;
    }

    if (e.target.closest('#btn-marmitas-reset-prep')) {
      state.nutrition.prepChecklist = {};
      saveAppState(state);
      renderMarmitasTab();
      showToast('🔄 Checklist reiniciado para nova fornada!');
      return;
    }

    if (e.target.closest('#btn-send-hortifruti-to-market')) {
      const plan = calculateMarmitasPlan(currentMarmitasPeriod, 'completo', getEffectiveNutritionMeals(state), COOKING_FACTORS, currentMarmitasPerson, ['paes_frutas'], currentMarmitasCalcOpts.meatSplit, currentMarmitasCalcOpts.selectedHortifruti, currentMarmitasCalcOpts.carbSplit, currentMarmitasCalcOpts.breadOpt);
      const hortiOnly = (plan.allShoppingItems || []).filter(it => it && it.hortiId);
      upsertShoppingItems(hortiOnly, `🥗🍌 ${hortiOnly.length} itens de hortifrúti adicionados à lista!`);
      return;
    }

    if (e.target.closest('#btn-send-marmitas-to-market')) {
      const plan = calculateMarmitasPlan(currentMarmitasPeriod, currentMarmitasScope, getEffectiveNutritionMeals(state), COOKING_FACTORS, currentMarmitasPerson, currentMarmitasCalcOpts.selectedGroups, currentMarmitasCalcOpts.meatSplit, currentMarmitasCalcOpts.selectedHortifruti, currentMarmitasCalcOpts.carbSplit, currentMarmitasCalcOpts.breadOpt);
      upsertShoppingItems(plan.shoppingItems, `🛒 ${plan.shoppingItems.length} itens adicionados à Lista de Mercado!`);
      return;
    }

    if (e.target.closest('#btn-send-specific-to-market')) {
      const res = calculateCustomQuantityConversion({ item: currentMarmitasCalcOpts.specificItem, mode: currentMarmitasCalcOpts.specificDirection, grams: currentMarmitasCalcOpts.specificGrams, meals: getEffectiveNutritionMeals(state), factors: COOKING_FACTORS, person: currentMarmitasPerson });
      upsertShoppingItems([res.shoppingItem], `🛒 ${res.label} adicionado à Lista de Mercado!`);
      return;
    }

    const rmBtn = e.target.closest('[data-cart-remove]');
    if (rmBtn) {
      const id = rmBtn.getAttribute('data-cart-remove');
      state.compras = (state.compras || []).filter(i => i.id !== id);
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
      if (confirm('Deseja limpar toda a lista de mercado das marmitas?')) {
        state.compras = [];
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

  root.addEventListener('change', (e) => {
    if (e.target.hasAttribute('data-marmitas-prep-check')) {
      const stepId = e.target.getAttribute('data-marmitas-prep-check');
      if (!state.nutrition.prepChecklist) state.nutrition.prepChecklist = {};
      if (e.target.checked) {
        state.nutrition.prepChecklist[stepId] = true;
        playTaskCompleteSound(state?.settings?.soundEnabled);
      } else {
        delete state.nutrition.prepChecklist[stepId];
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
        currentMarmitasPeriod = Math.min(365, val);
        renderMarmitasTab();
      }
    }
    if (e.target.id === 'input-marmitas-custom-bread') {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val) && val >= 0) {
        currentMarmitasCalcOpts.breadOpt = { mode: 'custom', totalPaes: Math.min(500, val) };
        renderMarmitasTab();
      }
    }
    if (e.target.id === 'input-marmitas-specific-grams') {
      const val = parseInt(e.target.value, 10);
      if (Number.isFinite(val) && val >= 1) {
        currentMarmitasCalcOpts.specificGrams = Math.min(50000, val);
        renderMarmitasTab();
      }
    }
  });

  // Upload de PDF de Diário Alimentar
  ['matheus', 'scarlet'].forEach(personKey => {
    const pdfInput = document.getElementById(`input-nutrition-pdf-${personKey}`);
    if (pdfInput) {
      pdfInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const text = file.name.toLowerCase().endsWith('.pdf')
            ? await extractTextFromPdfFile(file)
            : await file.text();
          const parsed = parseNutritionDiaryText(text, personKey);
          state.nutrition[personKey] = {
            sourceName: file.name,
            rawText: parsed.rawText,
            photo: '',
            updatedAt: new Date().toISOString(),
            meals: parsed.meals
          };
          saveAppState(state);
          renderMarmitasTab();
          showToast(`✅ Diário de ${personKey === 'scarlet' ? 'Scarlet' : 'Matheus'} importado!`);
        } catch (err) {
          showToast('Erro ao ler arquivo: ' + err.message, 'error');
        } finally {
          e.target.value = '';
        }
      });
    }
  });

  // Botões do Cabeçalho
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
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && typeof parsed === 'object') {
        if (parsed.nutrition) state.nutrition = parsed.nutrition;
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
