import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COOKING_FACTORS,
  HORTIFRUTI_WEEKLY_CATALOG,
  DEFAULT_HORTIFRUTI_IDS,
  createEmptyMeals,
  createExampleMeals,
  normalizeProfile,
  resolveCarbDaysSplit,
  resolveBreadPlan,
  calculateMarmitasPlan,
  calculateMarmitasProductionPlan,
  calculateCustomQuantityConversion,
  getNutritionState,
  parseNutritionDiaryText
} from '../js/nutrition.js';
import { reconstructSpatialLines } from '../js/pdf-parser.js';

test('Planejamento independente para usuário único e múltiplos perfis: carnes Almoço vs Jantar, carboidratos, pães e potes', () => {
  const ana = normalizeProfile({
    id: 'ana',
    nome: 'Ana',
    avatar: '🥗',
    meals: {
      manha: { paes: 1, frutas: 1, ovos: 2, queijoG: 0, requeijaoG: 20 },
      almoco: { arrozProntoG: 100, feijaoProntoG: 90, carneProntaG: 130, legumesProntoG: 80 },
      tarde: { frutas: 1, yopro: 1, wheyG: 0, leiteEmPoG: 0 },
      noite: { paes: 1, carneProntaG: 140 }
    }
  }, 0);

  const carlos = normalizeProfile({
    id: 'carlos',
    nome: 'Carlos',
    avatar: '💪',
    meals: {
      manha: { paes: 1, frutas: 1, ovos: 0, queijoG: 40, requeijaoG: 20 },
      almoco: { arrozProntoG: 90, feijaoProntoG: 80, carneProntaG: 130, legumesProntoG: 0 },
      tarde: { frutas: 1, yopro: 0, wheyG: 30, leiteEmPoG: 20 },
      noite: { paes: 1, carneProntaG: 140 }
    }
  }, 1);

  const profiles = [ana, carlos];

  // 1. Almoço 100% Frango (260g * 7 = 1820g pronta -> 2.53 kg crua) + Jantar 100% Bovina (280g * 7 = 1960g -> 3.27 kg crua)
  const planSplit = calculateMarmitasPlan(
    7,
    'completo',
    profiles,
    COOKING_FACTORS,
    'all',
    ['carne'],
    { mode: 'almoco_frango_janta_bovina' }
  );
  assert.equal(planSplit.meatBreakdown.splitByMeal, true);
  assert.equal(planSplit.meatBreakdown.frango.cruaKgStr, '2.53');
  assert.equal(planSplit.meatBreakdown.bovina.cruaKgStr, '3.27');

  // 2. Escopo Só Jantar (7 noites = 1960g carne pronta e 14 pães)
  const planJantar = calculateMarmitasPlan(7, 'jantar', profiles);
  assert.equal(planJantar.totaisProntos.carneProntaG, 1960);
  assert.equal(planJantar.totaisProntos.arrozProntoG, 0);
  assert.equal(planJantar.totaisProntos.paes, 14);

  // 3. Substituição de Arroz por Macarrão (532g) ou Batata-Doce (1.48kg)
  const planMac = calculateMarmitasPlan(7, 'completo', profiles, COOKING_FACTORS, 'all', ['arroz'], null, null, { mode: 'so_macarrao' });
  assert.equal(planMac.totaisInNatura.macarraoCruG, 532);
  const planBat = calculateMarmitasPlan(7, 'completo', profiles, COOKING_FACTORS, 'all', ['arroz'], null, null, { mode: 'so_batata_doce' });
  assert.equal(planBat.carbBreakdown.batataDoce.cruaKgStr, '1.48');

  // 4. Ajuste individual de pães por perfil dinâmico
  const bread = resolveBreadPlan(7, profiles, 'all', { mode: 'custom', byPerson: { ana: 14, carlos: 0 } });
  assert.equal(bread.totalPaes, 14);
  assert.equal(bread.byPerson.ana, 14);
  assert.equal(bread.byPerson.carlos, 0);

  // 5. Hortifrúti semanal e planejador de potes para usuário único
  assert.equal(HORTIFRUTI_WEEKLY_CATALOG.length, 12);
  assert.equal(DEFAULT_HORTIFRUTI_IDS.length, 10);
  const prodSingle = calculateMarmitasProductionPlan({
    dias: 7,
    meals: [ana],
    meatSplit: { mode: 'almoco_frango_janta_bovina' },
    carbSplit: { mode: 'misto' }
  });
  assert.equal(prodSingle.totalPotes, 7);
  assert.equal(prodSingle.profiles.length, 1);
  assert.equal(prodSingle.profiles[0].potesPorCarne.frango, 7);
  assert.equal(prodSingle.profiles[0].porPote.totalPoteG, 400);
});

