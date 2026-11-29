// ============================================================
//  MARMITAS & NUTRI - MOTOR NUTRICIONAL & PLANEJAMENTO
//  Independente para qualquer usuário ou grupo de pessoas
// ============================================================

export const PROFILE_AVATARS = ['👤', '🧑‍🍳', '💪', '🥗', '🏃', '👩‍💼', '👨‍💻', '🥑', '🌿', '⭐'];

/**
 * Cria um plano alimentar vazio (zerado) para um novo usuário.
 */
export function createEmptyMeals(nome = 'Meu Plano', avatar = '👤') {
  return {
    nome,
    avatar,
    manha: {
      descricao: '',
      paes: 0,
      frutas: 0,
      ovos: 0,
      queijoG: 0,
      requeijaoG: 0
    },
    almoco: {
      descricao: '',
      arrozProntoG: 0,
      feijaoProntoG: 0,
      carneProntaG: 0,
      macarraoProntoG: 0,
      batataDoceProntaG: 0,
      legumesProntoG: 0
    },
    tarde: {
      descricao: '',
      frutas: 0,
      yopro: 0,
      wheyG: 0,
      leiteEmPoG: 0
    },
    noite: {
      descricao: '',
      paes: 0,
      carneProntaG: 0,
      arrozProntoG: 0,
      feijaoProntoG: 0,
      macarraoProntoG: 0,
      batataDoceProntaG: 0,
      legumesProntoG: 0,
      ovos: 0
    }
  };
}

/**
 * Modelo de exemplo opcional (caso o usuário queira testar o app antes de subir o próprio plano).
 */
export function createExampleMeals(nome = 'Plano Exemplo', avatar = '🥗') {
  return {
    nome,
    avatar,
    manha: {
      descricao: '01 fruta + 01 pão com 2 ovos e 20g requeijão',
      paes: 1,
      frutas: 1,
      ovos: 2,
      queijoG: 0,
      requeijaoG: 20
    },
    almoco: {
      descricao: '100g arroz cozido + 90g feijão cozido + 130g carne/frango cozido + 80g legumes',
      arrozProntoG: 100,
      feijaoProntoG: 90,
      carneProntaG: 130,
      macarraoProntoG: 0,
      batataDoceProntaG: 0,
      legumesProntoG: 80
    },
    tarde: {
      descricao: '01 fruta + 30g whey protein com 20g leite em pó',
      frutas: 1,
      yopro: 0,
      wheyG: 30,
      leiteEmPoG: 20
    },
    noite: {
      descricao: '01 pão com 140g de carne cozida',
      paes: 1,
      carneProntaG: 140,
      arrozProntoG: 0,
      feijaoProntoG: 0,
      macarraoProntoG: 0,
      batataDoceProntaG: 0,
      legumesProntoG: 0,
      ovos: 0
    }
  };
}

/**
 * Fatores de Cocção & Rendimento (Tabela Ornellas / UAN):
 * - Carne vermelha (bovina): ~60% rendimento térmico -> 540g pronta ≈ 900g crua (x1.67)
 * - Carne suína (lombo/bisteca): ~68% rendimento térmico -> 100g crua ≈ 68g pronta (x1.47)
 * - Frango (peito grelhado/cozido): ~72% rendimento térmico -> 100g cru ≈ 72g pronto (x1.39)
 * - Arroz: 100g cru rende 220g cozido (x2.2)
 * - Feijão: 100g cru rende 260g cozido (x2.6)
 * - Macarrão: 100g cru rende ~250g cozido (x2.5)
 * - Batata-doce: compra bruta com casca -> 100g com casca ≈ 90g cozida (0.90x)
 */
export const COOKING_FACTORS = {
  carneCruaMult: 900 / 540,
  carneVermelhaCruaMult: 900 / 540,
  carneSuinaCruaMult: 1 / 0.68,
  frangoCruaMult: 1 / 0.72,
  arrozCruDiv: 2.2,
  feijaoCruDiv: 2.6,
  macarraoCruDiv: 2.5,
  batataDoceBrutaRend: 0.90
};

export function isSafePhotoDataUrl(value) {
  return typeof value === 'string' &&
    /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(value);
}

/**
 * Normaliza a estrutura de refeições de um perfil garantindo todos os campos numéricos válidos.
 */
export function normalizeMealsShape(meals, nome = 'Meu Plano', avatar = '👤') {
  const empty = createEmptyMeals(nome, avatar);
  const src = (meals && typeof meals === 'object') ? meals : {};
  const n = (v) => {
    const num = Number(v);
    return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
  };
  const s = (v) => (typeof v === 'string' ? v.trim() : '');

  return {
    nome: s(src.nome) || nome,
    avatar: s(src.avatar) || avatar,
    manha: {
      descricao: s(src.manha?.descricao),
      paes: n(src.manha?.paes),
      frutas: n(src.manha?.frutas),
      ovos: n(src.manha?.ovos),
      queijoG: n(src.manha?.queijoG),
      requeijaoG: n(src.manha?.requeijaoG)
    },
    almoco: {
      descricao: s(src.almoco?.descricao),
      arrozProntoG: n(src.almoco?.arrozProntoG),
      feijaoProntoG: n(src.almoco?.feijaoProntoG),
      carneProntaG: n(src.almoco?.carneProntaG),
      macarraoProntoG: n(src.almoco?.macarraoProntoG),
      batataDoceProntaG: n(src.almoco?.batataDoceProntaG),
      legumesProntoG: n(src.almoco?.legumesProntoG)
    },
    tarde: {
      descricao: s(src.tarde?.descricao),
      frutas: n(src.tarde?.frutas),
      yopro: n(src.tarde?.yopro),
      wheyG: n(src.tarde?.wheyG),
      leiteEmPoG: n(src.tarde?.leiteEmPoG)
    },
    noite: {
      descricao: s(src.noite?.descricao),
      paes: n(src.noite?.paes),
      carneProntaG: n(src.noite?.carneProntaG),
      arrozProntoG: n(src.noite?.arrozProntoG),
      feijaoProntoG: n(src.noite?.feijaoProntoG),
      macarraoProntoG: n(src.noite?.macarraoProntoG),
      batataDoceProntaG: n(src.noite?.batataDoceProntaG),
      legumesProntoG: n(src.noite?.legumesProntoG),
      ovos: n(src.noite?.ovos)
    }
  };
}

/**
 * Normaliza um perfil individual salvo no estado do app.
 */
export function normalizeProfile(rawProfile, index = 0) {
  const src = (rawProfile && typeof rawProfile === 'object') ? rawProfile : {};
  const id = (typeof src.id === 'string' && src.id.trim()) ? src.id.trim() : `pessoa_${index + 1}`;
  const nome = (typeof src.nome === 'string' && src.nome.trim()) ? src.nome.trim() : `Pessoa ${index + 1}`;
  const avatar = (typeof src.avatar === 'string' && src.avatar.trim()) ? src.avatar.trim() : PROFILE_AVATARS[index % PROFILE_AVATARS.length];

  const pages = Array.isArray(src.pages) ? src.pages.filter(isSafePhotoDataUrl).slice(0, 6) : [];
  const photo = isSafePhotoDataUrl(src.photo) ? src.photo : (pages[0] || '');
  if (photo && pages.length === 0) pages.push(photo);

  const sourceName = typeof src.sourceName === 'string' ? src.sourceName : '';
  const sourceType = typeof src.sourceType === 'string' && src.sourceType
    ? src.sourceType
    : (/\.pdf$/i.test(sourceName) ? 'pdf' : (photo ? 'image' : ''));
  const rawText = typeof src.rawText === 'string' ? src.rawText : '';
  const meals = normalizeMealsShape(src.meals, nome, avatar);

  const hasMealsData = Boolean(
    meals.manha.paes || meals.manha.frutas || meals.manha.ovos || meals.manha.queijoG || meals.manha.requeijaoG ||
    meals.almoco.arrozProntoG || meals.almoco.feijaoProntoG || meals.almoco.carneProntaG || meals.almoco.macarraoProntoG || meals.almoco.batataDoceProntaG || meals.almoco.legumesProntoG ||
    meals.tarde.frutas || meals.tarde.yopro || meals.tarde.wheyG || meals.tarde.leiteEmPoG ||
    meals.noite.paes || meals.noite.carneProntaG || meals.noite.arrozProntoG || meals.noite.feijaoProntoG || meals.noite.macarraoProntoG || meals.noite.batataDoceProntaG || meals.noite.ovos
  );

  return {
    id,
    nome,
    avatar,
    sourceName,
    sourceType,
    rawText,
    photo,
    pages,
    updatedAt: src.updatedAt || null,
    hasPlan: Boolean(hasMealsData || sourceName || rawText || photo || pages.length),
    meals
  };
}

/**
 * Normaliza e retorna o estado nutricional completo a partir do state do app.
 */
export function getNutritionState(state) {
  const safeState = (state && typeof state === 'object') ? state : {};
  let rawProfiles = [];

  if (Array.isArray(safeState.profiles)) {
    rawProfiles = safeState.profiles;
  } else if (safeState.nutrition && typeof safeState.nutrition === 'object') {
    rawProfiles = Object.entries(safeState.nutrition)
      .filter(([key, val]) => key !== 'prepChecklist' && val && typeof val === 'object')
      .map(([key, val]) => ({
        id: val.id || key,
        nome: val.nome || val.meals?.nome || key,
        avatar: val.avatar || val.meals?.avatar || '👤',
        ...val
      }));
  }

  const profiles = rawProfiles.map((p, idx) => normalizeProfile(p, idx));
  const byId = {};
  for (const p of profiles) {
    byId[p.id] = p;
  }

  const prepChecklist = (safeState.prepChecklist && typeof safeState.prepChecklist === 'object' && !Array.isArray(safeState.prepChecklist))
    ? { ...safeState.prepChecklist }
    : ((safeState.nutrition?.prepChecklist && typeof safeState.nutrition.prepChecklist === 'object' && !Array.isArray(safeState.nutrition.prepChecklist))
      ? { ...safeState.nutrition.prepChecklist }
      : {});

  return {
    profiles,
    byId,
    prepChecklist
  };
}

/**
 * Converte qualquer formato aceito (array de perfis, objeto { [id]: profile/meals }, ou meals único)
 * para uma lista filtrada de perfis normalizados `{ id, nome, avatar, meals }`.
 */
export function resolveActiveProfiles(mealsInput = null, personFilter = 'all') {
  let list = [];

  if (!mealsInput) {
    list = [{ id: 'exemplo', nome: 'Plano Exemplo', avatar: '🥗', meals: createExampleMeals() }];
  } else if (Array.isArray(mealsInput)) {
    list = mealsInput.map((item, idx) => {
      if (item && item.meals) {
        const nome = item.nome || item.meals.nome || `Pessoa ${idx + 1}`;
        const avatar = item.avatar || item.meals.avatar || PROFILE_AVATARS[idx % PROFILE_AVATARS.length];
        return {
          id: item.id || `pessoa_${idx + 1}`,
          nome,
          avatar,
          meals: normalizeMealsShape(item.meals, nome, avatar)
        };
      }
      const nome = item?.nome || `Pessoa ${idx + 1}`;
      const avatar = item?.avatar || PROFILE_AVATARS[idx % PROFILE_AVATARS.length];
      return {
        id: item?.id || `pessoa_${idx + 1}`,
        nome,
        avatar,
        meals: normalizeMealsShape(item, nome, avatar)
      };
    });
  } else if (typeof mealsInput === 'object') {
    if (mealsInput.manha || mealsInput.almoco || mealsInput.tarde || mealsInput.noite) {
      const nome = mealsInput.nome || 'Meu Plano';
      const avatar = mealsInput.avatar || '👤';
      list = [{ id: mealsInput.id || 'user_1', nome, avatar, meals: normalizeMealsShape(mealsInput, nome, avatar) }];
    } else {
      list = Object.entries(mealsInput)
        .filter(([key, val]) => key !== 'prepChecklist' && val && typeof val === 'object')
        .map(([key, val], idx) => {
          const m = val.meals || val;
          const nome = val.nome || m.nome || key;
          const avatar = val.avatar || m.avatar || PROFILE_AVATARS[idx % PROFILE_AVATARS.length];
          return {
            id: val.id || key,
            nome,
            avatar,
            meals: normalizeMealsShape(m, nome, avatar)
          };
        });
    }
  }

  if (list.length === 0) {
    list = [{ id: 'user_1', nome: 'Meu Plano', avatar: '👤', meals: createEmptyMeals('Meu Plano', '👤') }];
  }

  if (!personFilter || personFilter === 'all' || personFilter === 'casal') {
    return list;
  }

  const matched = list.filter(p => p.id === personFilter);
  return matched.length > 0 ? matched : list;
}

