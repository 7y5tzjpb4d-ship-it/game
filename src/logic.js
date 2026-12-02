// ゲームのルール。画面（DOM）には依存しないので、シミュレーションからも使える。
import { Big, ZERO } from './big.js';
import {
  TIERS, COUNT_RATE, CHAIN_RATE,
  HCN, MILESTONE_FACTOR, MILESTONE_FACTOR_UPGRADED,
  START_COUNT, CARRY_LOG10, DIGIT_STEP, DIGIT_POWER, DIGIT_BONUS_EXPONENT,
  UPGRADES, MEMORY_START_COUNT, TEN_FINGERS_MULT, DECIMAL_MULT_PER_DIGIT,
  PRIME_MULT, DIVISOR_EXPONENT, PERFECT_NUMBERS, PERFECT_MULT, SEXAGESIMAL_MULT,
  START_FINGERS, PLACE_VALUE_MULT, EXPAND_DIGITS,
  REPEATABLES, EXPONENT_DIVISOR, SCIENTIFIC_DIVISOR, BONUS_EXPONENT_WEIGHT, BONUS_EXPONENT_POWER, BONUS_EXPONENT_LOG,
  ARROW_POWER, COUNT_TRIPLE_MULT, DIGIT_DOUBLE_MULT,
  PROOFS, PRIME_MULT_PROVEN, DIVISOR_EXPONENT_PROVEN, FEW_TOOLS_REWARD_MULT, NAIVE_GROWTH,
  PERFECT_MULT_PROVEN, PERFECT_QUEST_POWER, FORGET_DIGITS_BONUS, RECURRENCE_MULT,
  GOOGOL_LOG_PER_PROOF, FEW_TOOLS_LIMIT, REPEATABLE_SOFTCAP_LEVEL, REPEATABLE_SOFTCAP_LEVEL_GOOGOL, REPEATABLE_SOFTCAP_STEEPNESS,
  EXPAND_LOG10, EXPAND_GAIN_DIVISOR, EXPAND_NEG_EXPONENT, EXPAND_MIN_GAIN, BASIC_UPGRADES, FACTORY, FACTORY_ENERGY_RATE, FACTORY_CHAIN_RATE, NEG_SOFTCAP, NEG_SOFTCAP_SLOPE,
  NEG_COUNT_EXPONENT, NEG_DIGIT_EXPONENT, INTEGER_UPGRADES, FACTORY_BOOST_MULT, EXPAND_BOOST_MULT,
  SOFTCAP_SHIFT, LAYER3_INTEGERS, INTEGER_REPEATABLES, FACTORY_DOUBLE_MULT,
  PROOFS2, SELF_CALC_REWARD, NO_REPEAT_REWARD, BLANK_SLATE_EXTRA_UPGRADES,
  HALF_DIGITS_POWER, HALF_DIGITS_SOFTCAP_SLOPE,
  RATIONAL_LOG10, FRACTION_GAIN_STEP, FRACTION_GAIN_POWER, FRACTION_COUNT_EXPONENT, FRACTION_NEG_BONUS, ALLOC_BASE, ALLOC_POWER,
  ALLOC_TARGETS, FRACTION_UPGRADES, KEEP_AUTO_INT_UPGRADES, START_INTEGERS, FRAC_DIGITS1_POWER, FRAC_DIGITS2_POWER,
  FRAC_NEG1_BONUS, SOFTCAP_UP_START, FRAC_GAIN1_POWER, FRAC_GAIN2_POWER, FRACTION_SELF_BASE, FRACTION_SELF_PER_RUN, RESEARCH, RATIO_RESEARCH_MULT, REDUCE_POWER,
  COMMON_MULT, CONTINUED_MULT, REPEATING_POWER, PROOFS3, SHORT_FACTORY_LIMIT, SHORT_FACTORY_REWARD, NO_THEOREM_POWER,
  LAYER4_FRACTIONS,
  REAL_LOG10, DECIMAL_GAIN_STEP, DECIMAL_GAIN_POWER, DECIMAL_SELF_BASE, DECIMAL_SELF_PER_RUN, DECIMAL_COUNT_EXPONENT,
  LINE_SEGMENTS, LINE_COSTS, LINE_PROOF_GATES, SERIES_FIRST, SERIES_RATIO, SERIES_TERM_BASE, SERIES_TERM_GROWTH,
  SERIES_FIRST_COST_LOG, SERIES_FIRST_COST_LIN, SERIES_FIRST_COST_QUAD, SERIES_RATIO_MAX, ROOT_POWER, ROOT_MIN, ROOT_STEP,
  IRRATIONAL_UPGRADES, IRR_DEC_LOG, IRR_LINE_LOG, IRR_FRAC_POW, IRR_DEC_POW, IRR_SELF,
  DECIMAL_UPGRADES, KEEP_FRAC_AUTO_UPGRADES, DEC_FRAC_POW, START_FRACTIONS, DEC_FRAC_SELF, DEC_GAIN1_LOG, DEC_POW1,
  PROOFS4, NO_ALLOC_SERIES, NO_RESEARCH_DEC_POW, NO_SELF_DEC_POW, LAYER5_DECIMALS,
} from './data.js';

export const SAVE_VERSION = 1;
export const BUY_MODES = ['one', 'milestone', 'prime', 'max'];
export const AUTO_MODES = ['max', 'milestone', 'prime'];
export const AUTO_CARRY_MODES = ['rate', 'amount', 'time'];
const AUTO_BUY_INTERVAL = 0.2;
const SMALL_HCN = [1, 2, 4, 6];

// ---------- 整数論の小道具 ----------

const divisorCache = new Map();
// 約数の個数
export function divisorCount(n) {
  if (n < 1) return 0;
  const cached = divisorCache.get(n);
  if (cached !== undefined) return cached;
  let count = 1;
  let m = n;
  for (let p = 2; p * p <= m; p++) {
    let e = 0;
    while (m % p === 0) {
      m /= p;
      e++;
    }
    count *= e + 1;
  }
  if (m > 1) count *= 2;
  if (divisorCache.size > 5000) divisorCache.clear();
  divisorCache.set(n, count);
  return count;
}

export function isPrime(n) {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  for (let p = 3; p * p <= n; p += 2) if (n % p === 0) return false;
  return true;
}

export function isPerfect(n) {
  return PERFECT_NUMBERS.includes(n);
}

// 購入数 n までに通過した完全数の数
export function perfectPassed(n) {
  return PERFECT_NUMBERS.filter((p) => p <= n).length;
}

// n 以下で最大の素数（なければ 0）
export function primeAtMost(n) {
  for (let k = Math.floor(n); k >= 2; k--) if (isPrime(k)) return k;
  return 0;
}

// n より大きい最小の素数
export function nextPrime(n) {
  let k = Math.floor(n) + 1;
  while (!isPrime(k)) k++;
  return k;
}

// ---------- 状態 ----------

export function newRun(state) {
  state.count = new Big(state.upgrades?.memory ? MEMORY_START_COUNT : START_COUNT, 0);
  state.tiers = TIERS.map(() => ({ count: ZERO, bought: 0 }));
  if (state.upgrades?.openHands) {
    state.tiers[0] = { count: new Big(START_FINGERS, 0), bought: START_FINGERS };
  }
  // この周で数えた合計（買い物では減らない）。繰り上がりの基準になる
  state.runTotal = state.count;
  state.runTime = 0;
  state.bestRate = -Infinity; // 桁の獲得効率の最高値（log10）
  state.readyTime = null; // この周で繰り上がれるようになった時刻
  return state;
}

export function newGame() {
  const state = {
    version: SAVE_VERSION,
    // 第 2 層（拡張してもリセットされない）
    integers: ZERO,
    integersTotal: ZERO,
    expansions: 0,
    integerUpgrades: {},
    integerLevels: {},
    factory: FACTORY.map(() => ({ count: ZERO, bought: 0 })),
    negEnergy: ZERO,
    autoExpand: true,
    factoryBuyMode: 'one',
    intRepeatBuyMode: 'max',
    repeatBuyMode: 'max',
    seenTabs: {},
    // 第 4 層（実数への拡張でもリセットされない）
    decimals: ZERO,
    decimalsTotal: ZERO,
    reals: 0,
    decUpgrades: {},
    line: [],
    seriesTerms: 0,
    seriesFirstLv: 0,
    irrationals: ZERO,
    irrUpgrades: {},
    rootBest: 0,
    rootRun: false,
    rootPeak: 0,
    proof4: null,
    proofs4: {},
    autoRational: true,
    autoFracUp: true,
    ratRunTime: 0,
    ratReadyAt: null,
    // 第 3 層（有理数の拡張でもリセットされない）
    fractions: ZERO,
    fractionsTotal: ZERO,
    rationals: 0,
    fracUpgrades: {},
    alloc: [1, 1, 1],
    research: { current: null, progress: 0, done: {} },
    proof3: null,
    proofs3: {},
    autoFactory: true,
    autoIntUpgrades: true,
    proof2: null,
    proofs2: {},
    stashedProofs: null,
    autoDigitUpgrades: true,
    // 第 1 層
    digits: ZERO,
    digitsTotal: ZERO,
    carries: 0,
    lastGain: ZERO,
    upgrades: {},
    levels: {},
    proof: null,
    proofs: {},
    auto: true,
    autoMode: 'max',
    autoCarry: true,
    autoCarryMode: 'rate',
    autoCarryAmount: 10,
    autoCarryTime: 60,
    buyMode: 'one',
    playTime: 0,
    lastSaved: Date.now(),
  };
  return newRun(state);
}

// ---------- セーブデータ ----------

export function serialize(state) {
  return JSON.stringify(state);
}