test('Reconhecimento de plano alimentar (PDF, Foto/OCR e Manual): horários, jantar como marmita e segurança de imagem', () => {
  const samplePage1 = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const samplePage2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

  const parsed = parseNutritionDiaryText(`
    07:30 - Café da Manhã: 01 fruta + 2 fatias de pão de forma com 2 ovos e 20g requeijão
    12:30 | Almoço: 110g arroz cozido + 90g feijão cozido + 140g frango grelhado + 80g legumes
    16:00 - Lanche da Tarde: 01 fruta + 30g whey protein com 20g leite em pó
    20:00 - Jantar: 100g arroz cozido + 70g feijão cozido + 150g patinho moído
  `, { personName: 'Mariana' });

  assert.equal(parsed.detectedMealsCount, 4);
  assert.equal(parsed.meals.manha.paes, 2);
  assert.equal(parsed.meals.manha.ovos, 2);
  assert.equal(parsed.meals.almoco.arrozProntoG, 110);
  assert.equal(parsed.meals.almoco.carneProntaG, 140);
  assert.equal(parsed.meals.almoco.legumesProntoG, 80);
  assert.equal(parsed.meals.noite.carneProntaG, 150);
  assert.equal(parsed.meals.noite.arrozProntoG, 100);
  assert.equal(parsed.meals.noite.feijaoProntoG, 70);

  // Jantar como marmita gera 2 potes/dia na produção
  const prodMarmitaDupla = calculateMarmitasProductionPlan({
    dias: 5,
    meals: [{ id: 'mariana', nome: 'Mariana', avatar: '🥗', meals: parsed.meals }]
  });
  assert.equal(prodMarmitaDupla.totalPotes, 10);
  assert.equal(prodMarmitaDupla.profiles[0].hasDinnerMarmita, true);

  // Estado com sanitização de imagem
  const st = getNutritionState({
    profiles: [
      {
        id: 'mariana',
        nome: 'Mariana',
        avatar: '🥗',
        sourceName: 'plano-nutri.pdf',
        sourceType: 'pdf',
        rawText: parsed.rawText,
        pages: [samplePage1, samplePage2, 'javascript:alert(1)'],
        updatedAt: '2026-11-29T12:00:00.000Z',
        meals: parsed.meals
      }
    ]
  });

  assert.equal(st.profiles.length, 1);
  assert.equal(st.profiles[0].sourceType, 'pdf');
  assert.equal(st.profiles[0].pages.length, 2);
  assert.equal(st.profiles[0].photo, samplePage1);
  assert.equal(st.profiles[0].meals.almoco.carneProntaG, 140);

  // Conversão específica e reconstrução espacial de PDF
  const conv = calculateCustomQuantityConversion({ item: 'frango', mode: 'pronto_para_cru', grams: 720, meals: [createExampleMeals()] });
  assert.equal(conv.cruG, 1000);

  const empty = createEmptyMeals('Teste');
  assert.equal(empty.almoco.arrozProntoG, 0);

  const lines = reconstructSpatialLines([
    { str: 'Almoço:', transform: [1, 0, 0, 1, 10, 100] },
    { str: '120g arroz + 130g carne', transform: [1, 0, 0, 1, 60, 100] },
    { str: 'Jantar: 160g carne', transform: [1, 0, 0, 1, 10, 80] }
  ]);
  assert.equal(lines, 'Almoço: 120g arroz + 130g carne\nJantar: 160g carne');
});