/**
 * Reconstrói automaticamente as descrições legíveis das 4 refeições a partir das gramaturas/unidades.
 */
export function buildAutoMealDescriptions(meals) {
  const m = normalizeMealsShape(meals);

  // Manhã
  const manhaParts = [];
  if (m.manha.frutas > 0) manhaParts.push(`${String(m.manha.frutas).padStart(2, '0')} ${m.manha.frutas === 1 ? 'fruta' : 'frutas'}`);
  if (m.manha.paes > 0) {
    const acompanhamento = [];
    if (m.manha.ovos > 0) acompanhamento.push(`${m.manha.ovos} ${m.manha.ovos === 1 ? 'ovo' : 'ovos'}`);
    if (m.manha.queijoG > 0) acompanhamento.push(`${m.manha.queijoG}g queijo`);
    if (m.manha.requeijaoG > 0) acompanhamento.push(`${m.manha.requeijaoG}g requeijão`);
    const acompStr = acompanhamento.length > 0 ? ` com ${acompanhamento.join(' e ')}` : '';
    manhaParts.push(`${String(m.manha.paes).padStart(2, '0')} ${m.manha.paes === 1 ? 'pão' : 'pães'}${acompStr}`);
  } else {
    if (m.manha.ovos > 0) manhaParts.push(`${m.manha.ovos} ${m.manha.ovos === 1 ? 'ovo' : 'ovos'}`);
    if (m.manha.queijoG > 0) manhaParts.push(`${m.manha.queijoG}g queijo`);
    if (m.manha.requeijaoG > 0) manhaParts.push(`${m.manha.requeijaoG}g requeijão`);
  }

  // Almoço
  const almocoParts = [];
  if (m.almoco.arrozProntoG > 0) almocoParts.push(`${m.almoco.arrozProntoG}g arroz cozido`);
  if (m.almoco.macarraoProntoG > 0) almocoParts.push(`${m.almoco.macarraoProntoG}g macarrão cozido`);
  if (m.almoco.batataDoceProntaG > 0) almocoParts.push(`${m.almoco.batataDoceProntaG}g batata-doce/tubérculo`);
  if (m.almoco.feijaoProntoG > 0) almocoParts.push(`${m.almoco.feijaoProntoG}g feijão cozido`);
  if (m.almoco.carneProntaG > 0) almocoParts.push(`${m.almoco.carneProntaG}g carne/proteína cozida`);
  if (m.almoco.legumesProntoG > 0) almocoParts.push(`${m.almoco.legumesProntoG}g legumes/salada`);

  // Tarde
  const tardeParts = [];
  if (m.tarde.frutas > 0) tardeParts.push(`${String(m.tarde.frutas).padStart(2, '0')} ${m.tarde.frutas === 1 ? 'fruta' : 'frutas'}`);
  if (m.tarde.yopro > 0) tardeParts.push(`${String(m.tarde.yopro).padStart(2, '0')} bebida/iogurte proteico`);
  if (m.tarde.wheyG > 0) {
    const leiteStr = m.tarde.leiteEmPoG > 0 ? ` com ${m.tarde.leiteEmPoG}g leite em pó` : '';
    tardeParts.push(`${m.tarde.wheyG}g whey protein${leiteStr}`);
  } else if (m.tarde.leiteEmPoG > 0) {
    tardeParts.push(`${m.tarde.leiteEmPoG}g leite em pó`);
  }

  // Noite
  const noiteParts = [];
  if (m.noite.paes > 0) {
    const acomp = [];
    if (m.noite.carneProntaG > 0) acomp.push(`${m.noite.carneProntaG}g carne cozida`);
    if (m.noite.ovos > 0) acomp.push(`${m.noite.ovos} ${m.noite.ovos === 1 ? 'ovo' : 'ovos'}`);
    const acompStr = acomp.length > 0 ? ` com ${acomp.join(' e ')}` : '';
    noiteParts.push(`${String(m.noite.paes).padStart(2, '0')} ${m.noite.paes === 1 ? 'pão' : 'pães'}${acompStr}`);
  } else {
    if (m.noite.arrozProntoG > 0) noiteParts.push(`${m.noite.arrozProntoG}g arroz cozido`);
    if (m.noite.macarraoProntoG > 0) noiteParts.push(`${m.noite.macarraoProntoG}g macarrão cozido`);
    if (m.noite.batataDoceProntaG > 0) noiteParts.push(`${m.noite.batataDoceProntaG}g batata-doce/tubérculo`);
    if (m.noite.feijaoProntoG > 0) noiteParts.push(`${m.noite.feijaoProntoG}g feijão cozido`);
    if (m.noite.carneProntaG > 0) noiteParts.push(`${m.noite.carneProntaG}g carne/proteína cozida`);
    if (m.noite.ovos > 0) noiteParts.push(`${m.noite.ovos} ${m.noite.ovos === 1 ? 'ovo' : 'ovos'}`);
    if (m.noite.legumesProntoG > 0) noiteParts.push(`${m.noite.legumesProntoG}g legumes/salada`);
  }

  return {
    manha: manhaParts.join(' + ') || 'Não informado',
    almoco: almocoParts.join(' + ') || 'Não informado',
    tarde: tardeParts.join(' + ') || 'Não informado',
    noite: noiteParts.join(' + ') || 'Não informado'
  };
}

function ptNumberToFloat(token) {
  if (token === null || token === undefined) return 0;
  const low = String(token).toLowerCase().trim();
  const map = {
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4,
    cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10
  };
  if (map[low] !== undefined) return map[low];

  let normalized = low.replace(/\s/g, '');
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = normalized.replace(',', '.');
  }
  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

const NUMBER_TOKEN = '(?<![\\d.,])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';
const COUNT_TOKEN = '(?<![\\d.,])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)';

function extractGramsFor(text, ingredientRegex, unitFallback = null) {
  if (!text) return null;
  const beforeRe = new RegExp(`${NUMBER_TOKEN}\\s*(?:g|gr|gramas?)\\s*(?:de\\s+)?(?:${ingredientRegex})`, 'i');
  const m1 = text.match(beforeRe);
  if (m1) return Math.round(ptNumberToFloat(m1[1]));

  const afterColonRe = new RegExp(`(?:${ingredientRegex})[^\\n:;]{0,30}?[:;(]\\s*${NUMBER_TOKEN}\\s*(?:g|gr|gramas?)`, 'i');
  const m2a = text.match(afterColonRe);
  if (m2a) return Math.round(ptNumberToFloat(m2a[1]));

  const afterRe = new RegExp(`(?:${ingredientRegex})\\s+${NUMBER_TOKEN}\\s*(?:g|gr|gramas?)`, 'i');
  const m2 = text.match(afterRe);
  if (m2) return Math.round(ptNumberToFloat(m2[1]));

  if (unitFallback) {
    const unitRe = new RegExp(`${COUNT_TOKEN}\\s*(?:${unitFallback.unitPattern})\\s*(?:de\\s+)?(?:${ingredientRegex})`, 'i');
    const m3 = text.match(unitRe);
    if (m3) return Math.round(ptNumberToFloat(m3[1]) * unitFallback.gramsPerUnit);
  }

  return null;
}

function extractCountFor(text, ingredientRegex, extraUnitPattern = '') {
  if (!text) return null;
  const unitClause = extraUnitPattern
    ? `(?:${extraUnitPattern}|un(?:idades?)?\\s*(?:de\\s*)?|caixinha[s]?\\s*(?:de\\s*)?|por[cç][aãõ]e?s?\\s*(?:de\\s*)?)`
    : `(?:un(?:idades?)?\\s*(?:de\\s*)?|caixinha[s]?\\s*(?:de\\s*)?|por[cç][aãõ]e?s?\\s*(?:de\\s*)?)`;
  const countRe = new RegExp(`${COUNT_TOKEN}\\s*${unitClause}?(?:${ingredientRegex})`, 'i');
  const m = text.match(countRe);
  if (m) return Math.round(ptNumberToFloat(m[1]));

  const bareRe = new RegExp(`(?:^|[\\s,(;])(?:${ingredientRegex})(?=$|[\\s,.;:)])`, 'i');
  if (bareRe.test(text)) return 1;
  return null;
}

