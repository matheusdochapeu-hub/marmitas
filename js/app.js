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
import { extractTextFromPdfFile, extractPdfTextAndPreviews } from './pdf-parser.js';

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

function renderNutritionPlanUploadSection(nutritionState, activePerson = 'casal') {
  const people = [
    {
      key: 'matheus',
      data: nutritionState.matheus,
      label: 'Matheus',
      avatar: '👨‍💻',
      accent: 'var(--brand-forest)',
      border: 'rgba(22, 163, 74, 0.3)',
      softBg: 'rgba(22, 163, 74, 0.06)'
    },
    {
      key: 'scarlet',
      data: nutritionState.scarlet,
      label: 'Scarlet',
      avatar: '👩‍💼',
      accent: '#0f766e',
      border: 'rgba(13, 148, 136, 0.3)',
      softBg: 'rgba(13, 148, 136, 0.06)'
    }
  ].filter(p => activePerson === 'casal' || activePerson === p.key);

  return `
    <div id="nutrition-plan-upload-section" class="dash-card" style="padding: 1rem; border: 1.5px solid rgba(22, 163, 74, 0.32); background: linear-gradient(180deg, rgba(22, 163, 74, 0.04), var(--bg-card)); margin-bottom: 1rem;">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
        <div>
          <h3 style="font-size: 1rem; font-weight: 800; color: var(--brand-forest); margin: 0; display: flex; align-items: center; gap: 0.4rem;">
            <span>📄🖼️</span> Plano Alimentar da Nutricionista (PDF ou Imagem)
          </h3>
          <p style="font-size: 0.74rem; color: var(--text-muted); margin: 0.12rem 0 0;">
            Suba o arquivo <strong>PDF</strong> ou <strong>foto/print</strong> do plano alimentar. O app salva o documento original para consulta e extrai as gramas das refeições automaticamente.
          </p>
        </div>
        <span style="font-size: 0.68rem; font-weight: 800; color: var(--brand-forest); background: rgba(22, 163, 74, 0.12); padding: 0.2rem 0.55rem; border-radius: var(--radius-full);">
          ✨ Suporta PDF, Print, Galeria, Câmera & OCR
        </span>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(285px, 1fr)); gap: 0.75rem;">
        ${people.map(p => {
          const pd = p.data;
          const pagesCount = Array.isArray(pd.pages) ? pd.pages.length : (pd.photo ? 1 : 0);
          const isPdf = pd.sourceType === 'pdf' || /\.pdf$/i.test(pd.sourceName || '');
          const typeLabel = isPdf
            ? `📄 PDF${pagesCount > 1 ? ` (${pagesCount} págs)` : ''}`
            : (pd.photo ? '🖼️ Imagem' : '📋 Padrão');
          const updatedDate = pd.updatedAt
            ? new Date(pd.updatedAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
            : '';

          return `
            <div data-plan-dropzone="${p.key}" style="background: var(--bg-card); border: 1.5px dashed ${p.border}; border-radius: var(--radius-md); padding: 0.8rem; display: flex; flex-direction: column; gap: 0.6rem; transition: all 0.15s ease;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
                <div style="display: flex; align-items: center; gap: 0.4rem;">
                  <span style="font-size: 1.25rem;">${p.avatar}</span>
                  <div>
                    <strong style="font-size: 0.9rem; color: ${p.accent};">Plano de ${p.label}</strong>
                    <div style="font-size: 0.68rem; color: var(--text-muted);">
                      ${pd.isCustom
                        ? `${escapeHtml(pd.sourceName || 'Plano personalizado')}${updatedDate ? ` • ${updatedDate}` : ''}`
                        : 'Usando cardápio padrão prescrito pela Nutri'}
                    </div>
                  </div>
                </div>
                <span style="font-size: 0.68rem; font-weight: 800; color: ${p.accent}; background: ${p.softBg}; padding: 0.16rem 0.5rem; border-radius: var(--radius-full);">
                  ${typeLabel}
                </span>
              </div>

              ${pd.photo ? `
                <div style="display: flex; align-items: center; gap: 0.65rem; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.5rem;">
                  <img src="${pd.photo}" alt="Preview do plano de ${p.label}" data-marmitas-view-photo="${p.key}" style="width: 58px; height: 58px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid ${p.border}; cursor: pointer; flex-shrink: 0;" title="Toque para abrir o plano em tela cheia" />
                  <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 0.76rem; font-weight: 800; color: ${p.accent}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                      ${isPdf ? '📄 PDF do Plano Anexado' : '🖼️ Imagem do Plano Anexada'}
                    </div>
                    <div style="font-size: 0.68rem; color: var(--text-muted); margin-bottom: 0.3rem;">
                      ${pagesCount > 1 ? `${pagesCount} páginas renderizadas • ` : ''}Toque para ler em tela cheia ou dar zoom
                    </div>
                    <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
                      <button type="button" class="btn btn-xs btn-primary" data-marmitas-view-photo="${p.key}" style="font-size: 0.68rem; padding: 0.16rem 0.5rem; font-weight: 800;">
                        👁️ Abrir Plano (${isPdf ? 'PDF' : 'Imagem'})
                      </button>
                      <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${p.key}" style="font-size: 0.68rem; padding: 0.16rem 0.5rem; font-weight: 700;">
                        📝 Revisar Gramas
                      </button>
                    </div>
                  </div>
                </div>
              ` : `
                <div data-pick-file="input-nutrition-any-${p.key}" style="background: ${p.softBg}; border: 1px dashed ${p.border}; border-radius: var(--radius-sm); padding: 0.6rem; text-align: center; cursor: pointer;">
                  <div style="font-size: 0.76rem; font-weight: 800; color: ${p.accent};">📤 Toque ou arraste o PDF ou Imagem do plano de ${p.label}</div>
                  <div style="font-size: 0.67rem; color: var(--text-muted); margin-top: 0.1rem;">Aceita arquivo .PDF, foto da câmera ou print/imagem da galeria</div>
                </div>
              `}

              <div style="display: flex; gap: 0.32rem; flex-wrap: wrap;">
                <button type="button" class="btn btn-xs btn-primary" data-pick-file="input-nutrition-any-${p.key}" style="font-weight: 800; flex: 1; justify-content: center;">
                  📤 Subir PDF ou Imagem
                </button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-pdf-${p.key}" style="font-weight: 700;" title="Escolher arquivo PDF">
                  📄 PDF
                </button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-gallery-${p.key}" style="font-weight: 700;" title="Escolher imagem ou print da galeria">
                  🖼️ Imagem
                </button>
                <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-camera-${p.key}" style="font-weight: 700;" title="Tirar foto com a câmera">
                  📸 Câmera
                </button>
                <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${p.key}" style="font-weight: 700;" title="Colar texto ou editar refeições">
                  📝 Editar
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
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

  const pagesCount = Array.isArray(personData.pages) ? personData.pages.length : (personData.photo ? 1 : 0);
  const isPdf = personData.sourceType === 'pdf' || /\.pdf$/i.test(personData.sourceName || '');

  return `
    <div data-plan-dropzone="${personKey}" style="background: var(--bg-card); border: 1px solid ${theme.border}; border-radius: var(--radius-md); padding: 0.85rem; box-shadow: 0 1px 3px rgba(0,0,0,0.03); display: flex; flex-direction: column; gap: 0.65rem;">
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
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-any-${personKey}" style="font-weight: 800; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem; color: ${theme.accent};">
          📤 PDF / Imagem
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-pdf-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📄 PDF
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-gallery-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          🖼️ Imagem
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-pick-file="input-nutrition-photo-camera-${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📸 Câmera
        </button>
        <button type="button" class="btn btn-xs btn-secondary" data-marmitas-edit-diary="${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
          📝 Colar Texto
        </button>
        ${personData.photo ? `
          <button type="button" class="btn btn-xs btn-secondary" data-marmitas-view-photo="${personKey}" style="font-weight: 700; border-radius: var(--radius-sm); padding: 0.28rem 0.55rem;">
            👁️ Ver ${isPdf ? 'PDF' : 'Imagem'}
          </button>
        ` : ''}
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

      ${personData.photo ? `
        <button type="button" data-marmitas-view-photo="${personKey}" style="display: flex; align-items: center; gap: 0.6rem; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.45rem 0.6rem; cursor: pointer; text-align: left; width: 100%;">
          <img src="${personData.photo}" alt="Plano alimentar de ${theme.label}" style="width: 46px; height: 46px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid ${theme.border}; flex-shrink: 0;" />
          <div style="min-width: 0; flex: 1;">
            <div style="font-size: 0.76rem; font-weight: 800; color: ${theme.accent};">
              ${isPdf ? `📄 PDF do Plano Alimentar anexado${pagesCount > 1 ? ` (${pagesCount} páginas)` : ''}` : '🖼️ Imagem do Plano Alimentar anexada'}
            </div>
            <div style="font-size: 0.68rem; color: var(--text-muted);">Toque para ampliar e consultar o documento original da nutricionista</div>
          </div>
        </button>
      ` : ''}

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
          <div style="display: flex; gap: 0.3rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${personKey}:arroz_padrao" style="font-size: 0.68rem; font-weight: 700;">🍚 Arroz tradicional</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${personKey}:trocar_macarrao" style="font-size: 0.68rem; font-weight: 700;">🍝 Trocar p/ Macarrão</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${personKey}:trocar_batata" style="font-size: 0.68rem; font-weight: 700;">🍠 Trocar p/ Batata-Doce</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${personKey}:manha_ovos" style="font-size: 0.68rem; font-weight: 700;">🥚 Manhã c/ 2 Ovos</button>
            <button type="button" class="btn btn-xs btn-secondary" data-marmitas-quick-preset="${personKey}:manha_queijo" style="font-size: 0.68rem; font-weight: 700;">🧀 Manhã c/ Queijo (40g)</button>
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

      ${(isRawOpen && personData.rawText) ? `
        <div style="background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 0.65rem; max-height: 220px; overflow-y: auto;">
          <div style="font-size: 0.7rem; font-weight: 700; color: var(--text-muted); margin-bottom: 0.35rem;">Texto importado da nutricionista (${theme.label}):</div>
          <pre style="margin: 0; white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 0.74rem; color: var(--text-secondary); line-height: 1.4;">${escapeHtml(personData.rawText)}</pre>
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

    ${renderNutritionPlanUploadSection(nutritionState, activePerson)}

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
    if (origW < 900) {
      scale = Math.min(2.5, 1200 / origW);
    } else if (origW > 1650) {
      scale = 1650 / origW;
    }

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

let pendingNutritionPhotoDataUrl = '';
let pendingNutritionPages = [];
let currentViewerPages = [];
let currentViewerPageIdx = 0;
let currentViewerZoomed = false;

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

function openPlanPhotoViewer(personKey, initialPageIdx = 0, overridePages = null, overrideTitle = '') {
  const ns = getNutritionState(state);
  const pd = ns[personKey === 'scarlet' ? 'scarlet' : 'matheus'];
  const label = personKey === 'scarlet' ? 'Scarlet' : 'Matheus';
  const pages = Array.isArray(overridePages) && overridePages.length > 0
    ? overridePages
    : (Array.isArray(pd.pages) && pd.pages.length > 0 ? pd.pages : (pd.photo ? [pd.photo] : []));

  if (pages.length === 0) {
    showToast('Nenhum PDF ou imagem anexada para visualizar.', 'info');
    return;
  }

  currentViewerPages = pages;
  currentViewerPageIdx = Math.max(0, Math.min(pages.length - 1, initialPageIdx || 0));
  currentViewerZoomed = false;

  const titleEl = document.getElementById('shopping-photo-viewer-title');
  if (titleEl) {
    const srcName = overrideTitle || pd.sourceName || `Plano de ${label}`;
    titleEl.textContent = `📄 Plano Alimentar — ${label} (${srcName})`;
  }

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
  if (zoomBtn) {
    zoomBtn.textContent = currentViewerZoomed ? '🔍 Ajustar Tela' : '🔍 Zoom +';
  }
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
  pendingNutritionPhotoDataUrl = cleanPages[0] || photoUrl || '';
  pendingNutritionPages = cleanPages;

  const box = document.getElementById('nutrition-diary-photo-preview-container');
  const img = document.getElementById('nutrition-diary-photo-preview-img');
  const badge = document.getElementById('nutrition-diary-preview-badge');
  const thumbs = document.getElementById('nutrition-diary-preview-thumbs');

  if (!box || !img) return;

  if (pendingNutritionPhotoDataUrl) {
    img.src = pendingNutritionPhotoDataUrl;
    box.style.display = 'block';
    const isPdf = sourceType === 'pdf' || /\.pdf$/i.test(sourceName || '');
    if (badge) {
      badge.textContent = isPdf
        ? `📄 PDF anexado${sourceName ? `: ${sourceName}` : ''}${cleanPages.length > 1 ? ` (${cleanPages.length} páginas)` : ''}`
        : `🖼️ Imagem anexada${sourceName ? `: ${sourceName}` : ''}`;
    }
    if (thumbs) {
      if (cleanPages.length > 1) {
        thumbs.innerHTML = cleanPages.map((pg, idx) => `
          <button type="button" class="btn btn-xs btn-secondary" data-modal-preview-page="${idx}" style="padding: 0.15rem 0.45rem; font-size: 0.68rem; font-weight: 700;">
            Pág. ${idx + 1}
          </button>
        `).join('');
      } else {
        thumbs.innerHTML = '';
      }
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

function updateModalPersonTabsUI(personKey) {
  const btnM = document.getElementById('btn-modal-switch-matheus');
  const btnS = document.getElementById('btn-modal-switch-scarlet');
  if (btnM) {
    btnM.className = `btn btn-xs ${personKey === 'matheus' ? 'btn-primary' : 'btn-secondary'}`;
  }
  if (btnS) {
    btnS.className = `btn btn-xs ${personKey === 'scarlet' ? 'btn-primary' : 'btn-secondary'}`;
  }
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

  setVal('nutri-manha-desc', meals?.manha?.descricao || '');
  setVal('nutri-manha-paes', meals?.manha?.paes ?? 0);
  setVal('nutri-manha-frutas', meals?.manha?.frutas ?? 0);
  setVal('nutri-manha-ovos', meals?.manha?.ovos ?? 0);
  setVal('nutri-manha-queijo', meals?.manha?.queijoG ?? 0);
  setVal('nutri-manha-requeijao', meals?.manha?.requeijaoG ?? 0);

  setVal('nutri-almoco-desc', meals?.almoco?.descricao || '');
  setVal('nutri-almoco-arroz', meals?.almoco?.arrozProntoG ?? 0);
  setVal('nutri-almoco-feijao', meals?.almoco?.feijaoProntoG ?? 0);
  setVal('nutri-almoco-carne', meals?.almoco?.carneProntaG ?? 0);
  setVal('nutri-almoco-macarrao', meals?.almoco?.macarraoProntoG ?? 0);
  setVal('nutri-almoco-batata', meals?.almoco?.batataDoceProntaG ?? 0);
  setVal('nutri-almoco-legumes', meals?.almoco?.legumesProntoG ?? 0);

  setVal('nutri-tarde-desc', meals?.tarde?.descricao || '');
  setVal('nutri-tarde-frutas', meals?.tarde?.frutas ?? 0);
  setVal('nutri-tarde-yopro', meals?.tarde?.yopro ?? 0);
  setVal('nutri-tarde-whey', meals?.tarde?.wheyG ?? 0);
  setVal('nutri-tarde-leite', meals?.tarde?.leiteEmPoG ?? 0);

  setVal('nutri-noite-desc', meals?.noite?.descricao || '');
  setVal('nutri-noite-paes', meals?.noite?.paes ?? 0);
  setVal('nutri-noite-carne', meals?.noite?.carneProntaG ?? 0);

  setDiaryFeedback(feedbackMsg || '', /^✅/.test(feedbackMsg || '') ? 'success' : (/^⚠️/.test(feedbackMsg || '') ? 'error' : 'info'));
}

function openNutritionDiaryModal(person, parsedOverride = null, sourceOverride = null, feedbackMsg = '', photoOverride = undefined, pagesOverride = undefined, sourceTypeOverride = '') {
  const personKey = person === 'scarlet' ? 'scarlet' : 'matheus';
  const label = personKey === 'scarlet' ? 'Scarlet' : 'Matheus';
  const avatar = personKey === 'scarlet' ? '👩‍💼' : '👨‍💻';

  const titleEl = document.getElementById('nutrition-diary-modal-title');
  if (titleEl) titleEl.textContent = `${avatar} Plano Alimentar — ${label}`;

  const personInput = document.getElementById('nutrition-diary-person');
  if (personInput) personInput.value = personKey;

  updateModalPersonTabsUI(personKey);

  const current = getNutritionState(state)[personKey];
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

function persistUploadedNutritionPlan(personKey, { sourceName, sourceType, rawText, photo, pages, meals }) {
  if (!state.nutrition || typeof state.nutrition !== 'object') {
    state.nutrition = {};
  }
  const cleanPages = Array.isArray(pages) && pages.length > 0 ? pages : (photo ? [photo] : []);
  state.nutrition[personKey] = {
    sourceName: sourceName || 'Plano da Nutri',
    sourceType: sourceType || 'pdf',
    rawText: String(rawText || '').slice(0, 6000),
    photo: cleanPages[0] || photo || '',
    pages: cleanPages,
    updatedAt: new Date().toISOString(),
    meals
  };
  saveAppState(state);
  renderMarmitasTab();
}

async function handleNutritionFileUpload(file, personKey) {
  if (!file) return;
  const pk = personKey === 'scarlet' ? 'scarlet' : 'matheus';
  const label = pk === 'scarlet' ? 'Scarlet' : 'Matheus';
  showToast(`⏳ Lendo PDF do plano alimentar de ${label}...`, 'info', 2500);

  try {
    let extractedText = '';
    let pageImages = [];
    const isTxt = file.type === 'text/plain' || /\.txt$/i.test(file.name || '');

    if (isTxt) {
      extractedText = await file.text();
    } else {
      const pdfRes = await extractPdfTextAndPreviews(file, { maxPreviewPages: 4, maxWidth: 1240, quality: 0.82 });
      extractedText = pdfRes.text || '';
      pageImages = Array.isArray(pdfRes.pageImages) ? pdfRes.pageImages : [];

      // Se o PDF for escaneado (sem camada de texto selecionável), roda OCR na 1ª página renderizada!
      if (!extractedText.trim() && pageImages.length > 0) {
        openNutritionDiaryModal(
          pk,
          null,
          file.name || 'Plano.pdf',
          '🔍 PDF escaneado detectado! Lendo texto da imagem do PDF via OCR...',
          pageImages[0],
          pageImages,
          'pdf'
        );
        try {
          const preprocessed = await preprocessImageForOcr(pageImages[0]);
          extractedText = await recognizeWithTesseract(
            preprocessed,
            (msg) => setDiaryFeedback(msg, 'info'),
            'PDF do plano alimentar'
          );
        } catch (ocrErr) {
          console.warn('[Marmitas] OCR de PDF escaneado falhou:', ocrErr);
        }
      }
    }

    const parsed = parseNutritionDiaryText(extractedText, pk);
    const previewPhoto = pageImages[0] || '';

    // Salva imediatamente no estado para que o PDF e suas páginas fiquem disponíveis mesmo se fechar o modal
    persistUploadedNutritionPlan(pk, {
      sourceName: file.name || 'Plano.pdf',
      sourceType: isTxt ? 'text' : 'pdf',
      rawText: parsed.rawText || extractedText,
      photo: previewPhoto,
      pages: pageImages,
      meals: parsed.meals
    });

    const feedback = parsed.detectedMealsCount > 0
      ? `✅ PDF importado e salvo (${file.name}): ${parsed.detectedMealsCount} refeições identificadas automaticamente! Confira abaixo se quiser ajustar alguma grama.`
      : `📄 PDF anexado e salvo (${file.name})! ${pageImages.length > 0 ? 'As páginas estão prontas para leitura visual.' : ''} Revise ou ajuste as gramas abaixo se desejar.`;

    openNutritionDiaryModal(pk, parsed, file.name || 'PDF importado', feedback, previewPhoto, pageImages, isTxt ? 'text' : 'pdf');
    showToast(`✅ Plano em PDF de ${label} salvo com sucesso!`, 'success', 3500);
  } catch (err) {
    console.error('[Marmitas] Erro ao ler PDF do plano alimentar:', err);
    showToast(err.message || 'Não foi possível ler o PDF. Você pode enviar uma imagem/print ou colar o texto.', 'error', 4500);
    openNutritionDiaryModal(pk, null, file.name || '', '⚠️ Não foi possível extrair texto automático deste PDF. Envie um print/imagem ou cole o texto abaixo.');
  }
}

async function handleNutritionPhotoUpload(file, personKey) {
  if (!file) return;
  const pk = personKey === 'scarlet' ? 'scarlet' : 'matheus';
  const label = pk === 'scarlet' ? 'Scarlet' : 'Matheus';
  showToast(`🖼️ Processando imagem do plano de ${label}...`, 'info', 2500);

  let compressedPhoto = '';
  try {
    compressedPhoto = await compressImageFile(file, 1280, 0.82);
  } catch (imgErr) {
    console.warn('[Marmitas] Falha ao comprimir imagem do plano:', imgErr);
  }

  const currentPerson = getNutritionState(state)[pk];
  // Salva a imagem imediatamente no estado para garantir que o anexo visual já fique disponível
  if (compressedPhoto) {
    persistUploadedNutritionPlan(pk, {
      sourceName: file.name || 'Imagem do Plano',
      sourceType: 'image',
      rawText: currentPerson.rawText || '',
      photo: compressedPhoto,
      pages: [compressedPhoto],
      meals: currentPerson.meals
    });
  }

  openNutritionDiaryModal(
    pk,
    null,
    file.name || 'Imagem do Plano',
    '🔍 Imagem anexada e salva! Lendo texto da imagem (OCR)...',
    compressedPhoto,
    compressedPhoto ? [compressedPhoto] : [],
    'image'
  );

  try {
    const preprocessed = await preprocessImageForOcr(file);
    const ocrText = await recognizeWithTesseract(
      preprocessed,
      (msg) => setDiaryFeedback(msg, 'info'),
      'plano alimentar'
    );

    if (ocrText && ocrText.trim().length >= 12) {
      const parsed = parseNutritionDiaryText(ocrText, pk);
      persistUploadedNutritionPlan(pk, {
        sourceName: file.name || 'Imagem do Plano',
        sourceType: 'image',
        rawText: parsed.rawText || ocrText.trim(),
        photo: compressedPhoto,
        pages: compressedPhoto ? [compressedPhoto] : [],
        meals: parsed.meals
      });

      const feedback = parsed.detectedMealsCount > 0
        ? `✅ Imagem lida e salva! ${parsed.detectedMealsCount} refeições identificadas automaticamente. Confira os valores abaixo!`
        : '🖼️ Imagem anexada e texto extraído! Revise as quantidades abaixo e clique em Salvar se ajustar algo.';

      fillDiaryModalFields(
        parsed.meals,
        ocrText.trim(),
        file.name || 'Imagem do Plano',
        feedback,
        compressedPhoto,
        compressedPhoto ? [compressedPhoto] : [],
        'image'
      );
      showToast(`✅ Plano em imagem de ${label} importado!`, 'success', 3500);
    } else {
      setDiaryFeedback('🖼️ Imagem do plano salva para consulta! Ajuste as gramas abaixo se desejar alterar a calculadora.', 'info');
      showToast(`✅ Imagem do plano de ${label} anexada!`, 'success', 3000);
    }
  } catch (errOcr) {
    console.warn('[Marmitas] OCR da imagem falhou (imagem mantida):', errOcr);
    setDiaryFeedback('🖼️ Imagem salva no plano! Não foi possível ler o texto automaticamente; ajuste os campos abaixo se necessário.', 'info');
  }
}

async function handleNutritionAnyFileUpload(file, personKey) {
  if (!file) return;
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  if (type.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|bmp|heic)$/i.test(name)) {
    await handleNutritionPhotoUpload(file, personKey);
  } else {
    await handleNutritionFileUpload(file, personKey);
  }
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

    const editDiaryBtn = e.target.closest('[data-marmitas-edit-diary]');
    if (editDiaryBtn) {
      const pk = editDiaryBtn.getAttribute('data-marmitas-edit-diary') === 'scarlet' ? 'scarlet' : 'matheus';
      playSubtleClick(state?.settings?.soundEnabled);
      openNutritionDiaryModal(pk);
      return;
    }

    const viewPhotoBtn = e.target.closest('[data-marmitas-view-photo]');
    if (viewPhotoBtn) {
      const pk = viewPhotoBtn.getAttribute('data-marmitas-view-photo') === 'scarlet' ? 'scarlet' : 'matheus';
      playSubtleClick(state?.settings?.soundEnabled);
      openPlanPhotoViewer(pk, 0);
      return;
    }

    const toggleRawBtn = e.target.closest('[data-marmitas-toggle-raw]');
    if (toggleRawBtn) {
      const pk = toggleRawBtn.getAttribute('data-marmitas-toggle-raw') === 'scarlet' ? 'scarlet' : 'matheus';
      currentMarmitasExpandedRaw[pk] = !currentMarmitasExpandedRaw[pk];
      playSubtleClick(state?.settings?.soundEnabled);
      renderMarmitasTab();
      return;
    }

    const resetBtn = e.target.closest('[data-marmitas-reset]');
    if (resetBtn) {
      const pk = resetBtn.getAttribute('data-marmitas-reset') === 'scarlet' ? 'scarlet' : 'matheus';
      const label = pk === 'scarlet' ? 'Scarlet' : 'Matheus';
      if (confirm(`Restaurar o cardápio padrão da nutricionista para ${label}?`)) {
        if (!state.nutrition) state.nutrition = {};
        state.nutrition[pk] = { reset: true };
        saveAppState(state);
        renderMarmitasTab();
        showToast(`↩️ Cardápio padrão de ${label} restaurado!`);
      }
      return;
    }

    const quickPresetBtn = e.target.closest('[data-marmitas-quick-preset]');
    if (quickPresetBtn) {
      const [pKey, preset] = (quickPresetBtn.getAttribute('data-marmitas-quick-preset') || '').split(':');
      const pk = pKey === 'scarlet' ? 'scarlet' : 'matheus';
      const box = root.querySelector(`[data-quick-edit-box="${pk}"]`);
      if (!box) return;
      const setField = (mealField, val) => {
        const input = box.querySelector(`[data-quick-field="${mealField}"]`);
        if (input) input.value = String(val);
      };
      const baseAlm = DEFAULT_NUTRITION_MEALS[pk].almoco;
      if (preset === 'arroz_padrao') {
        setField('almoco.arrozProntoG', baseAlm.arrozProntoG);
        setField('almoco.macarraoProntoG', 0);
        setField('almoco.batataDoceProntaG', 0);
      } else if (preset === 'trocar_macarrao') {
        setField('almoco.arrozProntoG', 0);
        setField('almoco.macarraoProntoG', baseAlm.arrozProntoG + 20);
        setField('almoco.batataDoceProntaG', 0);
      } else if (preset === 'trocar_batata') {
        setField('almoco.arrozProntoG', 0);
        setField('almoco.macarraoProntoG', 0);
        setField('almoco.batataDoceProntaG', baseAlm.arrozProntoG + 30);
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
        sourceName: curPerson.sourceName || 'Editado no card',
        sourceType: curPerson.sourceType || '',
        rawText: curPerson.rawText || '',
        photo: curPerson.photo || '',
        pages: curPerson.pages || [],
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

  // Drag & Drop nas zonas de Plano Alimentar (cards principais e modal)
  root.addEventListener('dragover', (e) => {
    const dz = e.target.closest('[data-plan-dropzone]');
    if (dz) {
      e.preventDefault();
      dz.style.borderColor = '#15803d';
      dz.style.background = 'rgba(22, 163, 74, 0.08)';
    }
  });
  root.addEventListener('dragleave', (e) => {
    const dz = e.target.closest('[data-plan-dropzone]');
    if (dz && !dz.contains(e.relatedTarget)) {
      dz.style.borderColor = '';
      dz.style.background = '';
    }
  });
  root.addEventListener('drop', async (e) => {
    const dz = e.target.closest('[data-plan-dropzone]');
    if (!dz) return;
    e.preventDefault();
    dz.style.borderColor = '';
    dz.style.background = '';
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) {
      const pk = dz.getAttribute('data-plan-dropzone') === 'scarlet' ? 'scarlet' : 'matheus';
      await handleNutritionAnyFileUpload(file, pk);
    }
  });

  // Helper para vincular inputs de arquivo (PDF, Imagem, Câmera e Unificado)
  const bindFileInput = (id, fn) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) await fn(file);
      e.target.value = '';
    });
  };

  const getModalPersonKey = () => {
    const personInput = document.getElementById('nutrition-diary-person');
    return (personInput && personInput.value === 'scarlet') ? 'scarlet' : 'matheus';
  };

  ['matheus', 'scarlet'].forEach((personKey) => {
    bindFileInput(`input-nutrition-any-${personKey}`, (file) => handleNutritionAnyFileUpload(file, personKey));
    bindFileInput(`input-nutrition-pdf-${personKey}`, (file) => handleNutritionFileUpload(file, personKey));
    bindFileInput(`input-nutrition-photo-camera-${personKey}`, (file) => handleNutritionPhotoUpload(file, personKey));
    bindFileInput(`input-nutrition-photo-gallery-${personKey}`, (file) => handleNutritionPhotoUpload(file, personKey));
  });

  bindFileInput('input-nutrition-any-modal', (file) => handleNutritionAnyFileUpload(file, getModalPersonKey()));
  bindFileInput('input-nutrition-pdf-modal', (file) => handleNutritionFileUpload(file, getModalPersonKey()));
  bindFileInput('input-nutrition-photo-camera-modal', (file) => handleNutritionPhotoUpload(file, getModalPersonKey()));
  bindFileInput('input-nutrition-photo-gallery-modal', (file) => handleNutritionPhotoUpload(file, getModalPersonKey()));

  // Eventos do Modal do Plano Alimentar
  const diaryModal = document.getElementById('modal-nutrition-diary');
  if (diaryModal) {
    diaryModal.addEventListener('click', (e) => {
      if (e.target === diaryModal || e.target.closest('[data-close-modal]')) {
        closeModal('modal-nutrition-diary');
        return;
      }
      const pickBtn = e.target.closest('[data-pick-file]');
      if (pickBtn) {
        const inputEl = document.getElementById(pickBtn.getAttribute('data-pick-file'));
        if (inputEl) inputEl.click();
        return;
      }
      const switchBtn = e.target.closest('[data-modal-switch-person]');
      if (switchBtn) {
        const pk = switchBtn.getAttribute('data-modal-switch-person') === 'scarlet' ? 'scarlet' : 'matheus';
        playSubtleClick(state?.settings?.soundEnabled);
        openNutritionDiaryModal(pk);
        return;
      }
      const pageThumbBtn = e.target.closest('[data-modal-preview-page]');
      if (pageThumbBtn) {
        const idx = parseInt(pageThumbBtn.getAttribute('data-modal-preview-page'), 10) || 0;
        const img = document.getElementById('nutrition-diary-photo-preview-img');
        if (img && pendingNutritionPages[idx]) {
          img.src = pendingNutritionPages[idx];
        }
        return;
      }
      if (e.target.closest('#btn-modal-open-fullscreen-preview') || e.target.closest('#nutrition-diary-preview-click-area')) {
        const pk = getModalPersonKey();
        const srcName = document.getElementById('nutrition-diary-source-name')?.value || '';
        openPlanPhotoViewer(pk, 0, pendingNutritionPages, srcName);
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
        const pk = getModalPersonKey();
        const text = rawInput ? rawInput.value : '';
        if (!text.trim()) {
          showToast('Cole o texto ou suba um PDF/imagem antes de interpretar.', 'info');
          return;
        }
        const parsed = parseNutritionDiaryText(text, pk);
        const feedback = parsed.detectedMealsCount > 0
          ? `✅ ${parsed.detectedMealsCount} refeições extraídas do texto! Confira os campos abaixo e salve.`
          : 'ℹ️ Texto processado. Confira ou ajuste os campos das refeições abaixo.';
        fillDiaryModalFields(
          parsed.meals,
          text,
          (sourceInput && sourceInput.value) ? sourceInput.value : 'Texto da Nutri',
          feedback,
          undefined,
          undefined,
          (typeInput && typeInput.value) ? typeInput.value : 'text'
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
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) {
          await handleNutritionAnyFileUpload(file, getModalPersonKey());
        }
      });
    }
  }

  const diaryForm = document.getElementById('form-nutrition-diary');
  if (diaryForm) {
    diaryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const num = (id) => {
        const el = document.getElementById(id);
        const val = parseFloat(el ? el.value : 0);
        return Number.isFinite(val) && val >= 0 ? Math.round(val) : 0;
      };
      const str = (id) => {
        const el = document.getElementById(id);
        return el ? el.value.trim() : '';
      };

      const pk = str('nutrition-diary-person') === 'scarlet' ? 'scarlet' : 'matheus';
      const label = pk === 'scarlet' ? 'Scarlet' : 'Matheus';
      const rawText = str('nutrition-diary-raw-text');
      const sourceType = str('nutrition-diary-source-type') || (pendingNutritionPages.length > 0 ? 'image' : (rawText ? 'text' : 'manual'));
      const sourceName = str('nutrition-diary-source-name') || (pendingNutritionPages.length > 0 ? 'Plano da Nutri' : (rawText ? 'Texto da Nutri' : 'Editado manualmente'));

      const nextMeals = {
        manha: {
          descricao: str('nutri-manha-desc'),
          paes: num('nutri-manha-paes'),
          frutas: num('nutri-manha-frutas'),
          ovos: num('nutri-manha-ovos'),
          queijoG: num('nutri-manha-queijo'),
          requeijaoG: num('nutri-manha-requeijao')
        },
        almoco: {
          descricao: str('nutri-almoco-desc'),
          arrozProntoG: num('nutri-almoco-arroz'),
          feijaoProntoG: num('nutri-almoco-feijao'),
          carneProntaG: num('nutri-almoco-carne'),
          macarraoProntoG: num('nutri-almoco-macarrao'),
          batataDoceProntaG: num('nutri-almoco-batata'),
          legumesProntoG: num('nutri-almoco-legumes')
        },
        tarde: {
          descricao: str('nutri-tarde-desc'),
          frutas: num('nutri-tarde-frutas'),
          yopro: num('nutri-tarde-yopro'),
          wheyG: num('nutri-tarde-whey'),
          leiteEmPoG: num('nutri-tarde-leite')
        },
        noite: {
          descricao: str('nutri-noite-desc'),
          paes: num('nutri-noite-paes'),
          carneProntaG: num('nutri-noite-carne')
        }
      };

      const autoDescs = buildAutoMealDescriptions(nextMeals, pk);
      if (!nextMeals.manha.descricao) nextMeals.manha.descricao = autoDescs.manha;
      if (!nextMeals.almoco.descricao) nextMeals.almoco.descricao = autoDescs.almoco;
      if (!nextMeals.tarde.descricao) nextMeals.tarde.descricao = autoDescs.tarde;
      if (!nextMeals.noite.descricao) nextMeals.noite.descricao = autoDescs.noite;

      persistUploadedNutritionPlan(pk, {
        sourceName,
        sourceType,
        rawText,
        photo: pendingNutritionPhotoDataUrl || '',
        pages: pendingNutritionPages,
        meals: nextMeals
      });

      closeModal('modal-nutrition-diary');
      showToast(`✅ Plano alimentar de ${label} salvo e calculadora atualizada!`, 'success', 3500);
    });
  }

  // Eventos do Modal Visualizador em Tela Cheia (PDF multipágina ou Imagem)
  const photoViewerModal = document.getElementById('modal-shopping-photo-viewer');
  if (photoViewerModal) {
    photoViewerModal.addEventListener('click', (e) => {
      if (e.target === photoViewerModal || e.target.closest('#btn-close-photo-viewer') || e.target.closest('[data-close-modal]')) {
        closeModal('modal-shopping-photo-viewer');
        return;
      }
      if (e.target.closest('#btn-photo-viewer-prev')) {
        if (currentViewerPageIdx > 0) {
          currentViewerPageIdx--;
          updatePhotoViewerPage();
        }
        return;
      }
      if (e.target.closest('#btn-photo-viewer-next')) {
        if (currentViewerPageIdx < currentViewerPages.length - 1) {
          currentViewerPageIdx++;
          updatePhotoViewerPage();
        }
        return;
      }
      if (e.target.closest('#btn-photo-viewer-zoom')) {
        currentViewerZoomed = !currentViewerZoomed;
        updatePhotoViewerPage();
        return;
      }
    });
  }

  // Botões do Cabeçalho
  document.getElementById('btn-header-open-plan')?.addEventListener('click', () => {
    const defaultPerson = currentMarmitasPerson === 'scarlet' ? 'scarlet' : 'matheus';
    openNutritionDiaryModal(defaultPerson);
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