export function deserialize(text) {
  const raw = JSON.parse(text);
  const state = newGame();
  if (!raw || typeof raw !== 'object') return state;
  state.count = Big.from(raw.count);
  state.runTotal = raw.runTotal ? Big.from(raw.runTotal) : state.count;
  state.digits = Big.from(raw.digits);
  state.digitsTotal = Big.from(raw.digitsTotal);
  state.carries = Number(raw.carries) || 0;
  state.lastGain = Big.from(raw.lastGain);
  state.upgrades = {};
  for (const u of UPGRADES) if (raw.upgrades?.[u.id]) state.upgrades[u.id] = true;
  state.proof = PROOFS.some((p) => p.id === raw.proof) ? raw.proof : null;
  state.proofs = {};
  for (const p of PROOFS) if (raw.proofs?.[p.id]) state.proofs[p.id] = true;
  state.levels = {};
  for (const r of REPEATABLES) state.levels[r.id] = Math.max(0, Math.floor(Number(raw.levels?.[r.id]) || 0));
  state.auto = raw.auto !== false;
  state.autoMode = AUTO_MODES.includes(raw.autoMode) ? raw.autoMode : 'max';
  state.autoCarry = raw.autoCarry !== false;
  state.autoCarryMode = AUTO_CARRY_MODES.includes(raw.autoCarryMode) ? raw.autoCarryMode : 'rate';
  state.autoCarryAmount = Number(raw.autoCarryAmount) > 0 ? Number(raw.autoCarryAmount) : 10;
  state.autoCarryTime = Number(raw.autoCarryTime) > 0 ? Number(raw.autoCarryTime) : 60;
  state.buyMode = BUY_MODES.includes(raw.buyMode) ? raw.buyMode : 'one';
  state.playTime = Number(raw.playTime) || 0;
  state.runTime = Number(raw.runTime) || 0;
  state.bestRate = Number.isFinite(raw.bestRate) ? raw.bestRate : -Infinity;
  state.readyTime = Number.isFinite(raw.readyTime) ? raw.readyTime : null;
  state.lastSaved = Number(raw.lastSaved) || Date.now();
  state.integers = Big.from(raw.integers);
  state.integersTotal = Big.from(raw.integersTotal);
  state.expansions = Number(raw.expansions) || 0;
  state.integerUpgrades = {};
  for (const u of INTEGER_UPGRADES) if (raw.integerUpgrades?.[u.id]) state.integerUpgrades[u.id] = true;
  state.integerLevels = {};
  for (const r of INTEGER_REPEATABLES) state.integerLevels[r.id] = Math.max(0, Math.floor(Number(raw.integerLevels?.[r.id]) || 0));
  state.factory = FACTORY.map((_, i) => ({
    count: Big.from(raw.factory?.[i]?.count),
    bought: Number(raw.factory?.[i]?.bought) || 0,
  }));
  state.negEnergy = Big.from(raw.negEnergy);
  state.autoExpand = raw.autoExpand !== false;
  state.factoryBuyMode = raw.factoryBuyMode === 'max' ? 'max' : 'one';
  state.intRepeatBuyMode = raw.intRepeatBuyMode === 'one' ? 'one' : 'max';
  state.repeatBuyMode = raw.repeatBuyMode === 'one' ? 'one' : 'max';
  state.proof2 = PROOFS2.some((p) => p.id === raw.proof2) ? raw.proof2 : null;
  state.proofs2 = {};
  for (const p of PROOFS2) if (raw.proofs2?.[p.id]) state.proofs2[p.id] = true;
  state.stashedProofs = raw.stashedProofs && typeof raw.stashedProofs === 'object' ? { ...raw.stashedProofs } : null;
  state.fractions = Big.from(raw.fractions);
  state.fractionsTotal = Big.from(raw.fractionsTotal);
  state.rationals = Number(raw.rationals) || 0;
  state.fracUpgrades = {};
  for (const u of FRACTION_UPGRADES) if (raw.fracUpgrades?.[u.id]) state.fracUpgrades[u.id] = true;
  state.research = { current: null, progress: 0, done: {} };
  for (const r of RESEARCH) if (raw.research?.done?.[r.id]) state.research.done[r.id] = true;
  if (RESEARCH.some((r) => r.id === raw.research?.current)) {
    state.research.current = raw.research.current;
    state.research.progress = Number(raw.research.progress) || 0;
  }
  state.proof3 = PROOFS3.some((p) => p.id === raw.proof3) ? raw.proof3 : null;
  state.proofs3 = {};
  for (const p of PROOFS3) if (raw.proofs3?.[p.id]) state.proofs3[p.id] = true;
  state.autoFactory = raw.autoFactory !== false;
  state.autoIntUpgrades = raw.autoIntUpgrades !== false;
  state.decimals = Big.from(raw.decimals);
  state.decimalsTotal = Big.from(raw.decimalsTotal);
  state.reals = Number(raw.reals) || 0;
  state.decUpgrades = {};
  for (const u of DECIMAL_UPGRADES) if (raw.decUpgrades?.[u.id]) state.decUpgrades[u.id] = true;
  state.line = Array.isArray(raw.line) ? LINE_SEGMENTS.filter((g) => raw.line.includes(g.id)).map((g) => g.id) : [];
  state.seriesTerms = Math.max(0, Math.floor(Number(raw.seriesTerms) || 0));
  state.seriesFirstLv = Math.max(0, Math.floor(Number(raw.seriesFirstLv) || 0));
  state.irrationals = Big.from(raw.irrationals);
  state.irrUpgrades = {};
  for (const u of IRRATIONAL_UPGRADES) if (raw.irrUpgrades?.[u.id]) state.irrUpgrades[u.id] = true;
  state.rootBest = Number(raw.rootBest) || 0;
  state.rootRun = raw.rootRun === true;
  state.rootPeak = Number(raw.rootPeak) || 0;
  state.proof4 = PROOFS4.some((p) => p.id === raw.proof4) ? raw.proof4 : null;
  state.proofs4 = {};
  for (const p of PROOFS4) if (raw.proofs4?.[p.id]) state.proofs4[p.id] = true;
  state.autoRational = raw.autoRational !== false;
  state.autoFracUp = raw.autoFracUp !== false;
  state.ratRunTime = Number(raw.ratRunTime) || 0;
  state.ratReadyAt = Number.isFinite(raw.ratReadyAt) ? raw.ratReadyAt : null;
  if (raw.layer3Memory && typeof raw.layer3Memory === 'object') {
    state.layer3Memory = {
      fracUpgrades: { ...raw.layer3Memory.fracUpgrades },
      research: { ...raw.layer3Memory.research },
      proofs3: { ...raw.layer3Memory.proofs3 },
      proofs: { ...raw.layer3Memory.proofs },
      proofs2: { ...raw.layer3Memory.proofs2 },
    };
  }
  state.alloc = [1, 1, 1];
  if (Array.isArray(raw.alloc) && raw.alloc.length === 3) state.alloc = raw.alloc.map((x) => Math.max(0, Math.floor(Number(x) || 0)));
  normalizeAlloc(state);
  state.seenTabs = {};
  for (const k of ['digits', 'proofs', 'integers', 'fractions', 'decimals']) if (raw.seenTabs?.[k]) state.seenTabs[k] = true;
  // この記録を入れる前のセーブ：進み具合から出ていたはずのタブを補う
  if (state.expansions > 0) Object.assign(state.seenTabs, { digits: true, proofs: true, integers: true });
  if (Object.keys(state.proofs).length > 0) state.seenTabs.proofs = true;
  state.autoDigitUpgrades = raw.autoDigitUpgrades !== false;
  state.tiers = TIERS.map((_, i) => ({
    count: Big.from(raw.tiers?.[i]?.count),
    bought: Number(raw.tiers?.[i]?.bought) || 0,
  }));
  return state;
}

// ---------- 倍率 ----------

export function has(state, id) {
  return !!state.upgrades[id];
}

// ---------- 証明 ----------

export function proven(state, id) {
  if (inProof3(state, 'noTheorem')) return false;
  return !!state.proofs?.[id];
}

export function provenCount(state) {
  return PROOFS.filter((p) => proven(state, p.id)).length;
}

// 完成している証明の数（「定理なし」の証明中でも数える。強化の解放条件・挑戦の順番に使う）
function completedCount(state) {
  return PROOFS.filter((p) => state.proofs?.[p.id]).length;
}
function completed2Count(state) {
  return PROOFS2.filter((p) => state.proofs2?.[p.id]).length;
}

export function inProof(state, id) {
  return state.proof === id;
}

export function proofsAvailable(state) {
  return has(state, 'logarithm');
}

export function activeProof(state) {
  return PROOFS.find((p) => p.id === state.proof) ?? null;
}

export function proofGoalReached(state) {
  const p = activeProof(state);
  return !!p && state.runTotal.log10() >= p.goal;
}

// 証明は並び順に 1 つずつ開く（前の証明を完成させると次が挑戦できる）
export function proofUnlocked(state, id) {
  const i = PROOFS.findIndex((p) => p.id === id);
  return proofsAvailable(state) && i >= 0 && PROOFS.slice(0, i).every((p) => state.proofs?.[p.id]);
}

// 証明を始める：今の周をリセットして制約付きの周にする（桁はもらえない）
export function startProof(state, id) {
  if (state.proof || state.proofs?.[id] || !proofUnlocked(state, id)) return false;
  state.proof = id;
  newRun(state);
  return true;
}

// 証明をやめる：今の周をリセットして通常に戻る（桁はもらえない）
export function abandonProof(state) {
  if (!state.proof) return false;
  state.proof = null;
  newRun(state);
  return true;
}

// 証明を完成させる：定理を得て、通常の繰り上がりと同じだけ桁ももらう
export function completeProof(state) {
  if (!proofGoalReached(state)) return false;
  state.proofs[state.proof] = true;
  state.proof = null;
  carry(state);
  return true;
}

export function level(state, id) {
  return state.levels?.[id] || 0;
}

export function digitBonusExponent(state) {
  let e = DIGIT_BONUS_EXPONENT;
  if (has(state, 'logarithm')) e = BONUS_EXPONENT_LOG;
  else if (has(state, 'power')) e = BONUS_EXPONENT_POWER;
  else if (has(state, 'weight')) e = BONUS_EXPONENT_WEIGHT;
  if (proven(state, 'forgetDigits')) e += FORGET_DIGITS_BONUS;
  return e;
}