function stripAltOptionsForQuantities(blockText) {
  if (!blockText) return '';
  const parts = blockText.split(/\n\s*(?:ou|op[cç][aã]o\s*2|substitui[cç][aã]o)\b/i);
  const firstPart = parts[0] || blockText;
  const inlineParts = firstPart.split(/\s+ou\s+(?=\d+\s*(?:fruta|p[aã]o|ovo|fatia))/i);
  return inlineParts[0] || firstPart;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractPersonSectionFromText(rawText, personName = '') {
  if (!rawText || !personName || !String(personName).trim()) return rawText || '';
  const cleanName = String(personName).trim();
  const firstWord = cleanName.split(/\s+/)[0];
  if (!firstWord || firstWord.length < 2) return rawText;

  const lines = rawText.split(/\r?\n/);
  const headerRe = /^\s*(?:card[aá]pio|di[aá]rio(?:\s+alimentar)?|paciente|cliente)\s*:?\s*(.+)$/i;
  const mealHintRe = /(?:caf[eé]|almo[cç]o|lanche|jantar|noite|tarde|manh[aã]|refei[cç][aã]o|desjejum|ceia)/i;
  const nameRe = new RegExp(`\\b${escapeRegExp(firstWord)}\\b`, 'i');

  const sections = [];
  let currentHeader = null;
  let currentLines = [];

  for (const line of lines) {
    const m = line.match(headerRe);
    if (m && !mealHintRe.test(m[1])) {
      if (currentHeader || currentLines.length) {
        sections.push({ header: currentHeader || '', lines: currentLines });
      }
      currentHeader = m[1].trim();
      currentLines = [];
      continue;
    }
    currentLines.push(line);
  }
  if (currentHeader || currentLines.length) {
    sections.push({ header: currentHeader || '', lines: currentLines });
  }

  const namedSections = sections.filter(s => s.header);
  if (namedSections.length <= 1) return rawText;

  const own = namedSections.find(s => nameRe.test(s.header));
  return own ? own.lines.join('\n') : rawText;
}

/**
 * Interpreta o texto extraído de um PDF, imagem (OCR) ou texto colado do plano alimentar da nutricionista.
 * Separa em Manhã, Almoço, Tarde e Noite e extrai as quantidades em gramas/unidades.
 */
export function parseNutritionDiaryText(rawText, optionsOrName = {}) {
  const opts = typeof optionsOrName === 'string'
    ? { personName: optionsOrName }
    : (optionsOrName && typeof optionsOrName === 'object' ? optionsOrName : {});

  const personName = opts.personName || '';
  const fallbackMeals = opts.fallbackMeals || null;
  const scopedText = extractPersonSectionFromText(String(rawText || ''), personName);
  const lines = scopedText
    .split(/\r?\n/)
    .map(l => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const buckets = {
    manha: [],
    almoco: [],
    tarde: [],
    noite: []
  };

  let activeMeal = null;

  const stripHeaderPrefix = (rawLine) => rawLine
    .replace(/^[\-•*\s]+/, '')
    .replace(/^\d{1,2}\s*[:h]\s*\d{0,2}\s*[\-|–:|•]*\s*/i, '')
    .replace(/^(?:\d+[.)]\s*)+/, '')
    .replace(/^(?:refei[cç][aã]o\s*\d+\s*[\-|–:]*\s*)/i, '')
    .trim();

  const detectMealHeader = (line) => {
    const clean = stripHeaderPrefix(line);
    if (!clean) return null;
    const isLikelyHeader = clean.length <= 95 || /[:\-–|]/.test(clean);
    if (!isLikelyHeader) return null;

    const headPart = clean
      .split(/[:\-–|]/)[0]
      .replace(/\(\s*\d{1,2}\s*[:h]\s*\d{0,2}\s*\)/gi, '')
      .trim();

    if (/^(?:caf[eé]\s*(?:da\s*)?manh[aã]|desjejum|manh[aã]|1[ªa°]?\s*refei[cç][aã]o)(?=$|[\s:,\-–.)])/i.test(headPart)) {
      return 'manha';
    }
    if (/^(?:almo[cç]o|2[ªa°]?\s*refei[cç][aã]o)(?=$|[\s:,\-–.)])/i.test(headPart)) {
      return 'almoco';
    }
    if (/^(?:lanche(?:\s*da)?\s*tarde|lanche(?:\s*\d+)?|col[aá][cç][aã]o|caf[eé]\s*(?:da\s*)?tarde|tarde|pr[eé][\s-]?treino|p[oó]s[\s-]?treino|3[ªa°]?\s*refei[cç][aã]o)(?=$|[\s:,\-–.)])/i.test(headPart)) {
      return 'tarde';
    }
    if (/^(?:jantar|janta|noite|ceia|lanche(?:\s*da)?\s*noite|4[ªa°]?\s*refei[cç][aã]o)(?=$|[\s:,\-–.)])/i.test(headPart)) {
      return 'noite';
    }
    return null;
  };

  for (const line of lines) {
    const detected = detectMealHeader(line);
    if (detected) {
      activeMeal = detected;
      const clean = stripHeaderPrefix(line);
      const sepMatch = clean.match(/^[^:\-–|]+[:\-–|]\s*(.+)$/);
      const afterSep = sepMatch ? sepMatch[1].trim() : '';
      if (afterSep && !/^\(?\d{1,2}[:h]\d{2}\)?$/i.test(afterSep)) {
        buckets[activeMeal].push(afterSep);
      }
      continue;
    }

    if (activeMeal) {
      if (/^(?:p[aá]gina\s+\d+|crn[\s:\-]*\d+|assinatura|observa[cç][oõ]es\s+gerais)/i.test(line)) {
        continue;
      }
      buckets[activeMeal].push(line);
    }
  }

  const formatDesc = (arr, fallbackDesc = '') => {
    if (!arr || arr.length === 0) return fallbackDesc;
    return arr.join(' • ').replace(/\s*•\s*ou\s*•\s*/gi, ' ou ');
  };

  const manhaText = buckets.manha.join('\n');
  const almocoText = buckets.almoco.join('\n');
  const tardeText = buckets.tarde.join('\n');
  const noiteText = buckets.noite.join('\n');

  const manhaPrimary = stripAltOptionsForQuantities(manhaText);
  const almocoPrimary = stripAltOptionsForQuantities(almocoText);
  const tardePrimary = stripAltOptionsForQuantities(tardeText);
  const noitePrimary = stripAltOptionsForQuantities(noiteText);

  const meatWords = 'carnes?(?:\\s+(?:bovina|su[ií]na|magra|mo[ií]da))?|frango(?:\\s+(?:grelhado|desfiado|cozido))?|peito\\s+de\\s+frango|sobrecoxa|patinho|alcatra|m[uú]sculo|lombo|bife[s]?|peixe|til[aá]pia|salm[aã]o|atum|fil[eé](?:\\s+de\\s+(?:frango|peixe|til[aá]pia))?|prote[ií]na';
  const arrozPattern = 'arroz(?:\\s+(?:branco|integral|cozido|parboilizado))?';
  const feijaoPattern = 'feij[aã]o(?:\\s+(?:carioca|preto|cozido|fradinho))?|lentilha|gr[aã]o\\s+de\\s+bico';
  const macarraoPattern = 'macarr[aã]o|massa|espaguete|penne';
  const batataPattern = 'batata[\\s-]*doce|batata(?:\\s+(?:inglesa|cozida))?|pur[eê]\\s+de\\s+batata|mandioca|aipim|macaxeira|inhame';
  const legumesPattern = 'legumes?|cenoura|abobrinha|br[oó]colis|couve[\\s-]*flor|beterraba|vagem|chuchu';
  const paesPattern = 'p[aã](?:o|es)(?:\\s+(?:franc[eê]s|de\\s+forma|integral))?|bisnaguinha|rap\\s*10|wrap';
  const frutasPattern = 'frutas?|banana[s]?|ma[cç][aã]s?|mam[aã]o|laranja[s]?|pera[s]?|mel[aã]o|abacaxi|morango[s]?|uva[s]?';

  const mentioned = (text, pattern) => !!text && new RegExp(`(?:${pattern})`, 'i').test(text);

  const gramsField = (text, pattern, mentionedDefault, missingMealDefault = 0, unitFallback = null) => {
    if (!text) return missingMealDefault;
    if (!mentioned(text, pattern)) return 0;
    const value = extractGramsFor(text, pattern, unitFallback);
    return value === null ? mentionedDefault : value;
  };

  const countField = (text, pattern, mentionedDefault, missingMealDefault = 0, extraUnitPattern = '') => {
    if (!text) return missingMealDefault;
    if (!mentioned(text, pattern)) return 0;
    const value = extractCountFor(text, pattern, extraUnitPattern);
    return value === null ? mentionedDefault : value;
  };

  const fb = fallbackMeals || createEmptyMeals();
  const meatUnitFallback = { unitPattern: 'fil[eé][s]?|bife[s]?|posta[s]?', gramsPerUnit: 120 };
  const arrozUnitFallback = { unitPattern: 'colher(?:es)?(?:\\s+de\\s+sopa)?', gramsPerUnit: 25 };
  const feijaoUnitFallback = { unitPattern: 'concha[s]?', gramsPerUnit: 80 };

  const parsedMeals = {
    nome: personName || 'Meu Plano',
    avatar: '👤',
    manha: {
      descricao: formatDesc(buckets.manha, fb.manha?.descricao || ''),
      paes: countField(manhaPrimary, paesPattern, 1, fb.manha?.paes || 0, 'fatia[s]?\\s*(?:de\\s*)?'),
      frutas: countField(manhaPrimary, frutasPattern, 1, fb.manha?.frutas || 0),
      ovos: countField(manhaPrimary, 'ovos?', 2, fb.manha?.ovos || 0),
      queijoG: gramsField(manhaPrimary, 'queijo(?:\\s+(?:mussarela|minas|prato|cottage|ricota|fatiado))?', 30, fb.manha?.queijoG || 0, { unitPattern: 'fatia[s]?', gramsPerUnit: 20 }),
      requeijaoG: gramsField(manhaPrimary, 'requeij[aã]o|cream\\s*cheese', 20, fb.manha?.requeijaoG || 0, { unitPattern: 'colher(?:es)?(?:\\s+de\\s+(?:sopa|sobremesa))?', gramsPerUnit: 20 })
    },
    almoco: {
      descricao: formatDesc(buckets.almoco, fb.almoco?.descricao || ''),
      arrozProntoG: gramsField(almocoPrimary, arrozPattern, 100, fb.almoco?.arrozProntoG || 0, arrozUnitFallback),
      feijaoProntoG: gramsField(almocoPrimary, feijaoPattern, 80, fb.almoco?.feijaoProntoG || 0, feijaoUnitFallback),
      carneProntaG: gramsField(almocoPrimary, meatWords, 130, fb.almoco?.carneProntaG || 0, meatUnitFallback),
      macarraoProntoG: gramsField(almocoPrimary, macarraoPattern, 120, fb.almoco?.macarraoProntoG || 0),
      batataDoceProntaG: gramsField(almocoPrimary, batataPattern, 120, fb.almoco?.batataDoceProntaG || 0),
      legumesProntoG: gramsField(almocoPrimary, legumesPattern, 0, fb.almoco?.legumesProntoG || 0)
    },
    tarde: {
      descricao: formatDesc(buckets.tarde, fb.tarde?.descricao || ''),
      frutas: countField(tardePrimary, frutasPattern, 1, fb.tarde?.frutas || 0),
      yopro: countField(tardePrimary, 'yo\\s*-?\\s*pro|iogurte\\s*proteico', 1, fb.tarde?.yopro || 0),
      wheyG: gramsField(tardePrimary, 'whey(?:\\s+protein)?', 30, fb.tarde?.wheyG || 0, { unitPattern: 'scoop[s]?|medidor(?:es)?|dosador(?:es)?', gramsPerUnit: 30 }),
      leiteEmPoG: gramsField(tardePrimary, 'leite\\s*(?:em\\s*)?p[oó]', 20, fb.tarde?.leiteEmPoG || 0, { unitPattern: 'colher(?:es)?(?:\\s+de\\s+sopa)?', gramsPerUnit: 10 })
    },
    noite: {
      descricao: formatDesc(buckets.noite, fb.noite?.descricao || ''),
      paes: countField(noitePrimary, paesPattern, 1, fb.noite?.paes || 0, 'fatia[s]?\\s*(?:de\\s*)?'),
      carneProntaG: gramsField(noitePrimary, meatWords, 130, fb.noite?.carneProntaG || 0, meatUnitFallback),
      arrozProntoG: gramsField(noitePrimary, arrozPattern, 100, fb.noite?.arrozProntoG || 0, arrozUnitFallback),
      feijaoProntoG: gramsField(noitePrimary, feijaoPattern, 80, fb.noite?.feijaoProntoG || 0, feijaoUnitFallback),
      macarraoProntoG: gramsField(noitePrimary, macarraoPattern, 120, fb.noite?.macarraoProntoG || 0),
      batataDoceProntaG: gramsField(noitePrimary, batataPattern, 120, fb.noite?.batataDoceProntaG || 0),
      legumesProntoG: gramsField(noitePrimary, legumesPattern, 0, fb.noite?.legumesProntoG || 0),
      ovos: countField(noitePrimary, 'ovos?', 2, fb.noite?.ovos || 0)
    }
  };

  const detectedMealsCount = Object.values(buckets).filter(b => b.length > 0).length;

  return {
    meals: parsedMeals,
    detectedMealsCount,
    rawText: scopedText.trim()
  };
}

/**
 * Calcula o resumo diário consolidado para 1 ou N perfis ativos.
 */
export function getDailyNutritionSummary(mealsInput = null, factors = COOKING_FACTORS, personFilter = 'all') {
  const activeProfiles = resolveActiveProfiles(mealsInput, personFilter);
  const sum = (fn) => activeProfiles.reduce((acc, p) => acc + (Number(fn(p.meals)) || 0), 0);

  // Almoço
  const arrozAlmocoProntoG = sum(m => m.almoco.arrozProntoG);
  const feijaoAlmocoProntoG = sum(m => m.almoco.feijaoProntoG);
  const carneAlmocoProntaG = sum(m => m.almoco.carneProntaG);
  const macarraoAlmocoProntoG = sum(m => m.almoco.macarraoProntoG);
  const batataDoceAlmocoProntaG = sum(m => m.almoco.batataDoceProntaG);
  const legumesAlmocoProntoG = sum(m => m.almoco.legumesProntoG);

  // Noite / Jantar
  const carneNoiteProntaG = sum(m => m.noite.carneProntaG);
  const arrozNoiteProntoG = sum(m => m.noite.arrozProntoG);
  const feijaoNoiteProntoG = sum(m => m.noite.feijaoProntoG);
  const macarraoNoiteProntoG = sum(m => m.noite.macarraoProntoG);
  const batataDoceNoiteProntaG = sum(m => m.noite.batataDoceProntaG);
  const legumesNoiteProntoG = sum(m => m.noite.legumesProntoG);
  const ovosNoite = sum(m => m.noite.ovos);

  // Totais combinados do dia
  const carneTotalProntaG = carneAlmocoProntaG + carneNoiteProntaG;
  const arrozTotalProntoG = arrozAlmocoProntoG + arrozNoiteProntoG;
  const feijaoTotalProntoG = feijaoAlmocoProntoG + feijaoNoiteProntoG;
  const macarraoTotalProntoG = macarraoAlmocoProntoG + macarraoNoiteProntoG;
  const batataDoceTotalProntaG = batataDoceAlmocoProntaG + batataDoceNoiteProntaG;
  const legumesTotalProntoG = legumesAlmocoProntoG + legumesNoiteProntoG;

  const paesTotal = sum(m => m.manha.paes + m.noite.paes);
  const frutasTotal = sum(m => m.manha.frutas + m.tarde.frutas);
  const yoproTotal = sum(m => m.tarde.yopro);
  const wheyTotalG = sum(m => m.tarde.wheyG);
  const leiteEmPoTotalG = sum(m => m.tarde.leiteEmPoG);
  const ovosTotal = sum(m => m.manha.ovos + m.noite.ovos);
  const queijoTotalG = sum(m => m.manha.queijoG);
  const requeijaoTotalG = sum(m => m.manha.requeijaoG);

  const carneMult = factors.carneCruaMult || (900 / 540);
  const arrozDiv = factors.arrozCruDiv || 2.2;
  const feijaoDiv = factors.feijaoCruDiv || 2.6;
  const macDiv = factors.macarraoCruDiv || 2.5;
  const batRend = factors.batataDoceBrutaRend || 0.90;

  return {
    peopleCount: activeProfiles.length,
    prontoDiario: {
      arrozAlmocoProntoG,
      feijaoAlmocoProntoG,
      carneAlmocoProntaG,
      macarraoAlmocoProntoG,
      batataDoceAlmocoProntaG,
      legumesAlmocoProntoG,
      arrozNoiteProntoG,
      feijaoNoiteProntoG,
      carneNoiteProntaG,
      macarraoNoiteProntoG,
      batataDoceNoiteProntaG,
      legumesNoiteProntoG,
      ovosNoite,
      arrozTotalProntoG,
      feijaoTotalProntoG,
      macarraoTotalProntoG,
      batataDoceTotalProntaG,
      legumesTotalProntoG,
      carneTotalProntaG,
      paesTotal,
      frutasTotal,
      yoproTotal,
      wheyTotalG,
      leiteEmPoTotalG,
      ovosTotal,
      queijoTotalG,
      requeijaoTotalG
    },
    inNaturaDiario: {
      arrozCruG: Math.round(arrozTotalProntoG / arrozDiv),
      feijaoCruG: Math.round(feijaoTotalProntoG / feijaoDiv),
      macarraoCruG: Math.round(macarraoTotalProntoG / macDiv),
      batataDoceCruaG: Math.round(batataDoceTotalProntaG / batRend),
      legumesCruG: Math.round(legumesTotalProntoG / 0.85),
      carneAlmocoCruaG: Math.round(carneAlmocoProntaG * carneMult),
      carneNoiteCruaG: Math.round(carneNoiteProntaG * carneMult),
      carneTotalCruaG: Math.round(carneTotalProntaG * carneMult)
    }
  };
}

