import { readFileSync, readdirSync } from 'node:fs';
// 数値処理とゲームロジックの簡単なテスト。使い方: node tools/test.js
import assert from 'node:assert/strict';
import { Big, format } from '../src/big.js';
import {
  newGame, serialize, deserialize, tierCost, bulkCost, maxAffordable, buyTier, buyToMilestone, tick,
  canCarry, carry, digitsOnCarry, buyUpgrade, divisorCount, isPrime, milestonesPassed, nextMilestone,
  buyBest, buyToPrime, primeAtMost, perfectPassed, tierMult,
  buyRepeatable, level, repeatableCost, canExpand, digitsLog, nextDigitAt,
  startProof, abandonProof, completeProof, proofGoalReached, proven, proofUnlocked, tierProduction,
  isTierUnlocked, upgradeState, provenCount,
  expand, expandGain, buyFactory, factoryCost, buyIntegerUpgrade, negCountLog, countPerSec,
  buyFactoryMax, buyIntegerRepeatable, intLevel, expandNegExponent, negEffectLog,
  startProof2, abandonProof2, proven2, autoBuyAllowed, negCountLog as negLog, integerUpgradeState, canReachLayer3,
} from '../src/logic.js';
import { REPEATABLES, PROOFS, UPGRADES, PROOFS2, INTEGER_UPGRADES, RESEARCH, PROOFS3 } from '../src/data.js';
import {
  canRationalExpand, rationalExpand, fractionGain, denominator, setAlloc, allocLog, canChangeAlloc,
  buyFracUpgrade, startResearch, researchRemaining, startProof3, abandonProof3, proven3, factoryUnlocked,
  canReachLayer4, normalizeAlloc, canRealExpand, realExpand, decimalGain, buyDecUpgrade, segmentState, exploreSegment,
  lineCost, seriesSum, seriesLimit, buySeriesTerm, buySeriesFirst, startRoot, finishRoot, rootReward, irrationalsFor,
  startProof4, abandonProof4, proven4, researched, fractionGain as fracGain4, negEffectLog as negEff, buyIntegerRepeatableMax, buyRepeatableMax, buyIntegerRepeatable as buyIntRep,
} from '../src/logic.js';

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok  ${name}`); };
const close = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-12, `${a} != ${b}`);

test('Big の四則演算', () => {
  close(new Big(3).add(4).toNumber(), 7);
  close(new Big(3).sub(4).toNumber(), -1);
  close(new Big(3).mul(4).toNumber(), 12);
  close(new Big(3).div(4).toNumber(), 0.75);
  close(Big.from('1e400').mul('1e400').log10(), 800);
  close(Big.from('1e400').add('1e400').log10(), 400 + Math.log10(2));
  assert.equal(Big.from('1e400').add(1).cmp('1e400'), 0);
  close(new Big(2).pow(10).toNumber(), 1024);
});

test('Big の比較', () => {
  assert.ok(Big.from('1e10').gt('9e9'));
  assert.ok(Big.from(-5).lt(1));
  assert.ok(Big.from(0).lt('1e-5'));
  assert.ok(Big.from('-1e10').lt('-1e9'));
});

test('format', () => {
  assert.equal(format(0), '0');
  assert.equal(format(1234), '1,234');
  assert.equal(format(1.5, 1), '1.5');
  assert.equal(format(1234567), '1.23e6');
  assert.equal(format(Big.from('5e1234567')), '5.00e1.23e6');
});

test('約数の個数と素数', () => {
  assert.deepEqual([1, 2, 6, 12, 13, 60, 360, 720720].map(divisorCount), [1, 2, 4, 6, 2, 12, 24, 240]);
  assert.deepEqual([1, 2, 3, 4, 97, 91].map(isPrime), [false, true, true, false, true, false]);
});

test('節目（高度合成数）', () => {
  assert.equal(milestonesPassed(11), 0);
  assert.equal(milestonesPassed(12), 1);
  assert.equal(milestonesPassed(60), 5);
  assert.equal(nextMilestone(60), 120);
});

test('maxAffordable は買える最大数で、1 個多いと買えない', () => {
  for (const e of [10, 55, 1e4, 1e9, 1e30, 1e300]) {
    const s = newGame();
    s.count = Big.from(e);
    const { n, cost } = maxAffordable(s, 0);
    assert.ok(cost.lte(s.count), `e=${e}`);
    if (n < 200) {
      let sum = new Big(0);
      for (let k = 0; k < n; k++) sum = sum.add(tierCost(0, k));
      close(sum.log10(), cost.log10(), 1e-6);
      assert.ok(sum.add(tierCost(0, n)).gt(s.count));
    }
  }
});

test('購入と生産', () => {
  const s = newGame();
  assert.equal(buyTier(s, 0, 'one'), 1);
  assert.ok(s.count.isZero());
  tick(s, 1);
  close(s.count.toNumber(), 1);
  assert.equal(buyTier(s, 1, 'one'), 0, '刻み目はまだ買えない');
});

test('節目までまとめ買い', () => {
  const s = newGame();
  s.count = Big.from(1e6);
  assert.equal(buyToMilestone(s, 0), 12);
  assert.equal(s.tiers[0].bought, 12);
  close(s.count.toNumber(), 1e6 - bulkCost(0, 0, 12).toNumber(), 1e-9);
});

test('繰り上がりと強化', () => {
  const s = newGame();
  s.runTotal = Big.from('1e21');
  assert.ok(canCarry(s));
  assert.equal(digitsOnCarry(s).toNumber(), 5);
  carry(s);
  assert.equal(s.digits.toNumber(), 5);
  assert.equal(s.carries, 1);
  assert.equal(s.tiers[0].bought, 0);
  assert.ok(buyUpgrade(s, 'memory'));
  assert.ok(!buyUpgrade(s, 'memory'), '二重購入できない');
  assert.ok(!buyUpgrade(s, 'autoCount2'), '前提が足りない');
  assert.equal(s.digits.toNumber(), 2);
});

test('手を開いて：繰り上がり後に指 10 本で始まる', () => {
  const s = newGame();
  s.upgrades.openHands = true;
  s.runTotal = Big.from('1e15'); carry(s);
  assert.equal(s.tiers[0].bought, 10);
});

test('素数の小道具', () => {
  assert.equal(primeAtMost(100), 97);
  assert.equal(primeAtMost(1), 0);
  assert.deepEqual([0, 6, 27, 28, 500].map(perfectPassed), [0, 1, 1, 2, 3]);
});

test('自動購入の買い止め方', () => {
  const s = newGame();
  s.count = Big.from(1e6);
  const maxN = maxAffordable(s, 0).n;
  // 買える範囲でいちばん大きい高度合成数・素数で止まる
  assert.equal(buyBest(s, 0, 'milestone'), [60, 48, 36, 24, 12].find((h) => h <= maxN));
  const t = newGame();
  t.count = Big.from(1e6);
  assert.equal(buyBest(t, 0, 'prime'), primeAtMost(maxN));
  assert.ok(isPrime(t.tiers[0].bought));
  const u = newGame();
  u.count = Big.from(1e6);
  assert.equal(buyToPrime(u, 0), 2);
});

test('完全数は通過するたびに倍率', () => {
  const s = newGame();
  s.upgrades.perfect = true;
  s.tiers[2].bought = 30;
  s.tiers[2].count = Big.from(1);
  const withPerfect = tierMult(s, 2).toNumber();
  s.upgrades.perfect = false;
  close(withPerfect / tierMult(s, 2).toNumber(), 36);
});

test('セーブの往復', () => {
  const s = newGame();
  s.count = Big.from('1.5e123');
  s.tiers[2].bought = 7;
  s.upgrades.divisor = true;
  const t = deserialize(serialize(s));
  assert.equal(t.count.cmp(s.count), 0);
  assert.equal(t.tiers[2].bought, 7);
  assert.ok(t.upgrades.divisor);
});

test('繰り返し強化：買うたびに値段が上がり、効果が重なる', () => {
  const s = newGame();
  s.upgrades.placeValue = true;
  s.digits = Big.from(1000);
  const r = REPEATABLES.find((x) => x.id === 'digitDouble');
  assert.ok(buyRepeatable(s, 'digitDouble'));
  assert.ok(buyRepeatable(s, 'digitDouble'));
  assert.equal(level(s, 'digitDouble'), 2);
  close(s.digits.toNumber(), 1000 - r.baseCost - r.baseCost * r.growth);
  assert.ok(repeatableCost(r, 2).gt(repeatableCost(r, 1)));
  s.runTotal = Big.from('1e15');
  close(10 ** digitsLog(s), 4); // 1 × 2 × 2
  assert.ok(!buyRepeatable(s, 'countTriple'), '前提（約数の力）がない');
});

test('拡張は所持している桁で判定する', () => {
  const s = newGame();
  s.digitsTotal = Big.from('1e400');
  s.digits = Big.from('1e300');
  assert.ok(!canExpand(s));
  s.digits = Big.from('1.8e308');
  assert.ok(canExpand(s));
});

test('記数法の強化で桁が巨大になっても計算できる', () => {
  const s = newGame();
  Object.assign(s.upgrades, { sexagesimal: true, exponent: true, scientific: true, arrow: true });
  s.runTotal = Big.from('1e3000');
  const g = digitsOnCarry(s);
  assert.ok(g.log10() > 300 && Number.isFinite(g.log10()));
  assert.equal(nextDigitAt(s), null, '獲得量が大きいときは「次の +1」を出さない');
  const t = newGame();
  t.runTotal = Big.from('1e15');
  assert.ok(nextDigitAt(t).gt('1e15'));
});

test('セーブの往復（繰り返し強化）', () => {
  const s = newGame();
  s.levels.countTriple = 7;
  const t = deserialize(serialize(s));
  assert.equal(level(t, 'countTriple'), 7);
  assert.equal(t.bestRate, -Infinity);
});

test('自動繰り上がり：時間・倍率・効率（安全装置つき）', () => {
  const make = (mode) => {
    const s = newGame();
    s.upgrades.autoCarry = true;
    s.autoCarryMode = mode;
    s.runTotal = Big.from('1e20');
    return s;
  };
  // 時間：60 秒たつまでは繰り上がらない
  const a = make('time');
  a.runTime = 30;
  assert.equal(tick(a, 0.01), 0);
  a.runTime = 61;
  assert.equal(tick(a, 0.01), 1);
  // 倍率：得られる桁（1e20 で約 3）≥ 所持 × 10 なら繰り上がる
  const b = make('amount');
  b.digits = Big.from(1);
  assert.equal(tick(b, 0.01), 0);
  b.autoCarryAmount = 2;
  assert.equal(tick(b, 0.01), 1);
  // 効率：効率が上がり続けていても、安全装置の時間で繰り上がる
  const c = make('rate');
  c.runTime = 10;
  assert.equal(tick(c, 0.01), 0, '最初の判定では繰り上がらない');
  c.bestRate = -Infinity;
  c.runTime = 10 + 60;
  assert.equal(tick(c, 0.01), 1);
});

test('素数モードの自動購入は 0 個からでも始められる', () => {
  const s = newGame();
  s.count = Big.from(10);
  assert.equal(buyBest(s, 0, 'prime'), 1);
});

test('証明：対数を取ると 1 つ目から順に挑戦できる', () => {
  const s = newGame();
  assert.ok(!startProof(s, 'primeTheorem'), '対数がないと挑戦できない');
  s.upgrades.logarithm = true;
  assert.ok(proofUnlocked(s, PROOFS[0].id));
  assert.ok(!proofUnlocked(s, PROOFS[1].id), '2 つ目は 1 つ目を完成させるまで開かない');
  s.count = Big.from('1e50');
  assert.ok(startProof(s, PROOFS[0].id));
  assert.ok(s.count.lt('1e10'), '開始すると周がリセットされる');
  assert.ok(!startProof(s, PROOFS[0].id), '証明中は別の証明を始められない');
  assert.equal(carry(s).toNumber(), 0, '証明中は繰り上がれない');
  assert.ok(abandonProof(s));
  assert.equal(s.proof, null);
});

test('証明：目標に届くと完成し、定理と桁がもらえる', () => {
  const s = newGame();
  s.upgrades.logarithm = true;
  const p = PROOFS[0];
  startProof(s, p.id);
  s.runTotal = Big.fromLog10(p.goal);
  assert.ok(proofGoalReached(s));
  const before = s.digits;
  assert.ok(completeProof(s));
  assert.ok(proven(s, p.id));
  assert.ok(s.digits.gt(before), '通常の繰り上がりと同じだけ桁がもらえる');
  assert.ok(proofUnlocked(s, PROOFS[1].id));
  assert.equal(provenCount(s), 1);
});

test('証明の制約が効く', () => {
  const s = newGame();
  s.upgrades.logarithm = true;
  s.tiers[0] = { count: Big.from(10), bought: 4 };
  assert.ok(tierProduction(s, 0).gt(0));
  s.proof = 'primeTheorem';
  assert.ok(tierProduction(s, 0).isZero(), '購入数 4 は素数でないので止まる');
  s.tiers[0].bought = 5;
  assert.ok(tierProduction(s, 0).gt(0));
  s.proof = 'fewTools';
  s.tiers[3].bought = 1;
  assert.ok(!isTierUnlocked(s, 4), '少ない道具では 5 段目以降を使えない');
});

test('証明の数で開く強化', () => {
  const s = newGame();
  Object.assign(s.upgrades, { logarithm: true });
  s.digits = Big.from('1e70');
  const rec = UPGRADES.find((u) => u.id === 'recurrence');
  assert.equal(upgradeState(s, rec), 'locked');
  for (const p of PROOFS.slice(0, rec.proofs)) s.proofs[p.id] = true;
  assert.equal(upgradeState(s, rec), 'affordable');
});

test('拡張：第 1 層がリセットされ、整数がもらえる', () => {
  const s = newGame();
  s.digits = Big.from('1e300');
  assert.ok(expandGain(s).isZero(), '1.8e308 未満では拡張できない');
  s.digits = Big.from('2e308');
  s.digitsTotal = Big.from('1e400');
  s.upgrades.logarithm = true;
  s.levels.countTriple = 50;
  s.proofs.primeTheorem = true;
  const g = expand(s);
  assert.equal(g.toNumber(), 1, '1.8e308 桁ちょうど付近なら 1');
  assert.equal(s.integers.toNumber(), 1);
  assert.equal(s.expansions, 1);
  assert.ok(s.digits.isZero() && s.digitsTotal.isZero());
  assert.deepEqual(s.upgrades, {});
  assert.equal(level(s, 'countTriple'), 0);
  assert.ok(!proven(s, 'primeTheorem'), '証明もリセットされる');
});

test('定理の記憶：拡張しても証明が残る', () => {
  const s = newGame();
  s.integers = Big.from(100);
  assert.ok(buyIntegerUpgrade(s, 'keepProofs'));
  s.proofs.primeTheorem = true;
  s.digits = Big.from('2e308');
  expand(s);
  assert.ok(proven(s, 'primeTheorem'));
});

test('拡張中の証明は先に終える必要がある', () => {
  const s = newGame();
  s.digits = Big.from('2e308');
  s.proof = 'primeTheorem';
  assert.ok(expand(s).isZero());
});

test('基礎の継承：拡張後に基本の強化を持って始まる', () => {
  const s = newGame();
  s.integers = Big.from(5);
  assert.ok(buyIntegerUpgrade(s, 'startBasics'));
  s.digits = Big.from('2e308');
  expand(s);
  assert.ok(s.upgrades.tenFingers && s.upgrades.sexagesimal);
  assert.ok(!s.upgrades.exponent, '記数法の進化は含まない');
});

test('負の数の工場：連鎖でエネルギーが貯まり、数の生産が上がる', () => {
  const s = newGame();
  s.integers = Big.from(100);
  assert.ok(buyFactory(s, 0));
  assert.ok(buyFactory(s, 1));
  assert.ok(!buyFactory(s, 3), '前の段がないと買えない');
  s.tiers[0] = { count: Big.from(1), bought: 1 };
  const before = countPerSec(s).toNumber();
  for (let k = 0; k < 100; k++) tick(s, 0.1);
  assert.ok(s.factory[0].count.gt(1), '上の段が下の段を増やす');
  assert.ok(s.negEnergy.gt(9));
  assert.ok(countPerSec(s).toNumber() > before);
});

test('自動拡張', () => {
  const s = newGame();
  s.integerUpgrades.autoExpand = true;
  s.digits = Big.from('2e308');
  for (let k = 0; k < 5; k++) tick(s, 0.1);
  assert.equal(s.expansions, 1);
});

test('セーブの往復（第 2 層）', () => {
  const s = newGame();
  s.integers = Big.from('1.5e12');
  s.expansions = 4;
  s.factory[1] = { count: Big.from(30), bought: 7 };
  s.negEnergy = Big.from('3e40');
  s.integerUpgrades.factoryBoost = true;
  const t = deserialize(serialize(s));
  assert.equal(t.integers.cmp(s.integers), 0);
  assert.equal(t.expansions, 4);
  assert.equal(t.factory[1].bought, 7);
  assert.equal(t.negEnergy.cmp(s.negEnergy), 0);
  assert.ok(t.integerUpgrades.factoryBoost);
});

test('負のエネルギーは拡張でリセットされず、効き目にはソフトキャップがある', () => {
  const s = newGame();
  s.negEnergy = Big.from('1e10');
  s.digits = Big.from('2e308');
  expand(s);
  assert.equal(s.negEnergy.cmp('1e10'), 0, '拡張しても残る');
  close(negEffectLog(s), 10, 1e-6);
  s.negEnergy = Big.from('1e130');
  close(negEffectLog(s), 30 + 100 * 0.6, 1e-6);
});

test('負のエネルギーの効き目を強める強化は、整数の証明が必要', () => {
  const s = newGame();
  s.integers = Big.from('1e100');
  assert.ok(buyIntegerUpgrade(s, 'negGain1'));
  assert.equal(expandNegExponent(s), 1);
  assert.ok(!buyIntegerUpgrade(s, 'negGain2'), '証明 1 つが必要');
  s.proofs2.blankSlate = true;
  assert.ok(buyIntegerUpgrade(s, 'negGain2'));
  assert.equal(expandNegExponent(s), 1.3);
});

test('工場の最大購入と繰り返し強化', () => {
  const s = newGame();
  s.integers = Big.from(1000);
  const n = buyFactoryMax(s, 0);
  assert.ok(n > 5);
  assert.ok(s.integers.lt(factoryCost(0, s.factory[0].bought)), '1 個多いと買えない');
  s.integers = Big.from(1e4);
  assert.ok(buyIntegerRepeatable(s, 'factoryDouble'));
  assert.equal(intLevel(s, 'factoryDouble'), 1);
});

test('整数の証明：拡張したら挑戦でき、目標に届くと自動で完成する', () => {
  const s = newGame();
  assert.ok(!startProof2(s, 'selfCalc'), '拡張前は挑戦できない');
  s.expansions = 1;
  s.digits = Big.from('1e50');
  assert.ok(startProof2(s, 'selfCalc'));
  assert.ok(s.digits.isZero(), '第 1 層がリセットされる');
  assert.ok(!startProof2(s, 'redInk'), '同時に 2 つは挑戦できない');
  s.upgrades.autoCount = true;
  assert.ok(!autoBuyAllowed(s, 0), '自力の計算では自動購入が使えない');
  s.digits = Big.from('2e308');
  assert.ok(expand(s).isZero(), '証明中は手動で拡張できない');
  s.digits = Big.fromLog10(PROOFS2.find((p) => p.id === 'selfCalc').goal);
  for (let k = 0; k < 5; k++) tick(s, 0.1);
  assert.ok(proven2(s, 'selfCalc'));
  assert.equal(s.proof2, null);
  assert.equal(s.expansions, 2, '完成と同時に拡張もする');
});

test('白紙から：第 1 層の証明をよけておき、終われば戻す', () => {
  const s = newGame();
  s.expansions = 1;
  s.integerUpgrades.keepProofs = true;
  s.integerUpgrades.startBasics = true;
  s.proofs.primeTheorem = true;
  assert.ok(startProof2(s, 'blankSlate'));
  assert.ok(!proven(s, 'primeTheorem'), '挑戦中は証明がない');
  assert.ok(!s.upgrades.tenFingers, '基礎の継承が効かない');
  abandonProof2(s);
  assert.ok(proven(s, 'primeTheorem'), 'やめると元に戻る');
});

test('繰り返しの禁止と桁の目減りの制約', () => {
  const s = newGame();
  s.expansions = 1;
  startProof2(s, 'noRepeat');
  s.upgrades.placeValue = true;
  s.digits = Big.from(1e6);
  assert.ok(!buyRepeatable(s, 'digitDouble'), '繰り返し強化が買えない');
  abandonProof2(s);
  s.runTotal = Big.from('1e60');
  const full = digitsLog(s);
  startProof2(s, 'halfDigits');
  s.runTotal = Big.from('1e60');
  close(digitsLog(s), full / 2);
});

test('第 3 層は整数の証明が 4 つ必要', () => {
  const s = newGame();
  s.integers = Big.from('1e300');
  assert.ok(!canReachLayer3(s));
  for (const p of PROOFS2) s.proofs2[p.id] = true;
  assert.ok(canReachLayer3(s));
});

test('繰り返し強化：値段が所持桁を超えたら買えない（グーゴル・素朴な計算を反映）', () => {
  const s = newGame();
  Object.assign(s.upgrades, { divisor: true, placeValue: true, googol: true });
  s.proofs.naive = true;
  s.levels = { countTriple: 187, digitDouble: 163 };
  s.digits = Big.from('2.3e168');
  const r = REPEATABLES.find((x) => x.id === 'countTriple');
  let n = 0;
  while (n < 1000 && buyRepeatable(s, 'countTriple')) n++;
  assert.ok(n < 1000, '無制限には買えない');
  assert.ok(repeatableCost(r, level(s, 'countTriple'), s).gt(s.digits), '止まった時点で次の値段は所持桁より高い');
  // 状態を反映した値段は、反映しない値段より安い（グーゴルで急上昇が後ろにずれるため）
  assert.ok(repeatableCost(r, 200, s).lt(repeatableCost(r, 200, null)));
});

test('桁の目減りの定理でソフトキャップが緩む', () => {
  const s = newGame();
  s.negEnergy = Big.from('1e130');
  close(negEffectLog(s), 30 + 100 * 0.6, 1e-6);
  s.proofs2.halfDigits = true;
  close(negEffectLog(s), 30 + 100 * 0.8, 1e-6);
});

test('整数の繰り返し強化の最大購入は 1 個ずつ買ったのと同じ', () => {
  for (const amount of ['1e3', '12345', '1e40', '1e300']) {
    const a = newGame();
    a.integers = Big.from(amount);
    const b = newGame();
    b.integers = Big.from(amount);
    const n = buyIntegerRepeatableMax(a, 'factoryDouble');
    let k = 0;
    while (k < 10000 && buyIntRep(b, 'factoryDouble')) k++;
    assert.equal(n, k, `${amount}: ${n} vs ${k}`);
    assert.ok(a.integers.gte(0));
  }
});

test('index.html の版番号：src のすべてのファイルが同じ版で読み込まれる', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const files = readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.js'));
  const versions = new Set();
  for (const f of files) {
    const target = map[`./src/${f}`];
    assert.ok(target, `importmap に ./src/${f} がない`);
    versions.add(target.split('?v=')[1]);
  }
  versions.add(html.match(/style\.css\?v=(\w+)/)[1]);
  assert.equal(versions.size, 1, `版がそろっていない：${[...versions].join(', ')}`);
});

test('桁の繰り返し強化の最大購入は 1 個ずつ買ったのと同じ', () => {
  for (const amount of ['50', '1e6', '1e40', '1e200']) {
    const make = () => {
      const g = newGame();
      g.upgrades = { tenFingers: true, divisor: true, placeValue: true, googol: true };
      g.digits = Big.from(amount);
      return g;
    };
    for (const r of REPEATABLES) {
      const a = make();
      const b = make();
      const n = buyRepeatableMax(a, r.id);
      let k = 0;
      while (k < 100000 && buyRepeatable(b, r.id)) k++;
      assert.equal(n, k, `${r.id} ${amount}: ${n} vs ${k}`);
      assert.ok(a.digits.gte(0));
    }
  }
});

// ---------- 第 3 層 ----------

function readyForRational() {
  const s = newGame();
  for (const p of PROOFS2) s.proofs2[p.id] = true;
  s.expansions = 30;
  s.integers = Big.from('1e300');
  return s;
}

test('有理数の拡張：1 回目は整数 1e300 ＋ 整数の証明 4 つ、2 回目以降は整数だけ', () => {
  const s = newGame();
  s.integers = Big.from('1e300');
  assert.ok(!canRationalExpand(s), '証明がないと 1 回目はできない');
  const t = readyForRational();
  t.factory[0] = { count: Big.from(50), bought: 50 };
  t.digits = Big.from('1e100');
  assert.ok(canRationalExpand(t));
  assert.equal(rationalExpand(t).toNumber(), 1);
  assert.equal(t.fractions.toNumber(), 1);
  assert.equal(t.rationals, 1);
  assert.ok(t.integers.isZero() && t.digits.isZero(), '第 1・2 層がリセットされる');
  assert.equal(t.factory[0].bought, 0);
  assert.equal(Object.keys(t.proofs2).length, 0, '整数の証明もリセット');
  t.integers = Big.from('1e300');
  assert.ok(canRationalExpand(t), '2 回目は整数だけでよい');
});

test('比の配分：分母は 3 から始まり、変えると第 3 層の周がやり直しになる', () => {
  const s = readyForRational();
  rationalExpand(s);
  assert.equal(denominator(s), 3);
  assert.deepEqual(s.alloc, [1, 1, 1]);
  assert.ok(allocLog(s, 0) > 0);
  s.integers = Big.from('1e50');
  s.factory[0] = { count: Big.from(5), bought: 5 };
  assert.ok(!setAlloc(s, [2, 1, 1]), '合計が分母と違うと変えられない');
  assert.ok(setAlloc(s, [3, 0, 0]));
  assert.ok(s.integers.isZero() && s.factory[0].bought === 0, '周がやり直しになる');
  assert.equal(allocLog(s, 1), 0);
  const one = allocLog(s, 0);
  s.alloc = [1, 1, 1];
  assert.ok(one < 3 * allocLog(s, 0), '集中させると効き目は鈍る');
});

test('分数の強化：分母が増え、配分に足される', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fractions = Big.from('1e70');
  assert.ok(!buyFracUpgrade(s, 'denom1'), '前提が必要');
  assert.ok(buyFracUpgrade(s, 'fracDigits1'));
  assert.ok(buyFracUpgrade(s, 'denom1'));
  assert.equal(denominator(s), 4);
  assert.equal(s.alloc.reduce((a, b) => a + b, 0), 4);
});

test('自動の継承と定理の継承', () => {
  const s = readyForRational();
  s.proofs.primeTheorem = true;
  s.fracUpgrades = { keepAuto: true, keepTheorems: true, startIntegers: true };
  rationalExpand(s);
  assert.ok(s.integerUpgrades.autoExpand && s.integerUpgrades.startBasics);
  assert.ok(s.proofs.primeTheorem, '第 1 層の証明が残る');
  assert.equal(s.integers.cmp('1e20'), 0);
});

test('研究：1 つずつ進み、時間がたつと完成する', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fractions = Big.from('1e90');
  assert.ok(startResearch(s, 'basics'));
  assert.ok(!startResearch(s, 'ratio'), '同時に 2 つは進められない');
  const r = RESEARCH.find((x) => x.id === 'basics');
  close(researchRemaining(s), r.hours * 3600);
  for (let k = 0; k < r.hours * 3600 + 5; k += 10) tick(s, 10);
  assert.ok(s.research.done.basics);
  assert.equal(s.research.current, null);
  assert.equal(denominator(s), 4);
  assert.ok(startResearch(s, 'ratio'));
});

test('有理数の証明：制約が効き、目標に届くと完成して分数ももらえる', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fractionsTotal = Big.from(0); // 常時ボーナスの影響を外す
  assert.ok(startProof3(s, 'evenRatio'));
  assert.ok(!canChangeAlloc(s), '偏りのない比では配分を変えられない');
  abandonProof3(s);
  assert.ok(startProof3(s, 'shortFactory'));
  s.factory[0] = { count: Big.from(1), bought: 1 };
  s.factory[1] = { count: Big.from(1), bought: 1 };
  assert.ok(!factoryUnlocked(s, 2), '短い工場では −100 が使えない');
  s.integers = Big.fromLog10(PROOFS3.find((p) => p.id === 'shortFactory').goal);
  const before = s.fractions.toNumber();
  for (let k = 0; k < 5; k++) tick(s, 0.1);
  assert.ok(proven3(s, 'shortFactory'));
  assert.ok(s.fractions.toNumber() > before);
  assert.equal(s.proof3, null);
});

test('偏りのない比：すでに均等な配分（2 : 3 : 2 など）はそのまま使う', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fracUpgrades = { fracDigits1: true, denom1: true, fracNeg1: true, denom2: true, fracGain1: true, denom3: true };
  s.research.done.basics = true;
  assert.equal(denominator(s), 7);
  s.alloc = [2, 3, 2];
  assert.ok(startProof3(s, 'evenRatio'));
  assert.deepEqual(s.alloc, [2, 3, 2]);
  abandonProof3(s);
  s.alloc = [5, 1, 1];
  assert.ok(startProof3(s, 'evenRatio'));
  assert.deepEqual(s.alloc, [3, 2, 2], '偏っていれば均等に直す');
  // 証明中に分母が増えたら、一番少ないところに足す
  s.alloc = [2, 3, 2];
  s.research.done.irreducible = true;
  normalizeAlloc(s);
  assert.equal(Math.max(...s.alloc) - Math.min(...s.alloc), 1);
  assert.equal(s.alloc.reduce((a, b) => a + b, 0), 8);
});

test('定理なし：第 1・2 層の証明の効果が消える', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.proofs.primeTheorem = true;
  s.proofs2.halfDigits = true;
  assert.ok(proven(s, 'primeTheorem'));
  startProof3(s, 'noTheorem');
  s.proofs.primeTheorem = true;
  assert.ok(!proven(s, 'primeTheorem'));
});

test('後半の研究は、有理数の証明を完成させると始められる', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fractions = Big.from('1e100');
  for (const r of RESEARCH) if (!r.proof3) s.research.done[r.id] = true;
  assert.ok(!startResearch(s, 'continued'), '偏りのない比がないと連分数は始められない');
  s.proofs3.evenRatio = true;
  assert.ok(startResearch(s, 'continued'));
});

test('整数の強化の自動化：整数の強化と繰り返し強化を自動で買う', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fracUpgrades = { keepAuto: true, keepTheorems: true, startIntegers: true, autoFactory: true, autoIntUpgrades: true };
  s.integers = Big.from('1e30');
  tick(s, 1);
  assert.ok(s.integerUpgrades.expandBoost && s.integerUpgrades.keepProofs, '整数の強化を買う');
  assert.ok(intLevel(s, 'factoryDouble') > 0, '繰り返し強化を買う');
  s.autoIntUpgrades = false;
  const lv = intLevel(s, 'factoryDouble');
  s.integers = Big.from('1e60');
  tick(s, 1);
  assert.equal(intLevel(s, 'factoryDouble'), lv, 'OFF のときは買わない');
});

test('第 4 層の入口は分数と有理数の証明 3 つ', () => {
  const s = newGame();
  s.fractions = Big.from('1e501');
  assert.ok(!canReachLayer4(s));
  for (const p of PROOFS3) s.proofs3[p.id] = true;
  assert.ok(canReachLayer4(s));
});

test('セーブの往復（第 3 層）', () => {
  const s = readyForRational();
  rationalExpand(s);
  s.fractions = Big.from('5e100');
  s.fracUpgrades.fracDigits1 = true;
  s.fracUpgrades.denom1 = true;
  s.alloc = [2, 1, 1];
  s.research.current = 'ratio';
  s.research.progress = 123;
  s.research.done.basics = true;
  s.proofs3.evenRatio = true;
  const t = deserialize(serialize(s));
  assert.equal(t.fractions.cmp('5e100'), 0);
  assert.ok(t.fracUpgrades.denom1);
  assert.equal(t.research.current, 'ratio');
  assert.equal(t.research.progress, 123);
  assert.ok(t.research.done.basics && t.proofs3.evenRatio);
  assert.equal(t.alloc.reduce((a, b) => a + b, 0), denominator(t));
});

// ---------- 第 4 層 ----------

function readyForReal() {
  const s = readyForRational();
  rationalExpand(s);
  for (const p of PROOFS3) s.proofs3[p.id] = true;
  for (const r of RESEARCH) s.research.done[r.id] = true;
  s.fracUpgrades = { keepAuto: true, keepTheorems: true, startIntegers: true, autoFactory: true };
  s.fractions = Big.from('1e600');
  s.fractionsTotal = s.fractions;
  return s;
}

test('実数への拡張：分数 1e500 と有理数の証明 3 つで、第 1〜3 層がリセットされ小数が手に入る', () => {
  const s = readyForReal();
  assert.ok(canRealExpand(s));
  const rationals = s.rationals;
  const gain = realExpand(s);
  assert.ok(gain.gte(1));
  assert.equal(s.decimals.cmp(gain), 0);
  assert.equal(s.reals, 1);
  assert.ok(s.fractions.isZero());
  assert.deepEqual(s.fracUpgrades, {}, '継承がなければ分数の強化は消える');
  assert.deepEqual(s.research.done, {});
  assert.deepEqual(s.proofs3, {});
  assert.equal(s.rationals, rationals, '有理数の拡張の回数は残る');
  assert.ok(!canRealExpand(s));
});

test('継承の強化は、買った時点の周にもすぐ効く（直前のリセットで失ったものを戻す）', () => {
  const s = readyForReal();
  s.proofs.primeTheorem = true;
  realExpand(s);
  s.decimals = Big.from(100);
  assert.ok(buyDecUpgrade(s, 'keepFracAuto'));
  assert.ok(s.fracUpgrades.keepAuto && s.fracUpgrades.autoFactory);
  assert.ok(s.integerUpgrades.autoExpand, '自動の継承の効果も戻る');
  assert.ok(s.proofs.primeTheorem, '定理の継承で第 1 層の証明も戻る');
  assert.ok(buyDecUpgrade(s, 'keepResearch'));
  assert.ok(s.research.done.repeating);
  assert.ok(buyDecUpgrade(s, 'keepProofs3'));
  assert.ok(s.proofs3.noTheorem);
});

test('数直線：0 から左右に 1 区間ずつ、遠い区間は実数の証明が必要', () => {
  const s = readyForReal();
  realExpand(s);
  s.decimals = Big.from('1e500');
  const seg = (id) => ({ id, pos: { p1: 1, p2: 2, p3: 3, m1: -1 }[id] });
  assert.equal(segmentState(s, seg('p2')), 'far');
  const c0 = lineCost(s);
  assert.ok(exploreSegment(s, 'p1'));
  assert.ok(lineCost(s).gt(c0), '開拓するほど高くなる');
  assert.ok(exploreSegment(s, 'p2'));
  assert.equal(segmentState(s, seg('p3')), 'gated');
  s.proofs4.noAlloc = true;
  assert.equal(segmentState(s, seg('p3')), 'open');
  assert.equal(segmentState(s, seg('m1')), 'open', '反対側にも広げられる');
});

test('級数：合計は上限に近づき、項を足すほど小数が増える', () => {
  const s = readyForReal();
  realExpand(s);
  s.decimals = Big.from('1e100');
  assert.equal(seriesSum(s), 0);
  for (let k = 0; k < 10; k++) assert.ok(buySeriesTerm(s));
  close(seriesSum(s), seriesLimit(s) * (1 - 0.5 ** 10));
  assert.ok(!buySeriesFirst(s), '級数の発見がないと初項は上げられない');
  s.decUpgrades.seriesUnlock = true;
  const lim = seriesLimit(s);
  assert.ok(buySeriesFirst(s));
  assert.ok(seriesLimit(s) > lim);
});

test('開平の周：分数が平方根になり、自己ベストを超えた分だけ無理数がもらえる', () => {
  const s = readyForReal();
  realExpand(s);
  s.integers = Big.from('1e500');
  const normal = fracGain4(s).log10();
  assert.ok(startRoot(s));
  s.integers = Big.from('1e500');
  close(fracGain4(s).log10(), normal * 0.5, 0.01);
  s.rootPeak = 60;
  assert.equal(rootReward(s), irrationalsFor(60));
  assert.equal(finishRoot(s), irrationalsFor(60));
  assert.ok(!s.rootRun);
  assert.ok(startRoot(s));
  s.rootPeak = 50;
  assert.equal(finishRoot(s), 0, '自己ベストに届かなければ増えない');
  assert.equal(s.rootBest, 60);
});

test('実数の証明：制約が効き、分数が目標に届くと完成する', () => {
  const s = readyForReal();
  realExpand(s);
  assert.ok(startProof4(s, 'noResearch'));
  s.research.done.reduce = true;
  assert.ok(!researched(s, 'reduce'), '研究の休みでは研究が効かない');
  abandonProof4(s);
  s.research.done.reduce = true;
  assert.ok(researched(s, 'reduce'), '証明をやめると研究がまた効く');
  assert.ok(startProof4(s, 'noAlloc'));
  s.rationals = 5;
  assert.equal(allocLog(s, 0), 0, '比のない世界では配分が効かない');
  s.fractions = Big.from('1e400');
  for (let k = 0; k < 5; k++) tick(s, 0.1);
  assert.ok(proven4(s, 'noAlloc'));
  assert.equal(s.reals, 2);
  assert.equal(s.proof4, null);
});

test('セーブの往復（第 4 層）', () => {
  const s = readyForReal();
  realExpand(s);
  s.decimals = Big.from('1e50');
  s.line = ['p1', 'm1'];
  s.seriesTerms = 4;
  s.seriesFirstLv = 2;
  s.irrationals = Big.from(77);
  s.irrUpgrades.rootEase1 = true;
  s.rootBest = 88;
  s.proofs4.noSelf = true;
  s.decUpgrades.keepResearch = true;
  const t = deserialize(serialize(s));
  assert.equal(t.decimals.cmp('1e50'), 0);
  assert.deepEqual(t.line, ['p1', 'm1']);
  assert.equal(t.seriesTerms, 4);
  assert.equal(t.seriesFirstLv, 2);
  assert.equal(t.irrationals.toNumber(), 77);
  assert.ok(t.irrUpgrades.rootEase1 && t.proofs4.noSelf && t.decUpgrades.keepResearch);
  assert.equal(t.rootBest, 88);
  assert.equal(t.reals, 1);
});

console.log(`\n${passed} 件成功`);