// 累計の桁による「数」の生産ボーナス：(1 + 累計)^指数
export function digitBonus(state) {
  if (inProof(state, 'forgetDigits')) return new Big(1, 0);
  return state.digitsTotal.add(1).pow(digitBonusExponent(state));
}

// 「数」の桁数（10 進）
export function countDigits(state) {
  if (state.count.lt(1)) return 1;
  return Math.floor(state.count.log10()) + 1;
}

export function decimalMult(state) {
  if (!has(state, 'decimal')) return new Big(1, 0);
  return Big.fromLog10(countDigits(state) * Math.log10(DECIMAL_MULT_PER_DIGIT));
}

export function globalMult(state) {
  let mult = digitBonus(state).mul(decimalMult(state));
  if (has(state, 'placeValue')) mult = mult.mul(PLACE_VALUE_MULT);
  mult = mult.mul(Big.fromLog10(negCountLog(state)));
  if (state.fractionsTotal?.gt(0)) mult = mult.mul(state.fractionsTotal.add(1).pow(FRACTION_COUNT_EXPONENT));
  if (state.decimalsTotal?.gt(0)) mult = mult.mul(state.decimalsTotal.add(1).pow(DECIMAL_COUNT_EXPONENT));
  const triple = inProof(state, 'naive') ? 0 : level(state, 'countTriple');
  if (triple > 0) mult = mult.mul(Big.fromLog10(triple * Math.log10(COUNT_TRIPLE_MULT)));
  return mult;
}

export function milestoneFactor(state) {
  return has(state, 'hcn') ? MILESTONE_FACTOR_UPGRADED : MILESTONE_FACTOR;
}

// 購入数 b までに通過した節目（高度合成数）の数
export function milestonesPassed(bought) {
  let k = 0;
  while (k < HCN.length && HCN[k] <= bought) k++;
  return k;
}

export function nextMilestone(bought) {
  return HCN.find((h) => h > bought) ?? null;
}

export function milestoneMult(state, i) {
  if (inProof(state, 'divisorStudy')) return new Big(1, 0);
  return Big.fromLog10(milestonesPassed(state.tiers[i].bought) * Math.log10(milestoneFactor(state)));
}

// 購入数にまつわる整数論ボーナス（約数・素数・完全数）
export function numberTheoryMult(state, i) {
  const b = state.tiers[i].bought;
  let m = 1;
  if (b <= 0) return m;
  if (has(state, 'divisor')) m *= divisorCount(b) ** (proven(state, 'divisorStudy') ? DIVISOR_EXPONENT_PROVEN : DIVISOR_EXPONENT);
  if (has(state, 'prime') && isPrime(b)) m *= proven(state, 'primeTheorem') ? PRIME_MULT_PROVEN : PRIME_MULT;
  if (has(state, 'perfect')) m *= (proven(state, 'perfectQuest') ? PERFECT_MULT_PROVEN : PERFECT_MULT) ** perfectPassed(b);
  return m;
}

// 段 i の倍率。全体倍率（桁・十進法・位取り）は「数」を生む指にだけ掛ける。
// 全段に掛けると連鎖を通じて何乗にも効いてしまい、バランスが崩れるため
export function tierMult(state, i) {
  let mult = milestoneMult(state, i).mul(numberTheoryMult(state, i));
  if (i === 0) {
    mult = mult.mul(globalMult(state));
    if (has(state, 'tenFingers')) mult = mult.mul(TEN_FINGERS_MULT);
  }
  if (i >= FEW_TOOLS_LIMIT && proven(state, 'fewTools')) mult = mult.mul(FEW_TOOLS_REWARD_MULT);
  return mult;
}

// 段 i が毎秒生み出す量（段 0 なら「数」、それ以外は段 i-1）
export function tierProduction(state, i) {
  if (inProof(state, 'primeTheorem') && !isPrime(state.tiers[i].bought)) return ZERO;
  if (inProof(state, 'fewTools') && i >= FEW_TOOLS_LIMIT) return ZERO;
  const p = state.tiers[i].count.mul(tierMult(state, i)).mul(i === 0 ? COUNT_RATE : CHAIN_RATE);
  if (i === 0 && inProof(state, 'perfectQuest')) return p.pow(PERFECT_QUEST_POWER);
  return p;
}

export function countPerSec(state) {
  return tierProduction(state, 0);
}

// ---------- 購入 ----------

export function tierCost(i, bought) {
  const t = TIERS[i];
  return Big.fromLog10(Math.log10(t.baseCost) + bought * Math.log10(t.growth));
}

export function isTierUnlocked(state, i) {
  if (inProof(state, 'fewTools') && i >= FEW_TOOLS_LIMIT) return false;
  return i === 0 || state.tiers[i - 1].bought > 0 || state.tiers[i].bought > 0;
}

// k 個まとめて買うときの合計コスト（等比数列の和）
export function bulkCost(i, bought, k) {
  if (k <= 0) return ZERO;
  const r = TIERS[i].growth;
  const lr = Math.log10(r);
  const kl = k * lr;
  // r^k - 1。k が大きければ -1 は無視できる
  const lnum = kl > 15 ? kl : Math.log10(Math.expm1(kl * Math.LN10));
  return Big.fromLog10(tierCost(i, bought).log10() + lnum - Math.log10(r - 1));
}

// 今の「数」で最大何個買えるか、その合計コスト
export function maxAffordable(state, i) {
  const bought = state.tiers[i].bought;
  const c0 = tierCost(i, bought);
  if (state.count.lt(c0)) return { n: 0, cost: ZERO };
  const r = TIERS[i].growth;
  // 等比数列の和 c0 (r^n - 1) / (r - 1) <= N を n について解く
  const x = state.count.mul(r - 1).div(c0);
  const lx = x.log10();
  const l1 = lx > 15 ? lx : Math.log10(1 + x.toNumber());
  let n = Math.max(1, Math.floor(l1 / Math.log10(r)));
  let cost = bulkCost(i, bought, n);
  while (n > 1 && cost.gt(state.count)) {
    n -= 1;
    cost = bulkCost(i, bought, n);
  }
  if (cost.gt(state.count)) return { n: 0, cost: ZERO };
  return { n, cost };
}

function addBought(state, i, n, cost) {
  state.count = state.count.sub(cost).max(ZERO);
  const tier = state.tiers[i];
  tier.count = tier.count.add(n);
  tier.bought += n;
  return n;
}

export function buyTier(state, i, mode = state.buyMode) {
  if (!isTierUnlocked(state, i)) return 0;
  if (mode === 'max') {
    const { n, cost } = maxAffordable(state, i);
    return n > 0 ? addBought(state, i, n, cost) : 0;
  }
  const cost = tierCost(i, state.tiers[i].bought);
  return state.count.gte(cost) ? addBought(state, i, 1, cost) : 0;
}

// 購入数をちょうど target にする。買えなければ何もしない
function buyUpTo(state, i, target) {
  const bought = state.tiers[i].bought;
  const k = target - bought;
  if (k <= 0) return 0;
  const cost = bulkCost(i, bought, k);
  return state.count.gte(cost) ? addBought(state, i, k, cost) : 0;
}

// 次の節目（高度合成数）までまとめて買う
export function buyToMilestone(state, i) {
  if (!isTierUnlocked(state, i)) return 0;
  const target = nextMilestone(state.tiers[i].bought);
  return target === null ? 0 : buyUpTo(state, i, target);
}

// 次の素数までまとめて買う
export function buyToPrime(state, i) {
  if (!isTierUnlocked(state, i)) return 0;
  return buyUpTo(state, i, nextPrime(state.tiers[i].bought));
}

// 手動購入（購入モードに従う）
export function buyByMode(state, i, mode = state.buyMode) {
  if (mode === 'milestone') return buyToMilestone(state, i);
  if (mode === 'prime') return buyToPrime(state, i);
  return buyTier(state, i, mode);
}

// 買える範囲で、買い止め方に合ういちばん大きい購入数まで買う（自動購入用）
export function buyBest(state, i, mode) {
  if (mode === 'max') return buyTier(state, i, 'max');
  if (!isTierUnlocked(state, i)) return 0;
  const bought = state.tiers[i].bought;
  const { n } = maxAffordable(state, i);
  if (n <= 0) return 0;
  const limit = bought + n;
  let target;
  if (mode === 'milestone') {
    // 用意した高度合成数を超えたら最大まで買う
    // 買い止め先には 12 未満の高度合成数（1, 2, 4, 6）も含める
    target = limit > HCN[HCN.length - 1] ? limit : [...SMALL_HCN, ...HCN].reverse().find((h) => h <= limit) ?? 0;
  } else {
    // 素数（2 以上）に届かないうちは 1 個だけ買って始める
    target = limit >= 2 ? primeAtMost(limit) : limit;
  }
  return target > bought ? buyUpTo(state, i, target) : 0;
}

export function autoBuyAllowed(state, i) {
  if (!state.auto || inProof2(state, 'selfCalc')) return false;
  if (i <= 2) return has(state, 'autoCount');
  return has(state, 'autoCount2');
}

export function hasAnyAuto(state) {
  return has(state, 'autoCount') || has(state, 'autoCount2');
}

function autoBuy(state) {
  // 上の段から順に買えるだけ買う
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (autoBuyAllowed(state, i)) buyBest(state, i, state.autoMode);
  }
}

// ---------- 繰り上がり（第 1 層のリセット） ----------

export function canCarry(state) {
  return state.runTotal.log10() >= CARRY_LOG10;
}