export const MARMITAS_ITEM_GROUPS = ['carne', 'arroz', 'feijao', 'paes_frutas', 'laticinios'];

/**
 * Catálogo de Saladas, Legumes para Cozinhar e Frutas Semanais
 * escalonado dinamicamente pelo número de pessoas e dias.
 */
export const HORTIFRUTI_WEEKLY_CATALOG = [
  {
    id: 'alface',
    name: 'Alface',
    icon: '🥬',
    section: 'saladas',
    defaultChecked: true,
    optional: false,
    unitPrice: 4.50,
    calcQty: (dias, peopleCount = 1) => {
      const pes = Math.max(1, Math.round((dias / 7) * Math.max(1, peopleCount)));
      return { qtyNum: pes, qtyText: `${pes} ${pes === 1 ? 'pé' : 'pés'}`, label: `Alface (${pes} ${pes === 1 ? 'pé' : 'pés'})` };
    },
    notes: 'Salada fresca do período'
  },
  {
    id: 'tomate',
    name: 'Tomate',
    icon: '🍅',
    section: 'saladas',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.50,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(2, Math.round((dias / 7) * 3 * Math.max(1, peopleCount)));
      return { qtyNum: un, qtyText: `${un} un`, label: `Tomate (${un} un)` };
    },
    notes: 'Salada do dia a dia'
  },
  {
    id: 'tomate_cereja',
    name: 'Tomate Cereja',
    icon: '🍒',
    section: 'saladas',
    defaultChecked: true,
    optional: false,
    unitPrice: 8.90,
    calcQty: (dias, peopleCount = 1) => {
      const bdj = Math.max(1, Math.round((dias / 7) * Math.max(1, peopleCount / 2)));
      return { qtyNum: bdj, qtyText: `${bdj} ${bdj === 1 ? 'bandeja' : 'bandejas'}`, label: `Tomate Cereja (${bdj} ${bdj === 1 ? 'bandeja' : 'bandejas'})` };
    },
    notes: 'Salada rápida e acompanhamento das marmitas'
  },
  {
    id: 'cenoura',
    name: 'Cenoura para cozinhar',
    icon: '🥕',
    section: 'legumes',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.40,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * 2 * Math.max(1, peopleCount)));
      const g = un * 150;
      return { qtyNum: un, qtyText: `${un} un (~${g}g)`, label: `Cenoura para cozinhar (${un} un / ~${g}g)` };
    },
    notes: 'Cozinhar e porcionar nas marmitas'
  },
  {
    id: 'beterraba',
    name: 'Beterraba para cozinhar',
    icon: '🟣',
    section: 'legumes',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.50,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * 1.5 * Math.max(1, peopleCount)));
      const g = un * 160;
      return { qtyNum: un, qtyText: `${un} un (~${g}g)`, label: `Beterraba para cozinhar (${un} un / ~${g}g)` };
    },
    notes: 'Cozinhar e porcionar nas marmitas'
  },
  {
    id: 'chuchu',
    name: 'Chuchu para cozinhar',
    icon: '🥒',
    section: 'legumes',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.30,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * 1.5 * Math.max(1, peopleCount)));
      const g = un * 180;
      return { qtyNum: un, qtyText: `${un} un (~${g}g)`, label: `Chuchu para cozinhar (${un} un / ~${g}g)` };
    },
    notes: 'Cozinhar e porcionar nas marmitas'
  },
  {
    id: 'banana',
    name: 'Banana',
    icon: '🍌',
    section: 'frutas',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.10,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, dias * Math.max(1, peopleCount));
      return { qtyNum: un, qtyText: `${un} un`, label: `Banana (${un} un)` };
    },
    notes: '1 unidade por pessoa/dia'
  },
  {
    id: 'maca',
    name: 'Maçã',
    icon: '🍎',
    section: 'frutas',
    defaultChecked: true,
    optional: false,
    unitPrice: 1.80,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * 3 * Math.max(1, peopleCount)));
      return { qtyNum: un, qtyText: `${un} un`, label: `Maçã (${un} un)` };
    },
    notes: 'Fruta prática para lanches'
  },
  {
    id: 'uva',
    name: 'Uvas (Caixa 500g)',
    icon: '🍇',
    section: 'frutas',
    defaultChecked: true,
    optional: false,
    unitPrice: 11.90,
    calcQty: (dias, peopleCount = 1) => {
      const cx = Math.max(1, Math.round((dias / 7) * Math.max(1, peopleCount / 2)));
      return { qtyNum: cx, qtyText: `${cx} ${cx === 1 ? 'caixa 500g' : 'caixas 500g'}`, label: `Uvas (${cx} ${cx === 1 ? 'caixa de 500g' : 'caixas de 500g'})` };
    },
    notes: 'Pronta para consumo na semana'
  },
  {
    id: 'mamao',
    name: 'Mamão Papaia Grande',
    icon: '🍈',
    section: 'frutas',
    defaultChecked: true,
    optional: false,
    unitPrice: 9.50,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * Math.max(1, peopleCount / 2)));
      return { qtyNum: un, qtyText: `${un} un grande`, label: `Mamão Papaia Grande (${un} un)` };
    },
    notes: 'Para café da manhã ou lanche'
  },
  {
    id: 'morango_congelado',
    name: 'Morango Congelado',
    icon: '🍓',
    section: 'frutas',
    defaultChecked: false,
    optional: true,
    unitPrice: 16.90,
    calcQty: (dias, peopleCount = 1) => {
      const pct = Math.max(1, Math.round((dias / 15) * Math.max(1, peopleCount / 2)));
      return { qtyNum: pct, qtyText: `${pct} ${pct === 1 ? 'pacote' : 'pacotes'}`, label: `Morango Congelado (${pct} ${pct === 1 ? 'pacote' : 'pacotes'})` };
    },
    notes: 'Opcional — ótimo para bater com whey ou vitamina'
  },
  {
    id: 'melancia',
    name: 'Melancia (1/4 a 1/2)',
    icon: '🍉',
    section: 'frutas',
    defaultChecked: false,
    optional: true,
    unitPrice: 14.00,
    calcQty: (dias, peopleCount = 1) => {
      const un = Math.max(1, Math.round((dias / 7) * Math.max(1, peopleCount / 2)));
      return { qtyNum: un, qtyText: `${un} banda (1/4 a 1/2)`, label: `Melancia — 1/4 a 1/2 (${un} un)` };
    },
    notes: 'Opcional — fruta leve para a semana'
  }
];

export const DEFAULT_HORTIFRUTI_IDS = HORTIFRUTI_WEEKLY_CATALOG
  .filter(it => it.defaultChecked)
  .map(it => it.id);

export function resolveSelectedHortifruti(selectedHortifruti = null) {
  if (!Array.isArray(selectedHortifruti)) {
    return new Set(DEFAULT_HORTIFRUTI_IDS);
  }
  return new Set(selectedHortifruti);
}

/**
 * Calcula a distribuição de dias entre Carne Bovina, Frango e Suína.
 */
export function resolveMeatDaysSplit(dias = 7, meatSplit = null) {
  const safeDias = Math.max(1, Math.min(365, Math.round(Number(dias) || 7)));
  if (!meatSplit || typeof meatSplit !== 'object' || !meatSplit.mode || meatSplit.mode === 'padrao') {
    return {
      mode: 'padrao',
      isSplitActive: false,
      bovinaDays: safeDias,
      frangoDays: 0,
      suinaDays: 0,
      totalDays: safeDias
    };
  }

  const mode = meatSplit.mode;
  let bovinaDays = 0;
  let frangoDays = 0;
  let suinaDays = 0;

  if (mode === 'misto') {
    bovinaDays = Math.round((safeDias * 3) / 7);
    suinaDays = safeDias >= 4 ? Math.max(1, Math.round((safeDias * 1) / 7)) : 0;
    frangoDays = Math.max(0, safeDias - bovinaDays - suinaDays);
  } else if (mode === 'bovina_frango') {
    bovinaDays = Math.ceil(safeDias / 2);
    frangoDays = Math.max(0, safeDias - bovinaDays);
    suinaDays = 0;
  } else if (mode === 'so_frango') {
    frangoDays = safeDias;
  } else if (mode === 'so_bovina') {
    bovinaDays = safeDias;
  } else if (mode === 'so_suina') {
    suinaDays = safeDias;
  } else {
    bovinaDays = Math.max(0, Math.round(Number(meatSplit.bovinaDays ?? meatSplit.bovina ?? 0)));
    frangoDays = Math.max(0, Math.round(Number(meatSplit.frangoDays ?? meatSplit.frango ?? 0)));
    suinaDays = Math.max(0, Math.round(Number(meatSplit.suinaDays ?? meatSplit.suina ?? 0)));
    if (bovinaDays === 0 && frangoDays === 0 && suinaDays === 0) {
      bovinaDays = safeDias;
    }
  }

  return {
    mode,
    isSplitActive: true,
    bovinaDays,
    frangoDays,
    suinaDays,
    totalDays: bovinaDays + frangoDays + suinaDays
  };
}

/**
 * Calcula a distribuição de dias entre Arroz, Macarrão e Batata-Doce.
 */
export function resolveCarbDaysSplit(dias = 7, carbSplit = null) {
  const safeDias = Math.max(1, Math.min(365, Math.round(Number(dias) || 7)));
  if (!carbSplit || typeof carbSplit !== 'object' || !carbSplit.mode || carbSplit.mode === 'padrao') {
    return {
      mode: 'padrao',
      isSplitActive: false,
      arrozDays: safeDias,
      macarraoDays: 0,
      batataDoceDays: 0,
      totalDays: safeDias
    };
  }

  const mode = carbSplit.mode;
  let arrozDays = 0;
  let macarraoDays = 0;
  let batataDoceDays = 0;

  if (mode === 'misto') {
    arrozDays = Math.round((safeDias * 3) / 7);
    batataDoceDays = safeDias >= 3 ? Math.max(1, Math.round((safeDias * 2) / 7)) : 0;
    macarraoDays = Math.max(0, safeDias - arrozDays - batataDoceDays);
  } else if (mode === 'arroz_macarrao') {
    arrozDays = Math.ceil(safeDias / 2);
    macarraoDays = Math.max(0, safeDias - arrozDays);
  } else if (mode === 'arroz_batata') {
    arrozDays = Math.ceil(safeDias / 2);
    batataDoceDays = Math.max(0, safeDias - arrozDays);
  } else if (mode === 'so_macarrao') {
    macarraoDays = safeDias;
  } else if (mode === 'so_batata_doce') {
    batataDoceDays = safeDias;
  } else if (mode === 'so_arroz') {
    arrozDays = safeDias;
  } else {
    arrozDays = Math.max(0, Math.round(Number(carbSplit.arrozDays ?? carbSplit.arroz ?? 0)));
    macarraoDays = Math.max(0, Math.round(Number(carbSplit.macarraoDays ?? carbSplit.macarrao ?? 0)));
    batataDoceDays = Math.max(0, Math.round(Number(carbSplit.batataDoceDays ?? carbSplit.batataDoce ?? 0)));
    if (arrozDays === 0 && macarraoDays === 0 && batataDoceDays === 0) {
      arrozDays = safeDias;
    }
  }

  return {
    mode,
    isSplitActive: true,
    arrozDays,
    macarraoDays,
    batataDoceDays,
    totalDays: arrozDays + macarraoDays + batataDoceDays
  };
}

/**
 * Calcula e permite ajustar a quantidade de pães no período para qualquer número de perfis.
 */
