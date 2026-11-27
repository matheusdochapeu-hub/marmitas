import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NUTRITION_MEALS,
  COOKING_FACTORS,
  HORTIFRUTI_WEEKLY_CATALOG,
  DEFAULT_HORTIFRUTI_IDS,
  resolveMeatDaysSplit,
  resolveCarbDaysSplit,
  resolveBreadPlan,
  calculateMarmitasPlan,
  calculateMarmitasProductionPlan,
  calculateCustomQuantityConversion
} from '../js/nutrition.js';

test('Marmitas & Nutri Standalone: Dia Todo com separação de carnes Almoço vs Jantar, Só Jantar, substituição de carboidratos e edição de pães', () => {
  // 1. Almoço 100% Frango (2.53 kg) + Jantar 100% Carne Bovina (3.27 kg)
  const planSplit = calculateMarmitasPlan(
    7,
    'completo',
    DEFAULT_NUTRITION_MEALS,
    COOKING_FACTORS,
    'casal',
    ['carne'],
    { mode: 'almoco_frango_janta_bovina' }
  );
  assert.equal(planSplit.meatBreakdown.splitByMeal, true);
  assert.equal(planSplit.meatBreakdown.frango.cruaKgStr, '2.53');
  assert.equal(planSplit.meatBreakdown.bovina.cruaKgStr, '3.27');

  // 2. Escopo Só Jantar (7 noites = 1960g carne pronta e 14 pães)
  const planJantar = calculateMarmitasPlan(7, 'jantar');
  assert.equal(planJantar.totaisProntos.carneProntaG, 1960);
  assert.equal(planJantar.totaisProntos.arrozProntoG, 0);
  assert.equal(planJantar.totaisProntos.paes, 14);

  // 3. Substituição de Arroz por Macarrão (532g) ou Batata-Doce (1.48kg)
  const planMac = calculateMarmitasPlan(7, 'completo', DEFAULT_NUTRITION_MEALS, COOKING_FACTORS, 'casal', ['arroz'], null, null, { mode: 'so_macarrao' });
  assert.equal(planMac.totaisInNatura.macarraoCruG, 532);
  const planBat = calculateMarmitasPlan(7, 'completo', DEFAULT_NUTRITION_MEALS, COOKING_FACTORS, 'casal', ['arroz'], null, null, { mode: 'so_batata_doce' });
  assert.equal(planBat.carbBreakdown.batataDoce.cruaKgStr, '1.48');

  // 4. Scarlet sem pão (14 pães em 7 dias)
  const bread = resolveBreadPlan(7, DEFAULT_NUTRITION_MEALS, 'casal', { mode: 'scarlet_sem_pao' });
  assert.equal(bread.totalPaes, 14);
  assert.equal(bread.scarletPaes, 0);

  // 5. Hortifrúti semanal com 12 itens e planejador de potes (14 potes)
  assert.equal(HORTIFRUTI_WEEKLY_CATALOG.length, 12);
  assert.equal(DEFAULT_HORTIFRUTI_IDS.length, 10);
  const prod = calculateMarmitasProductionPlan({ dias: 7, meatSplit: { mode: 'almoco_frango_janta_bovina' }, carbSplit: { mode: 'misto' } });
  assert.equal(prod.totalPotes, 14);
  assert.equal(prod.matheus.potesPorCarne.frango, 7);
});