// 繰り上がりで得られる桁の log10（切り捨て前）。届いていなければ -Infinity
// 大きな値を扱うので、すべて log10 で計算する
export function digitsLog(state, l = state.runTotal.log10()) {
  if (l < CARRY_LOG10) return -Infinity;
  const over = l - CARRY_LOG10;
  let lg = DIGIT_POWER * Math.log10(1 + over / DIGIT_STEP);
  if (has(state, 'sexagesimal')) lg += Math.log10(SEXAGESIMAL_MULT);
  if (!inProof(state, 'naive')) lg += level(state, 'digitDouble') * Math.log10(has(state, 'recurrence') ? RECURRENCE_MULT : DIGIT_DOUBLE_MULT);
  if (has(state, 'exponent')) lg += over / (has(state, 'scientific') ? SCIENTIFIC_DIVISOR : EXPONENT_DIVISOR);
  if (has(state, 'googol')) lg += provenCount(state) * GOOGOL_LOG_PER_PROOF;
  lg += negDigitLog(state);
  if (has(state, 'arrow') && lg > 0) lg *= ARROW_POWER;
  if (lg > 0) {
    if (hasFrac(state, 'fracDigits1')) lg *= FRAC_DIGITS1_POWER;
    if (hasFrac(state, 'fracDigits2')) lg *= FRAC_DIGITS2_POWER;
  }
  if (inProof2(state, 'halfDigits') && lg > 0) lg *= HALF_DIGITS_POWER;
  return lg;
}

// 切り捨て前の獲得量（効率の判定用）
export function digitsContinuous(state) {
  return Big.fromLog10(digitsLog(state));
}

export function digitsOnCarry(state) {
  return Big.fromLog10(digitsLog(state)).floor();
}

// 次の +1 桁に必要な「この周で数えた合計」。獲得量が大きくて意味がなければ null
export function nextDigitAt(state) {
  const l = state.runTotal.log10();
  const lg = digitsLog(state, l);
  if (lg > 9) return null;
  const target = Math.log10(Math.floor(10 ** lg) + 1);
  // digitsLog は L について単調増加なので二分探索
  let lo = Math.max(l, CARRY_LOG10);
  let hi = lo + 1;
  while (digitsLog(state, hi) < target) hi += hi - CARRY_LOG10 + 1;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (digitsLog(state, mid) >= target) hi = mid;
    else lo = mid;
  }
  return Big.fromLog10(hi);
}

export function carry(state) {
  if (state.proof) return ZERO; // 証明中は completeProof か abandonProof で抜ける
  const gain = digitsOnCarry(state);
  if (gain.isZero()) return ZERO;
  state.digits = state.digits.add(gain);
  state.digitsTotal = state.digitsTotal.add(gain);
  state.carries += 1;
  state.lastGain = gain;
  newRun(state);
  return gain;
}

export function autoCarryAvailable(state) {
  return has(state, 'autoCarry');
}

// 1 秒あたりの桁の獲得効率の log10（今繰り上がった場合）。切り捨て前の値で比べる
export function carryRateLog(state) {
  if (state.runTime <= 0) return -Infinity;
  return digitsLog(state) - Math.log10(state.runTime);
}

// 効率が今回の最高値の 90% を下回ったら自動で繰り上がる
const AUTO_CARRY_RATE_DROP = 0.9;
// 効率モードの安全装置：効率が上がり続けても、繰り上がれるようになってから
// その時間の 2 倍（最低 60 秒）たったら繰り上がる
const AUTO_CARRY_RATE_GUARD_FACTOR = 2;
const AUTO_CARRY_RATE_GUARD_MIN = 60;

export function autoCarryGuardTime(state) {
  if (state.readyTime === null) return null;
  return state.readyTime + Math.max(state.readyTime * AUTO_CARRY_RATE_GUARD_FACTOR, AUTO_CARRY_RATE_GUARD_MIN);
}

function shouldAutoCarry(state) {
  if (!canCarry(state)) return false;
  if (state.readyTime === null) state.readyTime = state.runTime;
  if (!autoCarryAvailable(state) || !state.autoCarry || state.proof || inProof2(state, 'selfCalc')) return false;
  if (state.autoCarryMode === 'time') return state.runTime >= state.autoCarryTime;
  if (state.autoCarryMode === 'amount') {
    // 得られる桁 ≥ 所持している桁 × 指定の倍率（所持が 1 未満なら 1 として扱う）
    return digitsLog(state) >= Math.max(0, state.digits.log10()) + Math.log10(state.autoCarryAmount);
  }
  const rate = carryRateLog(state);
  if (rate > state.bestRate) state.bestRate = rate;
  if (rate < state.bestRate + Math.log10(AUTO_CARRY_RATE_DROP)) return true;
  return state.runTime >= autoCarryGuardTime(state);
}

// ---------- 時間経過 ----------

// 戻り値：この間に自動で繰り上がった回数
export function tick(state, dt) {
  const prods = TIERS.map((_, i) => tierProduction(state, i));
  const gained = prods[0].mul(dt);
  state.count = state.count.add(gained);
  state.runTotal = state.runTotal.add(gained);
  for (let i = 1; i < TIERS.length; i++) {
    if (prods[i].isZero()) continue;
    state.tiers[i - 1].count = state.tiers[i - 1].count.add(prods[i].mul(dt));
  }
  tickFactory(state, dt);
  tickResearch(state, dt);
  tickLayer4(state, dt);
  state.playTime += dt;
  state.runTime += dt;
  // 自動購入は 0.2 秒ごと（素数探しなどの計算を毎フレームしないため）
  state.autoBuyTimer = (state.autoBuyTimer || 0) + dt;
  if (state.autoBuyTimer >= AUTO_BUY_INTERVAL) {
    state.autoBuyTimer = 0;
    autoBuy(state);
    autoBuyDigitUpgrades(state);
    autoBuyFactory(state);
    autoBuyFractions(state);
    if (proof4GoalReached(state)) {
      // 実数の証明は目標に届いたら自動で完成させる
      state.lastProof4 = state.proof4;
      state.lastRealGain = completeProof4(state);
      return 0;
    }
    if (autoRationalReady(state)) {
      state.lastRationalGain = rationalExpand(state);
      state.lastProof3 = null;
      state.lastAutoRational = true;
      return 0;
    }
    if (proof3GoalReached(state) && !state.proof && !state.proof2) {
      // 有理数の証明は目標に届いたら自動で完成させる
      state.lastProof3 = state.proof3;
      state.lastRationalGain = completeProof3(state);
      return 0;
    }
    if (proof2GoalReached(state) && !state.proof) {
      // 整数の証明は目標に届いたら自動で完成させる
      state.lastExpandGain = completeProof2(state);
      return 0;
    }
    if (hasInt(state, 'autoExpand') && state.autoExpand && canExpand(state) && !state.proof && !state.proof2) {
      state.lastExpandGain = expand(state);
      return 0;
    }
  }
  if (shouldAutoCarry(state)) {
    carry(state);
    return 1;
  }
  return 0;
}

// まとまった時間をまとめて進める（オフライン進行用）
export function advance(state, seconds, maxSteps = 2000) {
  if (seconds <= 0) return 0;
  const steps = Math.min(maxSteps, Math.max(1, Math.ceil(seconds / 0.05)));
  const dt = seconds / steps;
  let carries = 0;
  for (let s = 0; s < steps; s++) carries += tick(state, dt);
  return carries;
}

// ---------- 第 2 層への拡張 ----------

export function canExpand(state) {
  return state.digits.gte(EXPAND_DIGITS);
}

// ---------- 桁の強化 ----------

export function upgradeState(state, u) {
  if (has(state, u.id)) return 'owned';
  if (!u.requires.every((id) => has(state, id))) return 'locked';
  if (u.proofs && completedCount(state) < u.proofs) return 'locked';
  if (state.digits.gte(u.cost)) return 'affordable';
  return 'expensive';
}

export function buyUpgrade(state, id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || upgradeState(state, u) !== 'affordable') return false;
  state.digits = state.digits.sub(u.cost).max(ZERO);
  state.upgrades[id] = true;
  return true;
}

// ---------- 繰り返し買える強化 ----------

export function repeatableGrowth(state, r) {
  return proven(state, 'naive') ? NAIVE_GROWTH[r.id] ?? r.growth : r.growth;
}

// 値段は状態（グーゴル・限界の突破・素朴な計算の定理など）で変わるので、表示でも必ず state を渡す
export function repeatableCost(r, lv, state) {
  const growth = state ? repeatableGrowth(state, r) : r.growth;
  let cap = state && has(state, 'googol') ? REPEATABLE_SOFTCAP_LEVEL_GOOGOL : REPEATABLE_SOFTCAP_LEVEL;
  if (state && hasInt(state, 'softcapShift')) cap += SOFTCAP_SHIFT;
  const over = Math.max(0, lv - cap);
  return Big.fromLog10(Math.log10(r.baseCost) + lv * Math.log10(growth) + over * over * REPEATABLE_SOFTCAP_STEEPNESS);
}

export function repeatableState(state, r) {
  if (!r.requires.every((id) => has(state, id)) || inProof2(state, 'noRepeat')) return 'locked';
  return state.digits.gte(repeatableCost(r, level(state, r.id), state)) ? 'affordable' : 'expensive';
}

export function buyRepeatable(state, id) {
  const r = REPEATABLES.find((x) => x.id === id);
  if (!r || repeatableState(state, r) !== 'affordable') return false;
  state.digits = state.digits.sub(repeatableCost(r, level(state, id), state)).max(ZERO);
  state.levels[id] = level(state, id) + 1;
  return true;
}

// 繰り返し強化をまとめて買うときの数と合計の値段（値段は段ごとに変わるので 1 段ずつ足す）
export function repeatableMax(state, id) {
  const r = REPEATABLES.find((x) => x.id === id);
  if (!r || repeatableState(state, r) === 'locked') return { n: 0, cost: ZERO };
  let lv = level(state, id);
  let total = ZERO;
  let n = 0;
  for (; n < 100000; n++) {
    const next = total.add(repeatableCost(r, lv, state));
    if (next.gt(state.digits)) break;
    total = next;
    lv++;
  }
  return { n, cost: n > 0 ? total : repeatableCost(r, lv, state) };
}

export function buyRepeatableMax(state, id) {
  const { n, cost } = repeatableMax(state, id);
  if (n <= 0) return 0;
  state.digits = state.digits.sub(cost).max(ZERO);
  state.levels[id] = level(state, id) + n;
  return n;
}

// ================= 第 2 層：整数 =================

export function hasInt(state, id) {
  return !!state.integerUpgrades?.[id];
}