export function resolveBreadPlan(dias = 7, mealsInput = null, personFilter = 'all', breadOpt = null, escopo = 'completo') {
  const safeDias = Math.max(1, Math.min(365, Math.round(Number(dias) || 7)));
  const activeProfiles = resolveActiveProfiles(mealsInput, personFilter);
  const isJantarOnly = escopo === 'jantar';

  const defaultByPerson = {};
  let defaultTotalPaes = 0;

  for (const p of activeProfiles) {
    const perDay = (isJantarOnly ? 0 : (Number(p.meals.manha.paes) || 0)) + (Number(p.meals.noite.paes) || 0);
    const val = perDay * safeDias;
    defaultByPerson[p.id] = val;
    defaultTotalPaes += val;
  }

  const mode = (breadOpt && typeof breadOpt === 'object' && breadOpt.mode) ? breadOpt.mode : 'padrao';
  const byPerson = { ...defaultByPerson };

  if (mode === 'sem_pao') {
    for (const p of activeProfiles) byPerson[p.id] = 0;
  } else if (mode === 'um_por_dia') {
    for (const p of activeProfiles) byPerson[p.id] = defaultByPerson[p.id] > 0 ? safeDias : 0;
  } else if (mode === 'custom') {
    if (breadOpt.byPerson && typeof breadOpt.byPerson === 'object') {
      for (const p of activeProfiles) {
        const val = breadOpt.byPerson[p.id];
        if (val !== undefined && val !== null) {
          byPerson[p.id] = Math.max(0, Math.round(Number(val) || 0));
        }
      }
    } else if (breadOpt.totalPaes !== undefined && breadOpt.totalPaes !== null) {
      let remaining = Math.max(0, Math.round(Number(breadOpt.totalPaes) || 0));
      activeProfiles.forEach((p, idx) => {
        if (idx === activeProfiles.length - 1) {
          byPerson[p.id] = remaining;
        } else {
          const share = Math.min(defaultByPerson[p.id], remaining);
          byPerson[p.id] = share;
          remaining -= share;
        }
      });
    }
  }

  const totalPaes = activeProfiles.reduce((acc, p) => acc + (byPerson[p.id] || 0), 0);

  return {
    mode,
    isCustom: mode !== 'padrao',
    byPerson,
    defaultByPerson,
    profiles: activeProfiles.map(p => ({
      id: p.id,
      nome: p.nome,
      avatar: p.avatar,
      paes: byPerson[p.id] || 0,
      defaultPaes: defaultByPerson[p.id] || 0
    })),
    totalPaes,
    defaultTotalPaes,
    effectivePerDay: +(totalPaes / safeDias).toFixed(1)
  };
}

/**
 * Calcula o planejamento completo de compras e marmitas para N dias.
 */
export function calculateMarmitasPlan(
  dias = 7,
  escopo = 'completo',
  mealsInput = null,
  factors = COOKING_FACTORS,
  personFilter = 'all',
  selectedItems = null,
  meatSplitOpt = null,
  selectedHortifruti = null,
  carbSplitOpt = null,
  breadOpt = null
) {
  const safeDias = Math.max(1, Math.min(365, Math.round(Number(dias) || 7)));
  const activeProfiles = resolveActiveProfiles(mealsInput, personFilter);
  const daily = getDailyNutritionSummary(activeProfiles, factors, 'all');
  const isAlmocoOnly = escopo === 'almoco';
  const isJantarOnly = escopo === 'jantar';

  const dailyCarneProntaG = isAlmocoOnly
    ? daily.prontoDiario.carneAlmocoProntaG
    : (isJantarOnly ? daily.prontoDiario.carneNoiteProntaG : daily.prontoDiario.carneTotalProntaG);
  const dailyCarneCruaPadraoG = isAlmocoOnly
    ? daily.inNaturaDiario.carneAlmocoCruaG
    : (isJantarOnly ? daily.inNaturaDiario.carneNoiteCruaG : daily.inNaturaDiario.carneTotalCruaG);

  const bovMult = factors.carneVermelhaCruaMult || factors.carneCruaMult || (900 / 540);
  const frangoMult = factors.frangoCruaMult || (1 / 0.72);
  const suinaMult = factors.carneSuinaCruaMult || (1 / 0.68);

  const rawMeatMode = (meatSplitOpt && typeof meatSplitOpt === 'object') ? meatSplitOpt.mode : 'padrao';
  const isSplitByMeal = !isAlmocoOnly && !isJantarOnly && Boolean(
    meatSplitOpt && (
      meatSplitOpt.splitByMeal === true ||
      rawMeatMode === 'almoco_frango_janta_bovina' ||
      rawMeatMode === 'almoco_bovina_janta_frango' ||
      rawMeatMode === 'split_meal'
    )
  );

  const buildMealMeatDetails = (dailyMealProntaG, mealSplitObj) => {
    const bp = dailyMealProntaG * mealSplitObj.bovinaDays;
    const bc = Math.round(bp * bovMult);
    const fp = dailyMealProntaG * mealSplitObj.frangoDays;
    const fc = Math.round(fp * frangoMult);
    const sp = dailyMealProntaG * mealSplitObj.suinaDays;
    const sc = Math.round(sp * suinaMult);
    return {
      mode: mealSplitObj.mode,
      totalDays: mealSplitObj.totalDays,
      dailyProntaG: dailyMealProntaG,
      bovina: { days: mealSplitObj.bovinaDays, prontaG: bp, cruaG: bc, cruaKg: parseFloat((bc / 1000).toFixed(2)), cruaKgStr: (bc / 1000).toFixed(2) },
      frango: { days: mealSplitObj.frangoDays, prontaG: fp, cruaG: fc, cruaKg: parseFloat((fc / 1000).toFixed(2)), cruaKgStr: (fc / 1000).toFixed(2) },
      suina: { days: mealSplitObj.suinaDays, prontaG: sp, cruaG: sc, cruaKg: parseFloat((sc / 1000).toFixed(2)), cruaKgStr: (sc / 1000).toFixed(2) }
    };
  };

  let split;
  let almocoMeatDetails = null;
  let jantarMeatDetails = null;
  let bovinaProntaG = 0;
  let bovinaCruaG = 0;
  let frangoProntaG = 0;
  let frangoCruaG = 0;
  let suinaProntaG = 0;
  let suinaCruaG = 0;

  if (isSplitByMeal) {
    const defaultAlmocoOpt = rawMeatMode === 'almoco_bovina_janta_frango' ? { mode: 'so_bovina' } : { mode: 'so_frango' };
    const defaultJantarOpt = rawMeatMode === 'almoco_bovina_janta_frango' ? { mode: 'so_frango' } : { mode: 'so_bovina' };

    const almocoSplit = resolveMeatDaysSplit(
      safeDias,
      (rawMeatMode === 'almoco_frango_janta_bovina' || rawMeatMode === 'almoco_bovina_janta_frango')
        ? defaultAlmocoOpt
        : (meatSplitOpt.almoco || defaultAlmocoOpt)
    );
    const jantarSplit = resolveMeatDaysSplit(
      safeDias,
      (rawMeatMode === 'almoco_frango_janta_bovina' || rawMeatMode === 'almoco_bovina_janta_frango')
        ? defaultJantarOpt
        : (meatSplitOpt.jantar || defaultJantarOpt)
    );

    almocoMeatDetails = buildMealMeatDetails(daily.prontoDiario.carneAlmocoProntaG, almocoSplit);
    jantarMeatDetails = buildMealMeatDetails(daily.prontoDiario.carneNoiteProntaG, jantarSplit);

    bovinaProntaG = almocoMeatDetails.bovina.prontaG + jantarMeatDetails.bovina.prontaG;
    bovinaCruaG = almocoMeatDetails.bovina.cruaG + jantarMeatDetails.bovina.cruaG;
    frangoProntaG = almocoMeatDetails.frango.prontaG + jantarMeatDetails.frango.prontaG;
    frangoCruaG = almocoMeatDetails.frango.cruaG + jantarMeatDetails.frango.cruaG;
    suinaProntaG = almocoMeatDetails.suina.prontaG + jantarMeatDetails.suina.prontaG;
    suinaCruaG = almocoMeatDetails.suina.cruaG + jantarMeatDetails.suina.cruaG;

    split = {
      mode: rawMeatMode || 'split_meal',
      isSplitActive: true,
      splitByMeal: true,
      bovinaDays: Math.max(almocoSplit.bovinaDays, jantarSplit.bovinaDays),
      frangoDays: Math.max(almocoSplit.frangoDays, jantarSplit.frangoDays),
      suinaDays: Math.max(almocoSplit.suinaDays, jantarSplit.suinaDays),
      totalDays: safeDias
    };
  } else {
    split = resolveMeatDaysSplit(safeDias, meatSplitOpt);
    bovinaProntaG = dailyCarneProntaG * split.bovinaDays;
    bovinaCruaG = split.isSplitActive ? Math.round(bovinaProntaG * bovMult) : dailyCarneCruaPadraoG * safeDias;
    frangoProntaG = dailyCarneProntaG * split.frangoDays;
    frangoCruaG = Math.round(frangoProntaG * frangoMult);
    suinaProntaG = dailyCarneProntaG * split.suinaDays;
    suinaCruaG = Math.round(suinaProntaG * suinaMult);
  }

  const carneProntaG = split.isSplitActive ? (bovinaProntaG + frangoProntaG + suinaProntaG) : (dailyCarneProntaG * safeDias);
  const carneCruaG = split.isSplitActive ? (bovinaCruaG + frangoCruaG + suinaCruaG) : (dailyCarneCruaPadraoG * safeDias);
  const carneCruaKg = (carneCruaG / 1000).toFixed(2);

  const meatBreakdown = {
    mode: split.mode,
    isSplitActive: split.isSplitActive,
    splitByMeal: isSplitByMeal,
    totalDays: split.totalDays,
    almoco: almocoMeatDetails,
    jantar: jantarMeatDetails,
    bovina: {
      days: split.bovinaDays,
      almocoDays: almocoMeatDetails ? almocoMeatDetails.bovina.days : split.bovinaDays,
      jantarDays: jantarMeatDetails ? jantarMeatDetails.bovina.days : split.bovinaDays,
      prontaG: bovinaProntaG,
      cruaG: bovinaCruaG,
      cruaKg: parseFloat((bovinaCruaG / 1000).toFixed(2)),
      cruaKgStr: (bovinaCruaG / 1000).toFixed(2)
    },
    frango: {
      days: split.frangoDays,
      almocoDays: almocoMeatDetails ? almocoMeatDetails.frango.days : split.frangoDays,
      jantarDays: jantarMeatDetails ? jantarMeatDetails.frango.days : split.frangoDays,
      prontaG: frangoProntaG,
      cruaG: frangoCruaG,
      cruaKg: parseFloat((frangoCruaG / 1000).toFixed(2)),
      cruaKgStr: (frangoCruaG / 1000).toFixed(2)
    },
    suina: {
      days: split.suinaDays,
      almocoDays: almocoMeatDetails ? almocoMeatDetails.suina.days : split.suinaDays,
      jantarDays: jantarMeatDetails ? jantarMeatDetails.suina.days : split.suinaDays,
      prontaG: suinaProntaG,
      cruaG: suinaCruaG,
      cruaKg: parseFloat((suinaCruaG / 1000).toFixed(2)),
      cruaKgStr: (suinaCruaG / 1000).toFixed(2)
    }
  };

  // Carboidratos, Feijão e Legumes respeitando o escopo (completo, só almoço, só jantar)
  const arrozDiv = factors.arrozCruDiv || 2.2;
  const feijaoDiv = factors.feijaoCruDiv || 2.6;
  const macDiv = factors.macarraoCruDiv || 2.5;
  const batRend = factors.batataDoceBrutaRend || 0.90;

  const dailyArrozBaseG = isAlmocoOnly ? daily.prontoDiario.arrozAlmocoProntoG : (isJantarOnly ? daily.prontoDiario.arrozNoiteProntoG : daily.prontoDiario.arrozTotalProntoG);
  const dailyMacBaseG = isAlmocoOnly ? daily.prontoDiario.macarraoAlmocoProntoG : (isJantarOnly ? daily.prontoDiario.macarraoNoiteProntoG : daily.prontoDiario.macarraoTotalProntoG);
  const dailyBatBaseG = isAlmocoOnly ? daily.prontoDiario.batataDoceAlmocoProntaG : (isJantarOnly ? daily.prontoDiario.batataDoceNoiteProntaG : daily.prontoDiario.batataDoceTotalProntaG);
  const dailyFeijaoBaseG = isAlmocoOnly ? daily.prontoDiario.feijaoAlmocoProntoG : (isJantarOnly ? daily.prontoDiario.feijaoNoiteProntoG : daily.prontoDiario.feijaoTotalProntoG);
  const dailyLegumesBaseG = isAlmocoOnly ? daily.prontoDiario.legumesAlmocoProntoG : (isJantarOnly ? daily.prontoDiario.legumesNoiteProntoG : daily.prontoDiario.legumesTotalProntoG);

  const cSplit = resolveCarbDaysSplit(safeDias, carbSplitOpt);
  const dailyCarboBaseProntoG = dailyArrozBaseG + dailyMacBaseG + dailyBatBaseG;

  const arrozProntoG = cSplit.isSplitActive ? (dailyCarboBaseProntoG * cSplit.arrozDays) : (dailyArrozBaseG * safeDias);
  const arrozCruG = Math.round(arrozProntoG / arrozDiv);
  const arrozCruKg = (arrozCruG / 1000).toFixed(2);
  const arrozPacotes1Kg = arrozCruG > 0 ? Math.ceil(arrozCruG / 1000) : 0;

  const feijaoProntoG = dailyFeijaoBaseG * safeDias;
  const feijaoCruG = Math.round(feijaoProntoG / feijaoDiv);
  const feijaoCruKg = (feijaoCruG / 1000).toFixed(2);
  const feijaoPacotes1Kg = feijaoCruG > 0 ? Math.ceil(feijaoCruG / 1000) : 0;

  const macarraoProntoG = cSplit.isSplitActive ? (dailyCarboBaseProntoG * cSplit.macarraoDays) : (dailyMacBaseG * safeDias);
  const macarraoCruG = Math.round(macarraoProntoG / macDiv);

  const batataDoceProntaG = cSplit.isSplitActive ? (dailyCarboBaseProntoG * cSplit.batataDoceDays) : (dailyBatBaseG * safeDias);
  const batataDoceCruaG = Math.round(batataDoceProntaG / batRend);

  const legumesProntoG = dailyLegumesBaseG * safeDias;
  const legumesCruG = Math.round(legumesProntoG / 0.85);

  const fullPeriodCarboProntoG = dailyCarboBaseProntoG * safeDias;
  const equivArrozCruG = Math.round(fullPeriodCarboProntoG / arrozDiv);
  const equivMacarraoCruG = Math.round(fullPeriodCarboProntoG / macDiv);
  const equivBatataCruaG = Math.round(fullPeriodCarboProntoG / batRend);

  const carbBreakdown = {
    mode: cSplit.mode,
    isSplitActive: cSplit.isSplitActive,
    totalDays: cSplit.totalDays,
    totalProntoG: arrozProntoG + macarraoProntoG + batataDoceProntaG,
    totalCruG: arrozCruG + macarraoCruG + batataDoceCruaG,
    equivFullPeriod: {
      arrozCruG: equivArrozCruG,
      macarraoCruG: equivMacarraoCruG,
      batataDoceCruaG: equivBatataCruaG,
      batataDoceCruaKgStr: (equivBatataCruaG / 1000).toFixed(2)
    },
    arroz: { days: cSplit.arrozDays, prontoG: arrozProntoG, cruG: arrozCruG, pacotes1Kg: arrozPacotes1Kg },
    macarrao: { days: cSplit.macarraoDays, prontoG: macarraoProntoG, cruG: macarraoCruG, pacotes500g: macarraoCruG > 0 ? Math.max(1, Math.ceil(macarraoCruG / 500)) : 0 },
    batataDoce: { days: cSplit.batataDoceDays, prontaG: batataDoceProntaG, cruaG: batataDoceCruaG, cruaKg: parseFloat((batataDoceCruaG / 1000).toFixed(2)), cruaKgStr: (batataDoceCruaG / 1000).toFixed(2) }
  };

  // Demais itens
  const breadBreakdown = resolveBreadPlan(safeDias, activeProfiles, 'all', breadOpt, escopo);
  const paes = isAlmocoOnly ? 0 : breadBreakdown.totalPaes;
  const frutas = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.frutasTotal * safeDias;
  const yopro = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.yoproTotal * safeDias;
  const wheyG = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.wheyTotalG * safeDias;
  const leiteEmPoG = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.leiteEmPoTotalG * safeDias;
  const ovos = isAlmocoOnly ? 0 : (isJantarOnly ? daily.prontoDiario.ovosNoite * safeDias : daily.prontoDiario.ovosTotal * safeDias);
  const queijoG = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.queijoTotalG * safeDias;
  const requeijaoG = (isAlmocoOnly || isJantarOnly) ? 0 : daily.prontoDiario.requeijaoTotalG * safeDias;

  const targetLabel = activeProfiles.length === 1
    ? `para ${activeProfiles[0].nome}`
    : `para ${activeProfiles.length} pessoas`;

  const allShoppingItems = [];

  const buildMeatNotes = (typeKey, labelName, itemInfo) => {
    if (isSplitByMeal && almocoMeatDetails && jantarMeatDetails) {
      const a = almocoMeatDetails[typeKey];
      const j = jantarMeatDetails[typeKey];
      const parts = [];
      if (a.cruaG > 0) parts.push(`Almoço: ${a.cruaKgStr}kg (${a.days}d)`);
      if (j.cruaG > 0) parts.push(`Jantar: ${j.cruaKgStr}kg (${j.days}d)`);
      return `${parts.join(' + ')}. Rende ~${(itemInfo.prontaG / 1000).toFixed(2)} kg pronta.`;
    }
    const mealScopeText = isAlmocoOnly ? 'almoço' : (isJantarOnly ? 'jantar/noite' : 'almoço + jantar');
    return `Para ${itemInfo.days} ${itemInfo.days === 1 ? 'dia' : 'dias'} de ${labelName} (${mealScopeText}). Rende ~${(itemInfo.prontaG / 1000).toFixed(2)} kg pronta.`;
  };

  if (carneCruaG > 0) {
    if (split.isSplitActive) {
      if (meatBreakdown.bovina.cruaG > 0) {
        allShoppingItems.push({
          groupKey: 'carne',
          title: `Carne Bovina in natura (${meatBreakdown.bovina.cruaKgStr} kg)`,
          name: 'Carne Bovina in natura',
          category: 'carnes',
          quantity: `${meatBreakdown.bovina.cruaKgStr} kg`,
          notes: buildMeatNotes('bovina', 'carne vermelha', meatBreakdown.bovina),
          estimatedUnitPrice: 42.00
        });
      }
      if (meatBreakdown.frango.cruaG > 0) {
        allShoppingItems.push({
          groupKey: 'carne',
          title: `Peito de Frango in natura (${meatBreakdown.frango.cruaKgStr} kg)`,
          name: 'Peito de Frango in natura',
          category: 'carnes',
          quantity: `${meatBreakdown.frango.cruaKgStr} kg`,
          notes: buildMeatNotes('frango', 'frango', meatBreakdown.frango),
          estimatedUnitPrice: 22.00
        });
      }
      if (meatBreakdown.suina.cruaG > 0) {
        allShoppingItems.push({
          groupKey: 'carne',
          title: `Carne Suína in natura (${meatBreakdown.suina.cruaKgStr} kg)`,
          name: 'Carne Suína in natura',
          category: 'carnes',
          quantity: `${meatBreakdown.suina.cruaKgStr} kg`,
          notes: buildMeatNotes('suina', 'carne suína', meatBreakdown.suina),
          estimatedUnitPrice: 24.00
        });
      }
    } else {
      const mealScopeDesc = isAlmocoOnly ? 'apenas marmitas de almoço' : (isJantarOnly ? 'apenas jantar/noite' : 'almoço + jantar');
      allShoppingItems.push({
        groupKey: 'carne',
        title: `Carne / Frango in natura (${carneCruaKg} kg)`,
        name: 'Carne / Frango in natura',
        category: 'carnes',
        quantity: `${carneCruaKg} kg`,
        notes: `Para ${safeDias} ${safeDias === 1 ? 'dia' : 'dias'} (${mealScopeDesc}). Rende ~${(carneProntaG / 1000).toFixed(2)} kg pronto.`,
        estimatedUnitPrice: 38.00
      });
    }
  }

  if (arrozCruG > 0) {
    const arrozDiasVal = cSplit.isSplitActive ? cSplit.arrozDays : safeDias;
    allShoppingItems.push({
      groupKey: 'arroz',
      title: `Arroz in natura (${arrozPacotes1Kg} pct de 1kg)`,
      name: 'Arroz in natura',
      category: 'mercado',
      quantity: `${arrozPacotes1Kg} kg`,
      notes: `Consumo exato: ${arrozCruG}g cru para ${arrozDiasVal} ${arrozDiasVal === 1 ? 'dia' : 'dias'} (${arrozProntoG}g pronto).`,
      estimatedUnitPrice: 6.50
    });
  }

  if (macarraoCruG > 0) {
    const pct500 = Math.max(1, Math.ceil(macarraoCruG / 500));
    const macDiasVal = cSplit.isSplitActive ? cSplit.macarraoDays : safeDias;
    allShoppingItems.push({
      groupKey: 'arroz',
      title: `Macarrão in natura (${macarraoCruG}g / ~${pct500} pct 500g)`,
      name: 'Macarrão in natura',
      category: 'mercado',
      quantity: `${pct500} pct`,
      notes: `Consumo exato: ${macarraoCruG}g cru para ${macDiasVal} ${macDiasVal === 1 ? 'dia' : 'dias'} (${macarraoProntoG}g cozido).`,
      estimatedUnitPrice: 5.50
    });
  }

  if (batataDoceCruaG > 0) {
    const batKg = (batataDoceCruaG / 1000).toFixed(2);
    const batDiasVal = cSplit.isSplitActive ? cSplit.batataDoceDays : safeDias;
    allShoppingItems.push({
      groupKey: 'arroz',
      title: `Batata-Doce / Tubérculo (${batKg} kg)`,
      name: 'Batata-Doce in natura',
      category: 'hortifruti',
      quantity: `${batKg} kg`,
      notes: `Compra bruta: ${batataDoceCruaG}g para render ${batataDoceProntaG}g cozida em ${batDiasVal} ${batDiasVal === 1 ? 'dia' : 'dias'}.`,
      estimatedUnitPrice: 6.00
    });
  }

  if (feijaoCruG > 0) {
    allShoppingItems.push({
      groupKey: 'feijao',
      title: `Feijão in natura (${feijaoPacotes1Kg} pct de 1kg)`,
      name: 'Feijão in natura',
      category: 'mercado',
      quantity: `${feijaoPacotes1Kg} kg`,
      notes: `Consumo exato: ${feijaoCruG}g cru para ${safeDias} ${safeDias === 1 ? 'dia' : 'dias'} (${feijaoProntoG}g pronto).`,
      estimatedUnitPrice: 8.90
    });
  }

  const hortiSet = resolveSelectedHortifruti(selectedHortifruti);
  const hortifrutiItems = HORTIFRUTI_WEEKLY_CATALOG.map(entry => {
    const q = entry.calcQty(safeDias, activeProfiles.length);
    return {
      ...entry,
      selected: hortiSet.has(entry.id),
      qtyNum: q.qtyNum,
      qtyText: q.qtyText,
      label: q.label
    };
  });

  if (!isAlmocoOnly && !isJantarOnly) {
    if (paes > 0) {
      const perPersonTxt = breadBreakdown.profiles.map(p => `${p.nome}: ${p.paes} un`).join(' • ');
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        title: `Pães (${paes} un)`,
        name: 'Pão',
        category: 'padaria',
        quantity: `${paes} un`,
        notes: `${perPersonTxt} (${safeDias} ${safeDias === 1 ? 'dia' : 'dias'}).`,
        estimatedUnitPrice: 0.90
      });
    }

    const selectedFruits = hortifrutiItems.filter(it => it.section === 'frutas' && it.selected);
    if (selectedFruits.length > 0) {
      selectedFruits.forEach(fr => {
        allShoppingItems.push({
          groupKey: 'paes_frutas',
          hortiId: fr.id,
          title: fr.label,
          name: fr.name,
          category: 'hortifruti',
          quantity: fr.qtyText,
          notes: `${fr.notes} (${safeDias} ${safeDias === 1 ? 'dia' : 'dias'}).`,
          estimatedUnitPrice: fr.unitPrice
        });
      });
    } else if (frutas > 0 && !Array.isArray(selectedHortifruti)) {
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        title: `Frutas do período (${frutas} un)`,
        name: 'Frutas variadas',
        category: 'hortifruti',
        quantity: `${frutas} un`,
        notes: `${daily.prontoDiario.frutasTotal} frutas/dia ${targetLabel}.`,
        estimatedUnitPrice: 1.20
      });
    }

    if (yopro > 0) {
      allShoppingItems.push({
        groupKey: 'laticinios',
        title: `Bebida / Iogurte Proteico (${yopro} un)`,
        name: 'Bebida / Iogurte Proteico',
        category: 'bebidas',
        quantity: `${yopro} un`,
        notes: `${daily.prontoDiario.yoproTotal} por dia ${targetLabel}.`,
        estimatedUnitPrice: 9.90
      });
    }

    if (wheyG > 0) {
      allShoppingItems.push({
        groupKey: 'laticinios',
        title: `Whey Protein em Pó (${wheyG}g)`,
        name: 'Whey Protein',
        category: 'mercado',
        quantity: `${Math.ceil(wheyG)}g`,
        notes: `${daily.prontoDiario.wheyTotalG}g/dia ${targetLabel}.`,
        estimatedUnitPrice: 0.12
      });
    }

    if (ovos > 0) {
      const duzias = Math.ceil(ovos / 12);
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        title: `Ovos (${ovos} un / ~${duzias} dz)`,
        name: 'Ovos',
        category: 'mercado',
        quantity: `${ovos} un`,
        notes: `Consumo ${targetLabel} em ${safeDias} ${safeDias === 1 ? 'dia' : 'dias'}.`,
        estimatedUnitPrice: 0.80
      });
    }

    if (requeijaoG > 0) {
      const potes = Math.ceil(requeijaoG / 200);
      allShoppingItems.push({
        groupKey: 'laticinios',
        title: `Requeijão cremoso (${potes} pote${potes > 1 ? 's' : ''} de 200g)`,
        name: 'Requeijão',
        category: 'frios',
        quantity: `${potes} un`,
        notes: `Consumo: ${requeijaoG}g em ${safeDias} ${safeDias === 1 ? 'dia' : 'dias'}.`,
        estimatedUnitPrice: 8.50
      });
    }

    if (queijoG > 0) {
      allShoppingItems.push({
        groupKey: 'laticinios',
        title: `Queijo fatiado (${queijoG}g)`,
        name: 'Queijo fatiado',
        category: 'frios',
        quantity: `${queijoG}g`,
        notes: `Café da manhã ${targetLabel}.`,
        estimatedUnitPrice: 0.05
      });
    }

    const selectedVeggiesAndSalads = hortifrutiItems.filter(it => (it.section === 'legumes' || it.section === 'saladas') && it.selected);
    selectedVeggiesAndSalads.forEach(vg => {
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        hortiId: vg.id,
        title: vg.label,
        name: vg.name,
        category: 'hortifruti',
        quantity: vg.qtyText,
        notes: `${vg.notes} (${safeDias} ${safeDias === 1 ? 'dia' : 'dias'}).`,
        estimatedUnitPrice: vg.unitPrice
      });
    });
  } else if (isJantarOnly) {
    if (paes > 0) {
      const perPersonTxt = breadBreakdown.profiles.map(p => `${p.nome}: ${p.paes} un`).join(' • ');
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        title: `Pães para o jantar (${paes} un)`,
        name: 'Pão',
        category: 'padaria',
        quantity: `${paes} un`,
        notes: `${perPersonTxt} (${safeDias} ${safeDias === 1 ? 'noite' : 'noites'}).`,
        estimatedUnitPrice: 0.90
      });
    }
    if (ovos > 0) {
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        title: `Ovos para o jantar (${ovos} un)`,
        name: 'Ovos',
        category: 'mercado',
        quantity: `${ovos} un`,
        notes: `Jantar ${targetLabel}.`,
        estimatedUnitPrice: 0.80
      });
    }
  } else {
    const selectedCookingVeggies = hortifrutiItems.filter(it => it.section === 'legumes' && it.selected);
    selectedCookingVeggies.forEach(vg => {
      allShoppingItems.push({
        groupKey: 'paes_frutas',
        hortiId: vg.id,
        title: vg.label,
        name: vg.name,
        category: 'hortifruti',
        quantity: vg.qtyText,
        notes: `${vg.notes} (${safeDias} ${safeDias === 1 ? 'dia' : 'dias'} de marmita).`,
        estimatedUnitPrice: vg.unitPrice
      });
    });
  }

  const activeSet = selectedItems
    ? new Set(Array.isArray(selectedItems) ? selectedItems : Array.from(selectedItems))
    : null;
  const shoppingItems = activeSet
    ? allShoppingItems.filter(it => activeSet.has(it.groupKey))
    : allShoppingItems;

  return {
    dias: safeDias,
    escopo,
    peopleCount: activeProfiles.length,
    meatBreakdown,
    carbBreakdown,
    breadBreakdown,
    hortifrutiItems,
    totaisProntos: {
      carneProntaG,
      arrozProntoG,
      feijaoProntoG,
      macarraoProntoG,
      batataDoceProntaG,
      legumesProntoG,
      paes,
      frutas,
      yopro,
      wheyG,
      leiteEmPoG,
      ovos,
      queijoG,
      requeijaoG
    },
    totaisInNatura: {
      carneCruaG,
      carneCruaKg: parseFloat(carneCruaKg),
      arrozCruG,
      arrozCruKg: parseFloat(arrozCruKg),
      arrozPacotes1Kg,
      feijaoCruG,
      feijaoCruKg: parseFloat(feijaoCruKg),
      feijaoPacotes1Kg,
      macarraoCruG,
      batataDoceCruaG,
      legumesCruG
    },
    shoppingItems,
    allShoppingItems
  };
}