// 第 1 層の進行をリセットする（拡張時）。証明は「定理の記憶」があれば残る
export function resetLayer1(state) {
  state.digits = ZERO;
  state.digitsTotal = ZERO;
  state.lastGain = ZERO;
  state.upgrades = {};
  if (hasInt(state, 'startBasics') && !inProof2(state, 'blankSlate')) {
    for (const id of BASIC_UPGRADES) state.upgrades[id] = true;
    if (proven2(state, 'blankSlate')) for (const id of BLANK_SLATE_EXTRA_UPGRADES) state.upgrades[id] = true;
  }
  state.levels = {};
  if (!hasInt(state, 'keepProofs') || inProof2(state, 'blankSlate')) state.proofs = {};
  state.proof = null;
  newRun(state);
}

export function expandGain(state) {
  if (!canExpand(state)) return ZERO;
  let lg = Math.max(0, (state.digits.log10() - EXPAND_LOG10) / EXPAND_GAIN_DIVISOR) + allocLog(state, 0)
    + expandNegExponent(state) * negEffectLog(state) + lineBonus(state, 'intLog');
  let g = Big.fromLog10(lg).floor().max(EXPAND_MIN_GAIN);
  if (hasInt(state, 'expandBoost')) g = g.mul(EXPAND_BOOST_MULT);
  if (proven2(state, 'selfCalc')) g = g.mul(SELF_CALC_REWARD);
  return g;
}

// 拡張で得られる整数に掛かる、負のエネルギーの指数（強化で上がる）
export function expandNegExponent(state) {
  let e = EXPAND_NEG_EXPONENT;
  for (const u of INTEGER_UPGRADES) if (u.negExponent && hasInt(state, u.id)) e = Math.max(e, u.negExponent);
  return e;
}

export function expand(state) {
  if (state.proof || state.proof2) return ZERO;
  const gain = expandGain(state);
  if (gain.isZero()) return ZERO;
  state.integers = state.integers.add(gain);
  state.integersTotal = state.integersTotal.add(gain);
  state.expansions += 1;
  resetLayer1(state);
  return gain;
}

export function layer2Visible(state) {
  return state.expansions > 0 || canExpand(state);
}

export function canReachLayer3(state) {
  return state.integers.gte(LAYER3_INTEGERS) && proven2Count(state) >= PROOFS2.length;
}

// ---------- 整数の証明（第 2 層の証明） ----------

export function proven2(state, id) {
  if (inProof3(state, 'noTheorem')) return false;
  return !!state.proofs2?.[id];
}

export function proven2Count(state) {
  return PROOFS2.filter((p) => proven2(state, p.id)).length;
}

export function inProof2(state, id) {
  return state.proof2 === id;
}

export function activeProof2(state) {
  return PROOFS2.find((p) => p.id === state.proof2) ?? null;
}

// 整数タブが開いたら、4 つとも挑戦できる
export function proofs2Available(state) {
  return state.expansions > 0;
}

export function proof2GoalReached(state) {
  const p = activeProof2(state);
  return !!p && state.digits.log10() >= p.goal;
}

// 白紙からの間は第 1 層の証明をよけておき、終わったら戻す
function restoreStashedProofs(state) {
  if (!state.stashedProofs) return;
  for (const [id, v] of Object.entries(state.stashedProofs)) if (v) state.proofs[id] = true;
  state.stashedProofs = null;
}

// 整数の証明を始める：第 1 層をリセットして制約付きで遊び直す（整数はもらえない）
export function startProof2(state, id) {
  if (!proofs2Available(state) || state.proof2 || state.proof || state.proofs2?.[id]) return false;
  if (!PROOFS2.some((p) => p.id === id)) return false;
  state.proof2 = id;
  if (id === 'blankSlate') state.stashedProofs = { ...state.proofs };
  resetLayer1(state);
  return true;
}

export function abandonProof2(state) {
  if (!state.proof2) return false;
  const wasBlank = state.proof2 === 'blankSlate';
  state.proof2 = null;
  resetLayer1(state);
  if (wasBlank) restoreStashedProofs(state);
  return true;
}

// 整数の証明を完成させる：定理を得て、通常の拡張と同じだけ整数ももらう
export function completeProof2(state) {
  if (!proof2GoalReached(state) || state.proof) return ZERO;
  const id = state.proof2;
  state.proofs2[id] = true;
  state.proof2 = null;
  const gain = expand(state);
  if (id === 'blankSlate') restoreStashedProofs(state);
  return gain;
}

// ---------- 負の数の工場 ----------

export function factoryCost(i, bought) {
  const f = FACTORY[i];
  return Big.fromLog10(Math.log10(f.baseCost) + bought * Math.log10(f.growth));
}

export function factoryUnlocked(state, i) {
  if (inProof3(state, 'shortFactory') && i >= SHORT_FACTORY_LIMIT) return false;
  return i === 0 || state.factory[i - 1].bought > 0 || state.factory[i].bought > 0;
}

export function buyFactory(state, i) {
  if (!factoryUnlocked(state, i)) return false;
  const f = state.factory[i];
  const cost = factoryCost(i, f.bought);
  if (state.integers.lt(cost)) return false;
  state.integers = state.integers.sub(cost).max(ZERO);
  f.count = f.count.add(1);
  f.bought += 1;
  return true;
}

// 工場の段 i を、今の整数で買えるだけ買う。戻り値は買った数
export function buyFactoryMax(state, i) {
  if (!factoryUnlocked(state, i)) return 0;
  const f = state.factory[i];
  const g = FACTORY[i].growth;
  const c0 = factoryCost(i, f.bought);
  if (state.integers.lt(c0)) return 0;
  // 等比数列の和 c0 (g^n - 1) / (g - 1) <= 所持 を n について解く
  const x = state.integers.mul(g - 1).div(c0);
  const lx = x.log10();
  let n = Math.max(1, Math.floor((lx > 15 ? lx : Math.log10(1 + x.toNumber())) / Math.log10(g)));
  const total = (k) => Big.fromLog10(c0.log10() + (k * Math.log10(g) > 15 ? k * Math.log10(g) : Math.log10(Math.expm1(k * Math.log10(g) * Math.LN10))) - Math.log10(g - 1));
  while (n > 1 && total(n).gt(state.integers)) n -= 1;
  const cost = total(n);
  if (cost.gt(state.integers)) return 0;
  state.integers = state.integers.sub(cost).max(ZERO);
  f.count = f.count.add(n);
  f.bought += n;
  return n;
}

export function factoryMult(state) {
  let m = Big.fromLog10(intLevel(state, 'factoryDouble') * Math.log10(FACTORY_DOUBLE_MULT));
  if (hasInt(state, 'factoryBoost')) m = m.mul(FACTORY_BOOST_MULT);
  if (proven2(state, 'noRepeat')) m = m.mul(NO_REPEAT_REWARD);
  return m;
}

// 工場の段 i が毎秒生み出す量（段 0 は負のエネルギー、それ以外は段 i-1）。
// 工場の倍率（負の倍化など）は、負のエネルギーを生む段 0 にだけ掛ける。
// 全段に掛けると連鎖を通じて何重にも効き、暴走するため
export function factoryProduction(state, i) {
  if (inProof3(state, 'shortFactory') && i >= SHORT_FACTORY_LIMIT) return ZERO;
  if (i === 0) return state.factory[0].count.mul(FACTORY_ENERGY_RATE).mul(factoryMult(state));
  return state.factory[i].count.mul(FACTORY_CHAIN_RATE);
}

// ---------- 整数の繰り返し強化 ----------

export function intLevel(state, id) {
  return state.integerLevels?.[id] || 0;
}

export function integerRepeatableCost(r, lv) {
  return Big.fromLog10(Math.log10(r.baseCost) + lv * Math.log10(r.growth));
}

export function buyIntegerRepeatable(state, id) {
  const r = INTEGER_REPEATABLES.find((x) => x.id === id);
  if (!r) return false;
  const cost = integerRepeatableCost(r, intLevel(state, id));
  if (state.integers.lt(cost)) return false;
  state.integers = state.integers.sub(cost).max(ZERO);
  state.integerLevels[id] = intLevel(state, id) + 1;
  return true;
}

// 整数の繰り返し強化をまとめて買うときの数と合計の値段（等比数列の和）
export function integerRepeatableMax(state, id) {
  const r = INTEGER_REPEATABLES.find((x) => x.id === id);
  if (!r) return { n: 0, cost: ZERO };
  const g = r.growth;
  const lg = Math.log10(g);
  const c0 = integerRepeatableCost(r, intLevel(state, id));
  if (state.integers.lt(c0)) return { n: 0, cost: c0 };
  const total = (k) => {
    const kl = k * lg;
    const geo = kl > 15 ? kl : Math.log10(Math.expm1(kl * Math.LN10));
    return Big.fromLog10(c0.log10() + geo - Math.log10(g - 1));
  };
  const l = state.integers.log10() + Math.log10(g - 1) - c0.log10();
  let n = Math.max(1, Math.floor((l > 15 ? l : Math.log10(1 + 10 ** l)) / lg));
  while (n > 1 && total(n).gt(state.integers)) n--;
  return { n, cost: total(n) };
}

export function buyIntegerRepeatableMax(state, id) {
  const { n, cost } = integerRepeatableMax(state, id);
  if (n <= 0 || state.integers.lt(cost)) return 0;
  state.integers = state.integers.sub(cost).max(ZERO);
  state.integerLevels[id] = intLevel(state, id) + n;
  return n;
}

export function negEnergy(state) {
  return state.negEnergy;
}

function tickFactory(state, dt) {
  const prods = FACTORY.map((_, i) => factoryProduction(state, i));
  if (!prods[0].isZero()) state.negEnergy = state.negEnergy.add(prods[0].mul(dt));
  for (let i = 1; i < FACTORY.length; i++) {
    if (prods[i].isZero()) continue;
    state.factory[i - 1].count = state.factory[i - 1].count.add(prods[i].mul(dt));
  }
}

// 負のエネルギーの効き目（log10）。ソフトキャップを超えた分は伸びが鈍る
export function negEffectLog(state) {
  // 第 3 層のボーナス（分数の累計・負の分数・第 2 層への配分）は、負のエネルギーの桁数に足してからソフトキャップを掛ける
  const x = negEnergy(state).add(1).log10() + layer3NegBonusLog(state);
  const cap = hasFrac(state, 'softcapUp') ? SOFTCAP_UP_START : NEG_SOFTCAP;
  if (x <= cap) return x;
  const slope = proven2(state, 'halfDigits') ? HALF_DIGITS_SOFTCAP_SLOPE : NEG_SOFTCAP_SLOPE;
  return cap + (x - cap) * slope;
}

// 負のエネルギーによる倍率（log10）
export function negCountLog(state) {
  return NEG_COUNT_EXPONENT * negEffectLog(state);
}

export function negDigitLog(state) {
  return NEG_DIGIT_EXPONENT * negEffectLog(state);
}

// ---------- 整数の強化 ----------

export function integerUpgradeState(state, u) {
  if (hasInt(state, u.id)) return 'owned';
  if (u.proofs2 && completed2Count(state) < u.proofs2) return 'locked';
  return state.integers.gte(u.cost) ? 'affordable' : 'expensive';
}

export function buyIntegerUpgrade(state, id) {
  const u = INTEGER_UPGRADES.find((x) => x.id === id);
  if (!u || integerUpgradeState(state, u) !== 'affordable') return false;
  state.integers = state.integers.sub(u.cost).max(ZERO);
  state.integerUpgrades[id] = true;
  return true;
}

// 自動の公理：桁の強化と繰り返し強化を安い順に買う
export function autoBuyDigitUpgrades(state, maxBuys = 50) {
  if (!hasInt(state, 'autoDigitUpgrades') || !state.autoDigitUpgrades || inProof2(state, 'selfCalc')) return 0;
  let n = 0;
  while (n < maxBuys) {
    let best = null;
    for (const u of UPGRADES) {
      if (upgradeState(state, u) !== 'affordable') continue;
      const c = Big.from(u.cost);
      if (!best || c.lt(best.cost)) best = { cost: c, buy: () => buyUpgrade(state, u.id) };
    }
    for (const r of REPEATABLES) {
      if (repeatableState(state, r) !== 'affordable') continue;
      const c = repeatableCost(r, level(state, r.id), state);
      if (!best || c.lt(best.cost)) best = { cost: c, buy: () => buyRepeatable(state, r.id) };
    }
    if (!best) break;
    best.buy();
    n++;
  }
  return n;
}

// ================= 第 3 層：有理数 =================

export function hasFrac(state, id) {
  return !!state.fracUpgrades?.[id];
}

export function proven3(state, id) {
  return !!state.proofs3?.[id];
}

export function proven3Count(state) {
  return PROOFS3.filter((p) => proven3(state, p.id)).length;
}

export function inProof3(state, id) {
  return state.proof3 === id;
}

export function activeProof3(state) {
  return PROOFS3.find((p) => p.id === state.proof3) ?? null;
}

// ---------- 比の配分 ----------

// 分母（割り振れるポイントの合計）
export function denominator(state) {
  let d = ALLOC_BASE;
  for (const id of ['denom1', 'denom2', 'denom3']) if (hasFrac(state, id)) d += 1;
  if (researched(state, 'basics')) d += 1;
  if (researched(state, 'irreducible')) d += 1;
  if (researched(state, 'dense')) d += 2;
  if (proven3(state, 'evenRatio')) d += 1;
  if (proven3(state, 'noTheorem')) d += 1;
  return d;
}

// 配分の合計を分母に合わせる（増えた分母は第 3 層に足し、減ったら後ろから削る）
export function normalizeAlloc(state) {
  const d = denominator(state);
  let sum = state.alloc.reduce((a, b) => a + b, 0);
  // 「偏りのない比」の証明中は、均等が崩れないよう一番少ないところに足す
  const even = inProof3(state, 'evenRatio');
  while (sum < d) {
    const i = even ? state.alloc.indexOf(Math.min(...state.alloc)) : 2;
    state.alloc[i] += 1;
    sum += 1;
  }
  for (let i = 2; i >= 0 && sum > d; i--) {
    const take = Math.min(state.alloc[i], sum - d);
    state.alloc[i] -= take;
    sum -= take;
  }
}

export function isEvenAlloc(alloc) {
  return Math.max(...alloc) - Math.min(...alloc) <= 1;
}

export function evenAlloc(d) {
  const base = Math.floor(d / 3);
  const a = [base, base, base];
  for (let i = 0; i < d - base * 3; i++) a[i] += 1;
  return a;
}

// 割り振り先 i の効き目の倍率
function allocCoefMult(state, i) {
  let m = researched(state, 'ratio') ? RATIO_RESEARCH_MULT : 1;
  if (i === 0 && researched(state, 'common')) m *= COMMON_MULT;
  if (i === 1 && researched(state, 'continued')) m *= CONTINUED_MULT;
  if (i === 1 && proven3(state, 'shortFactory')) m *= SHORT_FACTORY_REWARD;
  return m;
}

// 割り振り先 i の効果（log10）。p 点に対して coef × p^ALLOC_POWER
export function allocLog(state, i) {
  if (!state.rationals || inProof4(state, 'noAlloc')) return 0;
  const p = state.alloc?.[i] || 0;
  if (p <= 0) return 0;
  return ALLOC_TARGETS[i].coef * allocCoefMult(state, i) * p ** ALLOC_POWER;
}

export function canChangeAlloc(state) {
  return state.rationals > 0 && !inProof3(state, 'evenRatio');
}

// 配分を変える（respec）。変えると第 3 層の今の周がやり直しになる（分数はもらえない）
export function setAlloc(state, alloc) {
  if (!canChangeAlloc(state)) return false;
  const d = denominator(state);
  const a = alloc.map((x) => Math.max(0, Math.floor(x)));
  if (a.length !== 3 || a.reduce((x, y) => x + y, 0) !== d) return false;
  if (a.every((x, i) => x === state.alloc[i])) return false;
  state.alloc = a;
  resetLayer2(state);
  return true;
}

// 第 2 層への配分・分数の累計・負の分数による、負のエネルギーの効き目のボーナス（log10）
function layer3NegBonusLog(state) {
  let b = allocLog(state, 1);
  if (state.fractionsTotal?.gt(0)) b += FRACTION_NEG_BONUS * state.fractionsTotal.add(1).log10();
  if (hasFrac(state, 'fracNeg1')) b += FRAC_NEG1_BONUS;
  b += lineBonus(state, 'negLog');
  return b;
}

// ---------- 有理数の拡張（第 3 層のリセット） ----------

export function canRationalExpand(state) {
  if (state.proof || state.proof2 || state.proof3) return false;
  if (!state.integers.gte(Big.fromLog10(RATIONAL_LOG10))) return false;
  // 1 回目だけ、整数の証明 4 つが必要
  return state.rationals > 0 || proven2Count(state) >= PROOFS2.length;
}

export function fractionGain(state, force = false) {
  if (!force && !canRationalExpand(state)) return ZERO;
  // 整数の桁数が 1e300 を超えた分に対して多項式で増え、累計の分数に比例して増える
  const over = Math.max(0, state.integers.log10() - RATIONAL_LOG10);
  let lg = fractionPower(state) * Math.log10(1 + over / FRACTION_GAIN_STEP);
  lg += fractionSelfExponent(state) * state.fractionsTotal.add(1).log10();
  if (state.rootRun && lg > 0) lg *= rootPower(state);
  return Big.fromLog10(lg).floor().max(1);
}

// 累計の分数の効き目（指数）。有理数の拡張を重ねるほど強くなる
export function fractionSelfExponent(state) {
  if (inProof4(state, 'noSelf')) return FRACTION_SELF_BASE;
  let bonus = lineBonus(state, 'fracSelf');
  if (hasDec(state, 'decFracSelf')) bonus += DEC_FRAC_SELF;
  return Math.min(1, FRACTION_SELF_BASE + FRACTION_SELF_PER_RUN * state.rationals + bonus);
}

// 得られる分数の指数
export function fractionPower(state) {
  let p = FRACTION_GAIN_POWER + allocLog(state, 2);
  if (hasFrac(state, 'fracGain1')) p += FRAC_GAIN1_POWER;
  if (hasFrac(state, 'fracGain2')) p += FRAC_GAIN2_POWER;
  if (researched(state, 'reduce')) p += REDUCE_POWER;
  if (researched(state, 'repeating')) p += REPEATING_POWER;
  if (proven3(state, 'noTheorem')) p += NO_THEOREM_POWER;
  p += lineBonus(state, 'fracPow');
  if (hasDec(state, 'decFracPow')) p += DEC_FRAC_POW;
  if (hasIrr(state, 'irrFracPow')) p += IRR_FRAC_POW;
  return p;
}

// 第 2 層（と第 1 層）の進行をリセットする。第 3 層の今の周のやり直し
export function resetLayer2(state) {
  state.ratRunTime = 0;
  state.ratReadyAt = null;
  const keptProofs = hasFrac(state, 'keepTheorems') ? { ...state.proofs } : {};
  state.integers = hasFrac(state, 'startIntegers') ? new Big(START_INTEGERS, 0) : ZERO;
  state.integersTotal = state.integers;
  state.expansions = 0;
  state.integerUpgrades = {};
  if (hasFrac(state, 'keepAuto')) for (const id of KEEP_AUTO_INT_UPGRADES) state.integerUpgrades[id] = true;
  if (hasFrac(state, 'keepTheorems')) state.integerUpgrades.keepProofs = true;
  state.integerLevels = {};
  state.factory = state.factory.map(() => ({ count: ZERO, bought: 0 }));
  state.negEnergy = ZERO;
  if (!hasFrac(state, 'keepProofs2')) state.proofs2 = {};
  state.proof2 = null;
  state.stashedProofs = null;
  state.proof = null;
  resetLayer1(state);
  state.proofs = keptProofs;
}

export function rationalExpand(state) {
  const gain = fractionGain(state);
  if (gain.isZero()) return ZERO;
  state.fractions = state.fractions.add(gain);
  state.fractionsTotal = state.fractionsTotal.add(gain);
  state.rationals += 1;
  resetLayer2(state);
  return gain;
}