/**
 * Planejador de Produção e Montagem de Marmitas (Potes do Período) para 1 ou N perfis.
 */
export function calculateMarmitasProductionPlan({
  dias = 7,
  meals = null,
  factors = COOKING_FACTORS,
  meatSplit = null,
  carbSplit = null,
  person = 'all',
  escopo = 'completo'
} = {}) {
  const safeDias = Math.max(1, Math.min(365, Math.round(Number(dias) || 7)));
  const activeProfiles = resolveActiveProfiles(meals, person);
  const rawMeatMode = (meatSplit && typeof meatSplit === 'object') ? meatSplit.mode : 'padrao';
  const effectiveLunchMeatSplit = (meatSplit && (meatSplit.splitByMeal || rawMeatMode === 'almoco_frango_janta_bovina' || rawMeatMode === 'almoco_bovina_janta_frango' || rawMeatMode === 'split_meal'))
    ? (rawMeatMode === 'almoco_bovina_janta_frango'
      ? { mode: 'so_bovina' }
      : (rawMeatMode === 'almoco_frango_janta_bovina'
        ? { mode: 'so_frango' }
        : (meatSplit.almoco || { mode: 'so_frango' })))
    : meatSplit;

  const split = resolveMeatDaysSplit(safeDias, effectiveLunchMeatSplit);
  const effDays = split.isSplitActive ? Math.max(1, split.totalDays) : safeDias;
  const cSplit = resolveCarbDaysSplit(effDays, carbSplit);

  const bovMult = factors.carneVermelhaCruaMult || factors.carneCruaMult || (900 / 540);
  const frangoMult = factors.frangoCruaMult || (1 / 0.72);
  const suinaMult = factors.carneSuinaCruaMult || (1 / 0.68);
  const arrozDiv = factors.arrozCruDiv || 2.2;
  const feijaoDiv = factors.feijaoCruDiv || 2.6;
  const macDiv = factors.macarraoCruDiv || 2.5;
  const batRend = factors.batataDoceBrutaRend || 0.90;

  const isJantarOnly = escopo === 'jantar';

  const profilePots = activeProfiles.map((p) => {
    const alm = p.meals.almoco;
    const noi = p.meals.noite;
    const hasLunchMarmita = (alm.arrozProntoG + alm.feijaoProntoG + alm.carneProntaG + alm.macarraoProntoG + alm.batataDoceProntaG) > 0;
    const hasDinnerMarmita = (noi.arrozProntoG + noi.feijaoProntoG + noi.macarraoProntoG + noi.batataDoceProntaG) > 0;

    const useLunch = !isJantarOnly && hasLunchMarmita;
    const useDinner = (escopo === 'completo' || isJantarOnly) && hasDinnerMarmita;

    const arrozG = (useLunch ? alm.arrozProntoG : 0) + (useDinner ? noi.arrozProntoG : 0);
    const feijaoG = (useLunch ? alm.feijaoProntoG : 0) + (useDinner ? noi.feijaoProntoG : 0);
    const carneG = (useLunch ? alm.carneProntaG : 0) + (useDinner ? noi.carneProntaG : 0);
    const macarraoG = (useLunch ? alm.macarraoProntoG : 0) + (useDinner ? noi.macarraoProntoG : 0);
    const batataDoceG = (useLunch ? alm.batataDoceProntaG : 0) + (useDinner ? noi.batataDoceProntaG : 0);
    const legumesG = (useLunch ? alm.legumesProntoG : 0) + (useDinner ? noi.legumesProntoG : 0);

    const potesPerDay = (useLunch ? 1 : 0) + (useDinner ? 1 : 0);
    const potesCount = effDays * Math.max(1, potesPerDay);

    const almocoTotalPoteG = alm.arrozProntoG + alm.feijaoProntoG + alm.carneProntaG + alm.macarraoProntoG + alm.batataDoceProntaG + alm.legumesProntoG;
    const jantarTotalPoteG = noi.arrozProntoG + noi.feijaoProntoG + noi.carneProntaG + noi.macarraoProntoG + noi.batataDoceProntaG + noi.legumesProntoG;
    const refPotesDiv = Math.max(1, potesPerDay);
    const totalPoteG = Math.round((arrozG + feijaoG + carneG + macarraoG + batataDoceG + legumesG) / refPotesDiv);
    const carboBaseG = Math.round((arrozG + macarraoG + batataDoceG) / refPotesDiv);

    return {
      id: p.id,
      nome: p.nome,
      avatar: p.avatar,
      potesCount,
      potesPerDay: Math.max(1, potesPerDay),
      hasDinnerMarmita,
      porPote: {
        arrozG: Math.round(arrozG / refPotesDiv),
        feijaoG: Math.round(feijaoG / refPotesDiv),
        carneG: Math.round(carneG / refPotesDiv),
        macarraoG: Math.round(macarraoG / refPotesDiv),
        batataDoceG: Math.round(batataDoceG / refPotesDiv),
        carboBaseG,
        legumesG: Math.round(legumesG / refPotesDiv),
        totalPoteG,
        almocoTotalPoteG,
        jantarTotalPoteG
      },
      potesPorCarne: {
        bovina: split.bovinaDays * Math.max(1, potesPerDay),
        frango: split.frangoDays * Math.max(1, potesPerDay),
        suina: split.suinaDays * Math.max(1, potesPerDay)
      },
      potesPorCarbo: {
        arroz: cSplit.arrozDays * Math.max(1, potesPerDay),
        macarrao: cSplit.macarraoDays * Math.max(1, potesPerDay),
        batataDoce: cSplit.batataDoceDays * Math.max(1, potesPerDay)
      },
      carneNoiteDiariaG: noi.carneProntaG,
      dailyTotals: {
        arrozG,
        feijaoG,
        carneG,
        macarraoG,
        batataDoceG,
        carboBaseG: arrozG + macarraoG + batataDoceG,
        legumesG
      }
    };
  });

  const totalPotes = profilePots.reduce((acc, p) => acc + p.potesCount, 0);
  const dailyCarneMarmitaG = profilePots.reduce((acc, p) => acc + p.dailyTotals.carneG, 0);
  const dailyNoiteCarneG = profilePots.reduce((acc, p) => acc + p.carneNoiteDiariaG, 0);
  const dailyArrozG = profilePots.reduce((acc, p) => acc + p.dailyTotals.arrozG, 0);
  const dailyFeijaoG = profilePots.reduce((acc, p) => acc + p.dailyTotals.feijaoG, 0);
  const dailyMacarraoG = profilePots.reduce((acc, p) => acc + p.dailyTotals.macarraoG, 0);
  const dailyBatataDoceG = profilePots.reduce((acc, p) => acc + p.dailyTotals.batataDoceG, 0);
  const dailyCarboBaseG = profilePots.reduce((acc, p) => acc + p.dailyTotals.carboBaseG, 0);
  const dailyLegumesG = profilePots.reduce((acc, p) => acc + p.dailyTotals.legumesG, 0);

  const fornadaArrozProntoG = cSplit.isSplitActive ? (dailyCarboBaseG * cSplit.arrozDays) : (dailyArrozG * effDays);
  const fornadaMacarraoProntoG = cSplit.isSplitActive ? (dailyCarboBaseG * cSplit.macarraoDays) : (dailyMacarraoG * effDays);
  const fornadaBatataDoceProntaG = cSplit.isSplitActive ? (dailyCarboBaseG * cSplit.batataDoceDays) : (dailyBatataDoceG * effDays);

  const potesPerDayTotal = profilePots.reduce((acc, p) => acc + p.potesPerDay, 0);

  const fornada = {
    arrozProntoG: fornadaArrozProntoG,
    arrozCruG: Math.round(fornadaArrozProntoG / arrozDiv),
    feijaoProntoG: dailyFeijaoG * effDays,
    feijaoCruG: Math.round((dailyFeijaoG * effDays) / feijaoDiv),
    macarraoProntoG: fornadaMacarraoProntoG,
    macarraoCruG: Math.round(fornadaMacarraoProntoG / macDiv),
    batataDoceProntaG: fornadaBatataDoceProntaG,
    batataDoceCruaG: Math.round(fornadaBatataDoceProntaG / batRend),
    legumesProntoG: dailyLegumesG * effDays,
    carneAlmocoProntaG: dailyCarneMarmitaG * effDays,
    carneNoiteProntaG: dailyNoiteCarneG * effDays,
    bovina: {
      days: split.bovinaDays,
      potesTotal: split.bovinaDays * potesPerDayTotal,
      almocoProntaG: dailyCarneMarmitaG * split.bovinaDays,
      almocoCruaG: Math.round(dailyCarneMarmitaG * split.bovinaDays * bovMult)
    },
    frango: {
      days: split.frangoDays,
      potesTotal: split.frangoDays * potesPerDayTotal,
      almocoProntaG: dailyCarneMarmitaG * split.frangoDays,
      almocoCruaG: Math.round(dailyCarneMarmitaG * split.frangoDays * frangoMult)
    },
    suina: {
      days: split.suinaDays,
      potesTotal: split.suinaDays * potesPerDayTotal,
      almocoProntaG: dailyCarneMarmitaG * split.suinaDays,
      almocoCruaG: Math.round(dailyCarneMarmitaG * split.suinaDays * suinaMult)
    }
  };
  fornada.carneAlmocoCruaTotalG = fornada.bovina.almocoCruaG + fornada.frango.almocoCruaG + fornada.suina.almocoCruaG;

  const carboTitleParts = [
    fornada.arrozProntoG > 0 ? `${fornada.arrozCruG}g arroz cru → ~${fornada.arrozProntoG}g cozido` : '',
    fornada.macarraoProntoG > 0 ? `${fornada.macarraoCruG}g macarrão cru → ~${fornada.macarraoProntoG}g cozido` : '',
    fornada.batataDoceProntaG > 0 ? `${fornada.batataDoceCruaG}g batata-doce → ~${fornada.batataDoceProntaG}g cozida` : ''
  ].filter(Boolean);

  const fmtPerPot = (field) => profilePots.map(p => `${p.porPote[field]}g/pote ${p.nome}`).join(' • ');

  const checklistSteps = [
    {
      id: 'prep_carnes_descongelar',
      icon: '🥩',
      title: `Separar e temperar carnes das marmitas (${(fornada.carneAlmocoCruaTotalG / 1000).toFixed(2)} kg crua)`,
      detail: [
        fornada.bovina.days > 0 ? `🥩 Bovina: ${fornada.bovina.almocoCruaG}g crua → ${fornada.bovina.almocoProntaG}g pronta (${fornada.bovina.potesTotal} potes)` : '',
        fornada.frango.days > 0 ? `🍗 Frango: ${fornada.frango.almocoCruaG}g cru → ${fornada.frango.almocoProntaG}g pronto (${fornada.frango.potesTotal} potes)` : '',
        fornada.suina.days > 0 ? `🐷 Suína: ${fornada.suina.almocoCruaG}g crua → ${fornada.suina.almocoProntaG}g pronta (${fornada.suina.potesTotal} potes)` : ''
      ].filter(Boolean).join(' • ') || 'Sem carne nas marmitas'
    },
    {
      id: 'prep_arroz_carbo',
      icon: '🍚',
      title: `Cozinhar base de carboidrato (${carboTitleParts.join(' + ') || '0g'})`,
      detail: [
        fornada.arrozProntoG > 0 ? `🍚 Arroz (${cSplit.arrozDays}d): ${fmtPerPot('carboBaseG')}` : '',
        fornada.macarraoProntoG > 0 ? `🍝 Macarrão (${cSplit.macarraoDays}d): ${fornada.macarraoCruG}g cru → ${fornada.macarraoProntoG}g cozido` : '',
        fornada.batataDoceProntaG > 0 ? `🍠 Batata-doce (${cSplit.batataDoceDays}d): ${fornada.batataDoceCruaG}g bruta → ${fornada.batataDoceProntaG}g cozida` : ''
      ].filter(Boolean).join(' • ') || 'Carboidrato zerado'
    },
    {
      id: 'prep_feijao',
      icon: '🫘',
      title: `Cozinhar feijão na pressão (${fornada.feijaoCruG}g cru → ~${fornada.feijaoProntoG}g cozido)`,
      detail: `Porcionar ${fmtPerPot('feijaoG')}`
    },
    {
      id: 'prep_grelhar_carnes',
      icon: '🍳',
      title: `Grelhar / assar as carnes (~${(fornada.carneAlmocoProntaG / 1000).toFixed(2)} kg prontas)`,
      detail: `Porcionar ${fmtPerPot('carneG')}`
    },
    {
      id: 'prep_legumes',
      icon: '🥕',
      title: `Cozinhar legumes das marmitas e higienizar saladas`,
      detail: fornada.legumesProntoG > 0
        ? `Total da fornada: ${fornada.legumesProntoG}g prontos (${fmtPerPot('legumesG')})`
        : 'Preparar legumes cozidos e higienizar folhas/tomates da semana'
    },
    {
      id: 'prep_pesar_potes',
      icon: '⚖️',
      title: `Pesar na balança, etiquetar e fechar os ${totalPotes} potes (${effDays} ${effDays === 1 ? 'dia' : 'dias'})`,
      detail: profilePots.map(p => `${p.potesCount} potes ${p.nome} (${p.porPote.totalPoteG}g/pote)`).join(' + ')
    }
  ];

  return {
    dias: effDays,
    person,
    totalPotes,
    profiles: profilePots,
    fornada,
    checklistSteps
  };
}