export function layer3Visible(state) {
  return state.rationals > 0 || canRationalExpand(state);
}

export function canReachLayer4(state) {
  return state.fractions.gte(LAYER4_FRACTIONS) && proven3Count(state) >= PROOFS3.length;
}

// ---------- 分数の強化 ----------

export function fracUpgradeState(state, u) {
  if (hasFrac(state, u.id)) return 'owned';
  if (!u.requires.every((id) => hasFrac(state, id))) return 'locked';
  return state.fractions.gte(u.cost) ? 'affordable' : 'expensive';
}

export function buyFracUpgrade(state, id) {
  const u = FRACTION_UPGRADES.find((x) => x.id === id);
  if (!u || fracUpgradeState(state, u) !== 'affordable') return false;
  state.fractions = state.fractions.sub(u.cost).max(ZERO);
  state.fracUpgrades[id] = true;
  normalizeAlloc(state);
  applyFracKeeps(state, id);
  return true;
}

// 継承の強化は、買った時点の周にもすぐ効かせる（次の有理数の拡張を待たない）
function applyFracKeeps(state, id) {
  if (id === 'keepAuto') {
    for (const k of KEEP_AUTO_INT_UPGRADES) state.integerUpgrades[k] = true;
    if (!state.proof2) for (const k of BASIC_UPGRADES) state.upgrades[k] = true;
  }
  if (id === 'keepTheorems') {
    state.integerUpgrades.keepProofs = true;
    // 第 4 層のリセットで失った第 1 層の証明を戻す
    if (state.layer3Memory?.proofs) for (const k of Object.keys(state.layer3Memory.proofs)) state.proofs[k] = true;
  }
  if (id === 'keepProofs2' && state.layer3Memory?.proofs2) {
    for (const k of Object.keys(state.layer3Memory.proofs2)) state.proofs2[k] = true;
  }
  if (id === 'startIntegers' && state.integers.lt(START_INTEGERS)) {
    const add = new Big(START_INTEGERS, 0).sub(state.integers);
    state.integers = state.integers.add(add);
    state.integersTotal = state.integersTotal.add(add);
  }
}

// 工場の自動化：工場（上の段から）を買えるだけ買う
// 整数の強化の自動化：整数の強化を安い順に買い、繰り返し強化をまとめて買う
function autoBuyFactory(state) {
  if (hasFrac(state, 'autoIntUpgrades') && state.autoIntUpgrades) {
    for (;;) {
      let best = null;
      for (const u of INTEGER_UPGRADES) {
        if (integerUpgradeState(state, u) !== 'affordable') continue;
        if (!best || Big.from(u.cost).lt(best.cost)) best = u;
      }
      if (!best || !buyIntegerUpgrade(state, best.id)) break;
    }
    for (const r of INTEGER_REPEATABLES) buyIntegerRepeatableMax(state, r.id);
  }
  if (hasFrac(state, 'autoFactory') && state.autoFactory) {
    for (let i = FACTORY.length - 1; i >= 0; i--) buyFactoryMax(state, i);
  }
}

// ---------- 研究 ----------

export function researchState(state, r) {
  if (state.research.done[r.id]) return 'done';
  if (r.proof3 && !proven3(state, r.proof3)) return 'locked';
  if (state.research.current === r.id) return 'running';
  if (state.research.current) return 'busy';
  return state.fractions.gte(r.cost) ? 'affordable' : 'expensive';
}

export function startResearch(state, id) {
  const r = RESEARCH.find((x) => x.id === id);
  if (!r || researchState(state, r) !== 'affordable') return false;
  state.fractions = state.fractions.sub(r.cost).max(ZERO);
  state.research.current = id;
  state.research.progress = 0;
  return true;
}

export function researchRemaining(state) {
  const r = RESEARCH.find((x) => x.id === state.research.current);
  if (!r) return 0;
  return Math.max(0, r.hours * 3600 - state.research.progress);
}

function tickResearch(state, dt) {
  const id = state.research?.current;
  if (!id) return;
  state.research.progress += dt;
  const r = RESEARCH.find((x) => x.id === id);
  if (state.research.progress >= r.hours * 3600) {
    state.research.done[id] = true;
    state.research.current = null;
    state.research.progress = 0;
    state.lastResearchDone = id;
    normalizeAlloc(state);
  }
}

// ---------- 有理数の証明 ----------

export function proofs3Available(state) {
  return state.rationals > 0;
}

export function proof3GoalReached(state) {
  const p = activeProof3(state);
  return !!p && state.integers.log10() >= p.goal;
}

// 有理数の証明を始める：第 3 層の今の周をやり直して、制約付きで第 1・2 層を遊び直す
export function startProof3(state, id) {
  if (!proofs3Available(state) || state.proof3 || state.proof2 || state.proof || proven3(state, id)) return false;
  if (!PROOFS3.some((p) => p.id === id)) return false;
  state.proof3 = id;
  // 偏りのない比：今の配分がすでに均等（差は 1 まで）ならそのまま使い、そうでなければ均等に直す
  if (id === 'evenRatio' && !isEvenAlloc(state.alloc)) state.alloc = evenAlloc(denominator(state));
  resetLayer2(state);
  return true;
}

export function abandonProof3(state) {
  if (!state.proof3) return false;
  state.proof3 = null;
  resetLayer2(state);
  return true;
}

// 有理数の証明を完成させる：定理を得て、通常の有理数の拡張と同じだけ分数ももらう
export function completeProof3(state) {
  if (!proof3GoalReached(state)) return ZERO;
  state.proofs3[state.proof3] = true;
  state.proof3 = null;
  const gain = fractionGain(state, true);
  state.fractions = state.fractions.add(gain);
  state.fractionsTotal = state.fractionsTotal.add(gain);
  state.rationals += 1;
  normalizeAlloc(state);
  resetLayer2(state);
  return gain;
}

// ================= 第 4 層：実数 =================

export function hasDec(state, id) {
  return !!state.decUpgrades?.[id];
}

export function hasIrr(state, id) {
  return !!state.irrUpgrades?.[id];
}

export function proven4(state, id) {
  return !!state.proofs4?.[id];
}

export function proven4Count(state) {
  return PROOFS4.filter((p) => proven4(state, p.id)).length;
}

export function inProof4(state, id) {
  return state.proof4 === id;
}

export function activeProof4(state) {
  return PROOFS4.find((p) => p.id === state.proof4) ?? null;
}

// 研究の効果（「研究の休み」の証明中は効かない）
export function researched(state, id) {
  if (inProof4(state, 'noResearch')) return false;
  return !!state.research?.done?.[id];
}

// ---------- 数直線 ----------

// 開拓した区間の効果の合計（kind ごと）
export function lineBonus(state, kind) {
  let b = 0;
  for (const g of LINE_SEGMENTS) if (g.kind === kind && state.line?.includes(g.id)) b += g.amount;
  return b;
}

export function lineCost(state) {
  const n = state.line.length;
  if (n >= LINE_COSTS.length) return null;
  let lg = Big.from(LINE_COSTS[n]).log10();
  if (hasIrr(state, 'irrLine')) lg -= IRR_LINE_LOG;
  return Big.fromLog10(Math.max(0, lg));
}

// 区間の状態：'owned' | 'open'（隣が開拓済みで開拓できる）| 'gated'（証明が必要）| 'far'（まだ隣が開拓されていない）
export function segmentState(state, g) {
  if (state.line.includes(g.id)) return 'owned';
  const inner = g.pos > 0 ? g.pos - 1 : g.pos + 1;
  const innerOwned = inner === 0 || LINE_SEGMENTS.some((x) => x.pos === inner && state.line.includes(x.id));
  if (!innerOwned) return 'far';
  const need = LINE_PROOF_GATES[Math.abs(g.pos)] ?? 0;
  if (proven4Count(state) < need) return 'gated';
  return 'open';
}

export function exploreSegment(state, id) {
  const g = LINE_SEGMENTS.find((x) => x.id === id);
  if (!g || segmentState(state, g) !== 'open') return false;
  const cost = lineCost(state);
  if (!cost || state.decimals.lt(cost)) return false;
  state.decimals = state.decimals.sub(cost).max(ZERO);
  state.line.push(id);
  return true;
}

// ---------- 級数 ----------

export function seriesFirst(state) {
  let a = SERIES_FIRST + state.seriesFirstLv;
  if (hasIrr(state, 'irrFirst')) a *= 2;
  return a;
}

export function seriesRatio(state) {
  let r = SERIES_RATIO + lineBonus(state, 'seriesRatio');
  if (hasIrr(state, 'irrSeries')) r += 0.05;
  if (proven4(state, 'noAlloc')) r += NO_ALLOC_SERIES;
  return Math.min(SERIES_RATIO_MAX, r);
}

// 合計 S = 初項 × (1 − 公比^項の数) / (1 − 公比)
export function seriesSum(state) {
  const r = seriesRatio(state);
  return seriesFirst(state) * (1 - r ** state.seriesTerms) / (1 - r);
}

export function seriesLimit(state) {
  return seriesFirst(state) / (1 - seriesRatio(state));
}

export function seriesTermCost(state) {
  return Big.fromLog10(Math.log10(SERIES_TERM_BASE) + state.seriesTerms * Math.log10(SERIES_TERM_GROWTH));
}

export function buySeriesTerm(state) {
  const cost = seriesTermCost(state);
  if (state.decimals.lt(cost)) return false;
  state.decimals = state.decimals.sub(cost).max(ZERO);
  state.seriesTerms += 1;
  return true;
}

export function seriesFirstCost(state) {
  const lv = state.seriesFirstLv;
  return Big.fromLog10(SERIES_FIRST_COST_LOG + SERIES_FIRST_COST_LIN * lv + SERIES_FIRST_COST_QUAD * lv * lv);
}

export function buySeriesFirst(state) {
  if (!hasDec(state, 'seriesUnlock')) return false;
  const cost = seriesFirstCost(state);
  if (state.decimals.lt(cost)) return false;
  state.decimals = state.decimals.sub(cost).max(ZERO);
  state.seriesFirstLv += 1;
  return true;
}