export const SPECIFIC_QUANTITY_ITEMS = [
  'carne_vermelha',
  'suina',
  'frango',
  'arroz',
  'feijao',
  'macarrao',
  'batata_doce'
];

/**
 * Converte uma quantidade específica avulsa entre alimento pronto (cozido) e in natura (cru/seco).
 */
export function calculateCustomQuantityConversion({
  item = 'carne_vermelha',
  mode = 'pronto_para_cru',
  grams = 500,
  meals = null,
  factors = COOKING_FACTORS,
  person = 'all'
} = {}) {
  const safeGrams = Math.max(1, Math.round(Number(grams) || 0));
  const daily = getDailyNutritionSummary(meals, factors, person);
  const normalizedItem = item === 'carne' ? 'carne_vermelha' : item;

  const bovMult = factors.carneVermelhaCruaMult || factors.carneCruaMult || (900 / 540);
  const suinaMult = factors.carneSuinaCruaMult || (1 / 0.68);
  const frangoMult = factors.frangoCruaMult || (1 / 0.72);
  const arrozDiv = factors.arrozCruDiv || 2.2;
  const feijaoDiv = factors.feijaoCruDiv || 2.6;
  const macDiv = factors.macarraoCruDiv || 2.5;
  const batRend = factors.batataDoceBrutaRend || 0.90;

  const dailyLunchCarbFallback = daily.prontoDiario.arrozAlmocoProntoG || daily.prontoDiario.macarraoAlmocoProntoG || daily.prontoDiario.batataDoceAlmocoProntaG || 100;

  const metaMap = {
    carne_vermelha: {
      label: 'Carne Vermelha',
      icon: '🥩',
      category: 'carnes',
      unitPrice: 42.00,
      qtyStyle: 'weight',
      factorLabel: 'rend. ~60% (x1.67 cru/pronto)',
      dailyLunchG: daily.prontoDiario.carneAlmocoProntaG || 130,
      toCru: (p) => Math.round(p * bovMult),
      toPronto: (c) => Math.round(c / bovMult)
    },
    suina: {
      label: 'Carne Suína',
      icon: '🐷',
      category: 'carnes',
      unitPrice: 24.00,
      qtyStyle: 'weight',
      factorLabel: 'rend. ~68% (x1.47 cru/pronto)',
      dailyLunchG: daily.prontoDiario.carneAlmocoProntaG || 130,
      toCru: (p) => Math.round(p * suinaMult),
      toPronto: (c) => Math.round(c / suinaMult)
    },
    frango: {
      label: 'Frango',
      icon: '🍗',
      category: 'carnes',
      unitPrice: 22.00,
      qtyStyle: 'weight',
      factorLabel: 'rend. ~72% (x1.39 cru/pronto)',
      dailyLunchG: daily.prontoDiario.carneAlmocoProntaG || 130,
      toCru: (p) => Math.round(p * frangoMult),
      toPronto: (c) => Math.round(c / frangoMult)
    },
    arroz: {
      label: 'Arroz',
      icon: '🍚',
      category: 'mercado',
      unitPrice: 6.50,
      qtyStyle: 'pack1kg',
      factorLabel: 'rende 2.2x cozido',
      dailyLunchG: dailyLunchCarbFallback,
      toCru: (p) => Math.round(p / arrozDiv),
      toPronto: (c) => Math.round(c * arrozDiv)
    },
    feijao: {
      label: 'Feijão',
      icon: '🫘',
      category: 'mercado',
      unitPrice: 8.90,
      qtyStyle: 'pack1kg',
      factorLabel: 'rende 2.6x cozido',
      dailyLunchG: daily.prontoDiario.feijaoAlmocoProntoG || 80,
      toCru: (p) => Math.round(p / feijaoDiv),
      toPronto: (c) => Math.round(c * feijaoDiv)
    },
    macarrao: {
      label: 'Macarrão',
      icon: '🍝',
      category: 'mercado',
      unitPrice: 5.50,
      qtyStyle: 'pack500g',
      factorLabel: 'rende ~2.5x cozido',
      dailyLunchG: dailyLunchCarbFallback,
      toCru: (p) => Math.round(p / macDiv),
      toPronto: (c) => Math.round(c * macDiv)
    },
    batata_doce: {
      label: 'Batata-Doce',
      icon: '🍠',
      category: 'hortifruti',
      unitPrice: 6.00,
      qtyStyle: 'weight',
      factorLabel: 'c/ casca rende ~0.90x cozida',
      dailyLunchG: dailyLunchCarbFallback,
      toCru: (p) => Math.round(p / batRend),
      toPronto: (c) => Math.round(c * batRend)
    }
  };

  const info = metaMap[normalizedItem] || metaMap.carne_vermelha;
  const isCruInput = mode === 'cru_para_pronto';
  const cruG = isCruInput ? safeGrams : info.toCru(safeGrams);
  const prontoG = isCruInput ? info.toPronto(safeGrams) : safeGrams;

  const cruKgStr = (cruG / 1000).toFixed(2);
  const prontoKgStr = (prontoG / 1000).toFixed(2);
  const pac1Kg = Math.ceil(cruG / 1000);
  const pac500g = Math.ceil(cruG / 500);
  const almocosEquivalentes = info.dailyLunchG > 0 ? +(prontoG / info.dailyLunchG).toFixed(1) : 0;

  let shoppingQty = `${cruG}g (~${pac1Kg} pct 1kg)`;
  if (info.qtyStyle === 'weight') {
    shoppingQty = cruG >= 1000 ? `${cruKgStr} kg` : `${cruG}g`;
  } else if (info.qtyStyle === 'pack500g') {
    shoppingQty = `${cruG}g (~${pac500g} pct 500g)`;
  }

  return {
    item: normalizedItem,
    mode,
    inputGrams: safeGrams,
    cruG,
    cruKg: parseFloat(cruKgStr),
    cruKgStr,
    prontoG,
    prontoKgStr,
    pacotes1Kg: pac1Kg,
    pacotes500g: pac500g,
    almocosEquivalentes,
    label: info.label,
    icon: info.icon,
    factorLabel: info.factorLabel,
    shoppingItem: {
      groupKey: normalizedItem,
      title: `${info.label} in natura (${cruG >= 1000 ? `${cruKgStr} kg` : `${cruG}g`})`,
      name: `${info.label} in natura`,
      category: info.category,
      quantity: shoppingQty,
      notes: `Cálculo específico (${info.factorLabel}): ${cruG}g in natura rendem ~${prontoG}g pronto (~${almocosEquivalentes} porções).`,
      estimatedUnitPrice: info.unitPrice
    }
  };
}