// ---------- 実数への拡張（第 4 層のリセット） ----------

export function decimalPower(state) {
  let p = DECIMAL_GAIN_POWER + lineBonus(state, 'decPow');
  if (hasDec(state, 'decPow1')) p += DEC_POW1;
  if (hasIrr(state, 'irrDecPow')) p += IRR_DEC_POW;
  if (proven4(state, 'noResearch')) p += NO_RESEARCH_DEC_POW;
  if (proven4(state, 'noSelf')) p += NO_SELF_DEC_POW;
  return p;
}

export function decimalSelfExponent(state) {
  let c = DECIMAL_SELF_BASE + DECIMAL_SELF_PER_RUN * state.reals;
  if (hasIrr(state, 'irrSelf')) c += IRR_SELF;
  return Math.min(1, c);
}

export function canRealExpand(state) {
  if (state.proof || state.proof2 || state.proof3 || state.proof4 || state.rootRun) return false;
  return canReachLayer4(state);
}

export function decimalGain(state, force = false) {
  if (!force && !canRealExpand(state)) return ZERO;
  const over = Math.max(0, state.fractions.log10() - REAL_LOG10);
  let lg = decimalPower(state) * Math.log10(1 + over / DECIMAL_GAIN_STEP);
  lg += decimalSelfExponent(state) * state.decimalsTotal.add(1).log10();
  lg += seriesSum(state) + lineBonus(state, 'decLog');
  if (hasDec(state, 'decGain1')) lg += DEC_GAIN1_LOG;
  if (hasIrr(state, 'irrDec')) lg += IRR_DEC_LOG;
  return Big.fromLog10(lg).floor().max(1);
}

// 第 3 層（と第 1・2 層）の進行をリセットする。第 4 層の今の周のやり直し
export function resetLayer3(state) {
  // 継承の強化を後から買ったときに戻せるよう、リセット前の状態を覚えておく
  state.layer3Memory = {
    fracUpgrades: { ...state.fracUpgrades },
    research: { ...state.research.done },
    proofs3: { ...state.proofs3 },
    proofs: { ...state.proofs },
    proofs2: { ...state.proofs2 },
  };
  const keepAll = hasDec(state, 'keepFracTree');
  const kept = {};
  for (const id of Object.keys(state.fracUpgrades)) {
    if (keepAll || (hasDec(state, 'keepFracAuto') && KEEP_FRAC_AUTO_UPGRADES.includes(id))) kept[id] = true;
  }
  state.fracUpgrades = kept;
  state.fractions = hasDec(state, 'startFractions') ? new Big(START_FRACTIONS, 0) : ZERO;
  state.fractionsTotal = state.fractions;
  const done = hasDec(state, 'keepResearch') ? state.research.done : {};
  state.research = { current: null, progress: 0, done };
  if (!hasDec(state, 'keepProofs3')) state.proofs3 = {};
  state.proof3 = null;
  normalizeAlloc(state);
  resetLayer2(state);
}

export function realExpand(state) {
  const gain = decimalGain(state);
  if (gain.isZero()) return ZERO;
  state.decimals = state.decimals.add(gain);
  state.decimalsTotal = state.decimalsTotal.add(gain);
  state.reals += 1;
  resetLayer3(state);
  return gain;
}

export function layer4Visible(state) {
  return state.reals > 0 || canReachLayer4(state);
}

export function canReachLayer5(state) {
  return state.decimals.gte(LAYER5_DECIMALS) && proven4Count(state) >= PROOFS4.length;
}

// ---------- 小数の強化 ----------

export function decUpgradeState(state, u) {
  if (hasDec(state, u.id)) return 'owned';
  if (!u.requires.every((id) => hasDec(state, id))) return 'locked';
  return state.decimals.gte(u.cost) ? 'affordable' : 'expensive';
}

export function buyDecUpgrade(state, id) {
  const u = DECIMAL_UPGRADES.find((x) => x.id === id);
  if (!u || decUpgradeState(state, u) !== 'affordable') return false;
  state.decimals = state.decimals.sub(u.cost).max(ZERO);
  state.decUpgrades[id] = true;
  // 継承の強化は、買った時点の周にもすぐ効かせる（直前のリセットで失ったものを戻す）
  const mem = state.layer3Memory;
  if (mem) {
    const restore = (ids) => {
      for (const k of ids) {
        if (!mem.fracUpgrades[k] || state.fracUpgrades[k]) continue;
        state.fracUpgrades[k] = true;
        applyFracKeeps(state, k);
      }
    };
    if (id === 'keepFracAuto') restore(KEEP_FRAC_AUTO_UPGRADES);
    if (id === 'keepFracTree') restore(Object.keys(mem.fracUpgrades));
    if (id === 'keepResearch') Object.assign(state.research.done, mem.research);
    if (id === 'keepProofs3') Object.assign(state.proofs3, mem.proofs3);
    normalizeAlloc(state);
  }
  if (id === 'startFractions' && state.fractions.lt(START_FRACTIONS)) {
    const add = new Big(START_FRACTIONS, 0).sub(state.fractions);
    state.fractions = state.fractions.add(add);
    state.fractionsTotal = state.fractionsTotal.add(add);
  }
  return true;
}

// 自動の有理数の拡張：拡張できるようになってから、そこまでの時間の半分（最低 60 秒）たったら
const AUTO_RATIONAL_WAIT = 0.5;
const AUTO_RATIONAL_MIN = 60;
export function autoRationalReady(state) {
  if (!hasDec(state, 'autoRational') || !state.autoRational || !canRationalExpand(state)) return false;
  if (state.ratReadyAt === null) state.ratReadyAt = state.ratRunTime;
  return state.ratRunTime >= state.ratReadyAt + Math.max(AUTO_RATIONAL_MIN, state.ratReadyAt * AUTO_RATIONAL_WAIT);
}

// 分数の強化の自動化：分数の強化と研究を安い順に買う
function autoBuyFractions(state) {
  if (!hasDec(state, 'autoFracUp') || !state.autoFracUp) return;
  for (let k = 0; k < 50; k++) {
    let best = null;
    for (const u of FRACTION_UPGRADES) {
      if (fracUpgradeState(state, u) !== 'affordable') continue;
      if (!best || Big.from(u.cost).lt(best.cost)) best = { cost: Big.from(u.cost), buy: () => buyFracUpgrade(state, u.id) };
    }
    for (const r of RESEARCH) {
      if (researchState(state, r) !== 'affordable') continue;
      if (!best || Big.from(r.cost).lt(best.cost)) best = { cost: Big.from(r.cost), buy: () => startResearch(state, r.id) };
    }
    if (!best || !best.buy()) break;
  }
}

// ---------- 開平の周と無理数 ----------

export function rootPower(state) {
  let p = ROOT_POWER + lineBonus(state, 'rootPow');
  for (const u of IRRATIONAL_UPGRADES) if (u.rootPow && hasIrr(state, u.id)) p += u.rootPow;
  return Math.min(1, p);
}

// 届いた分数の桁数 L に対する無理数の累計
export function irrationalsFor(l) {
  if (l < ROOT_MIN) return 0;
  return Math.floor(2 ** ((l - ROOT_MIN) / ROOT_STEP));
}

export function rootAvailable(state) {
  return state.reals > 0;
}

export function startRoot(state) {
  if (!rootAvailable(state) || state.rootRun || state.proof || state.proof2 || state.proof3 || state.proof4) return false;
  state.rootRun = true;
  state.rootPeak = 0;
  resetLayer3(state);
  return true;
}

// 今終えたらもらえる無理数
export function rootReward(state) {
  if (!state.rootRun) return 0;
  return Math.max(0, irrationalsFor(state.rootPeak) - irrationalsFor(state.rootBest));
}

export function finishRoot(state) {
  if (!state.rootRun) return 0;
  const gain = rootReward(state);
  state.irrationals = state.irrationals.add(gain);
  state.rootBest = Math.max(state.rootBest, state.rootPeak);
  state.rootRun = false;
  state.rootPeak = 0;
  resetLayer3(state);
  return gain;
}

export function irrUpgradeState(state, u) {
  if (hasIrr(state, u.id)) return 'owned';
  if (u.proofs4 && proven4Count(state) < u.proofs4) return 'locked';
  return state.irrationals.gte(u.cost) ? 'affordable' : 'expensive';
}

export function buyIrrUpgrade(state, id) {
  const u = IRRATIONAL_UPGRADES.find((x) => x.id === id);
  if (!u || irrUpgradeState(state, u) !== 'affordable') return false;
  state.irrationals = state.irrationals.sub(u.cost).max(ZERO);
  state.irrUpgrades[id] = true;
  return true;
}

// ---------- 実数の証明 ----------

export function proofs4Available(state) {
  return state.reals > 0;
}

export function proof4GoalReached(state) {
  const p = activeProof4(state);
  return !!p && state.fractions.log10() >= p.goal;
}

export function startProof4(state, id) {
  if (!proofs4Available(state) || state.proof4 || state.proof3 || state.proof2 || state.proof || state.rootRun) return false;
  if (proven4(state, id) || !PROOFS4.some((p) => p.id === id)) return false;
  state.proof4 = id;
  resetLayer3(state);
  return true;
}

export function abandonProof4(state) {
  if (!state.proof4) return false;
  state.proof4 = null;
  resetLayer3(state);
  return true;
}

export function completeProof4(state) {
  if (!proof4GoalReached(state)) return ZERO;
  state.proofs4[state.proof4] = true;
  state.proof4 = null;
  const gain = decimalGain(state, true);
  state.decimals = state.decimals.add(gain);
  state.decimalsTotal = state.decimalsTotal.add(gain);
  state.reals += 1;
  resetLayer3(state);
  return gain;
}

function tickLayer4(state, dt) {
  state.ratRunTime = (state.ratRunTime || 0) + dt;
  if (state.rootRun) state.rootPeak = Math.max(state.rootPeak, state.fractions.log10());
}
