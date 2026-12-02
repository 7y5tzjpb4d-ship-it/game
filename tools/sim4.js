// 第 4 層（実数）のバランス確認用シミュレーション。
// tools/sim3.js を SIM3_DUMP=ファイル名 で動かして作った「第 4 層の入口」のセーブから始める。
// 想定するプレイヤー：
// - 第 1・2 層は自動に任せ、整数は安い順に使う
// - 第 3 層は、自動化を買うまでは手で遊ぶ（拡張できるようになってから、そこまでの時間の半分待って有理数の拡張、
//   分数は強化と研究に安い順に使う、研究が有理数の証明を待っていたら第 1・2 層寄りの配分で挑戦）
// - 実数への拡張も、拡張できるようになってから、そこまでの時間の半分（最低 10 分）待って行う
// - 小数は安い順に（小数の強化・数直線・級数の項・初項）使う
// - 開平の周は、実数への拡張 SIM4_ROOT_EVERY 回（初期値 3）ごとに 1 回、伸びが止まるまで遊ぶ
// - 実数の証明は、実数への拡張 SIM4_PROOF_EVERY 回（初期値 4）ごとに、次の証明に挑戦する（2 時間で届かなければやめる）
// 使い方: node tools/sim4.js 入口のセーブ.json
// 環境変数 SIM4_MAX_HOURS（初期値 120）、SIM4_PROBE=1 で各実数の証明が届く分数を 15 分ごとに表示
import { readFileSync } from 'node:fs';
import {
  deserialize, tick, canRationalExpand, rationalExpand, fractionGain, setAlloc, denominator, evenAlloc,
  fracUpgradeState, buyFracUpgrade, researchState, startResearch, startProof3, abandonProof3, proven3,
  integerUpgradeState, buyIntegerUpgrade, integerRepeatableCost, intLevel, buyIntegerRepeatable, buyFactoryMax,
  canRealExpand, decimalGain, realExpand, decUpgradeState, buyDecUpgrade, lineCost, segmentState, exploreSegment,
  seriesTermCost, buySeriesTerm, seriesFirstCost, buySeriesFirst, hasDec, startRoot, finishRoot, rootReward,
  irrUpgradeState, buyIrrUpgrade, startProof4, abandonProof4, proven4, proven4Count, canReachLayer5, seriesSum,
  decimalPower, rootPower,
} from '../src/logic.js';
import {
  FRACTION_UPGRADES, RESEARCH, PROOFS3, PROOFS4, INTEGER_UPGRADES, INTEGER_REPEATABLES, FACTORY, DECIMAL_UPGRADES,
  LINE_SEGMENTS, IRRATIONAL_UPGRADES,
} from '../src/data.js';
import { Big, format } from '../src/big.js';

const file = process.argv[2];
if (!file) {
  console.error('使い方: node tools/sim4.js 入口のセーブ.json');
  process.exit(1);
}
const state = deserialize(readFileSync(file, 'utf8'));
const DT = 0.5;
const MAX_HOURS = Number(process.env.SIM4_MAX_HOURS || 120);
const ROOT_EVERY = Number(process.env.SIM4_ROOT_EVERY || 3);
const PROOF_EVERY = Number(process.env.SIM4_PROOF_EVERY || 4);
const fmtT = (s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}時間${String(m).padStart(2, '0')}分` : `${m}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`;
};

function setupAutos() {
  Object.assign(state, {
    auto: true, autoMode: 'milestone', autoCarry: true, autoCarryMode: 'rate', autoDigitUpgrades: true,
    autoExpand: true, autoFactory: true, autoIntUpgrades: true, autoRational: true, autoFracUp: true,
  });
}

// 割合に沿って分母を割り振る
function allocFor(w) {
  const d = denominator(state);
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / sum) * d);
  const a = raw.map(Math.floor);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((x, y) => y[0] - x[0]);
  for (let k = 0; a.reduce((x, y) => x + y, 0) < d; k++) a[order[k % 3][1]] += 1;
  return a;
}

function spendIntegers() {
  for (;;) {
    let best = null;
    for (const u of INTEGER_UPGRADES) {
      if (integerUpgradeState(state, u) === 'affordable' && (!best || Big.from(u.cost).lt(best.cost))) best = { cost: Big.from(u.cost), buy: () => buyIntegerUpgrade(state, u.id) };
    }
    for (const r of INTEGER_REPEATABLES) {
      const c = integerRepeatableCost(r, intLevel(state, r.id));
      if (state.integers.gte(c) && (!best || c.lt(best.cost))) best = { cost: c, buy: () => buyIntegerRepeatable(state, r.id) };
    }
    if (!best) break;
    best.buy();
  }
  for (let i = FACTORY.length - 1; i >= 0; i--) buyFactoryMax(state, i);
}

function spendFractions() {
  if (hasDec(state, 'autoFracUp')) return;
  for (;;) {
    let best = null;
    for (const u of FRACTION_UPGRADES) {
      if (fracUpgradeState(state, u) === 'affordable' && (!best || Big.from(u.cost).lt(best.cost))) best = { cost: Big.from(u.cost), buy: () => buyFracUpgrade(state, u.id) };
    }
    for (const r of RESEARCH) {
      if (researchState(state, r) === 'affordable' && (!best || Big.from(r.cost).lt(best.cost))) best = { cost: Big.from(r.cost), buy: () => startResearch(state, r.id) };
    }
    if (!best || !best.buy()) break;
  }
}

// 小数を安い順に使う
function spendDecimals() {
  const bought = [];
  for (;;) {
    const options = [];
    for (const u of DECIMAL_UPGRADES) if (decUpgradeState(state, u) === 'affordable') options.push({ cost: Big.from(u.cost), buy: () => buyDecUpgrade(state, u.id), name: u.name });
    const lc = lineCost(state);
    if (lc && state.decimals.gte(lc)) {
      // 開いている区間のうち、手前（|pos| が小さい）の右側を優先
      const g = [...LINE_SEGMENTS].sort((a, b) => Math.abs(a.pos) - Math.abs(b.pos) || b.pos - a.pos).find((x) => segmentState(state, x) === 'open');
      if (g) options.push({ cost: lc, buy: () => exploreSegment(state, g.id), name: `数直線:${g.name}` });
    }
    const tc = seriesTermCost(state);
    if (state.decimals.gte(tc)) options.push({ cost: tc, buy: () => buySeriesTerm(state), name: null });
    const fc = seriesFirstCost(state);
    if (hasDec(state, 'seriesUnlock') && state.decimals.gte(fc)) options.push({ cost: fc, buy: () => buySeriesFirst(state), name: null });
    if (!options.length) break;
    options.sort((a, b) => a.cost.cmp(b.cost));
    if (!options[0].buy()) break;
    if (options[0].name) bought.push(options[0].name);
  }
  return bought;
}

function spendIrrationals() {
  const bought = [];
  for (;;) {
    const u = IRRATIONAL_UPGRADES.filter((x) => irrUpgradeState(state, x) === 'affordable').sort((a, b) => a.cost - b.cost)[0];
    if (!u || !buyIrrUpgrade(state, u.id)) break;
    bought.push(u.name);
  }
  return bought;
}

let total = 0;
// 第 3 層の 1 ステップ（手で遊ぶ部分）。有理数の証明の挑戦もここで扱う
let ratReady = null;
let proof3Start = 0;
let proof3Retry = {};
function step() {
  tick(state, DT);
  total += DT;
  if (Math.floor(total / 5) !== Math.floor((total - DT) / 5)) {
    spendIntegers();
    spendFractions();
  }
  if (state.proof3) {
    if (total - proof3Start > 1.5 * 3600) {
      proof3Retry[state.proof3] = total + 2 * 3600;
      abandonProof3(state);
      setAlloc(state, evenAlloc(denominator(state)));
    }
    return;
  }
  // 研究が有理数の証明を待っていたら挑戦する（第 1・2 層寄りの配分で）
  if (!state.research.current && !state.proof4) {
    const next = RESEARCH.find((r) => !state.research.done[r.id]);
    if (next?.proof3 && !proven3(state, next.proof3) && total >= (proof3Retry[next.proof3] ?? 0)) {
      setAlloc(state, allocFor([1, 1, 0]));
      if (startProof3(state, next.proof3)) {
        proof3Start = total;
        ratReady = null;
        return;
      }
    }
  }
  // 第 4 層の入口の証明（有理数の証明 3 つ）が欠けていたら挑戦する
  if (!state.research.current && !state.proof4 && state.fractions.gte('1e500') && PROOFS3.some((p) => !proven3(state, p.id))) {
    const p = PROOFS3.find((x) => !proven3(state, x.id) && total >= (proof3Retry[x.id] ?? 0));
    if (p) {
      setAlloc(state, allocFor([1, 1, 0]));
      if (startProof3(state, p.id)) {
        proof3Start = total;
        return;
      }
    }
  }
  // 自動の有理数の拡張がないときは、手で拡張する
  if (!hasDec(state, 'autoRational') && canRationalExpand(state)) {
    if (ratReady === null) ratReady = state.ratRunTime;
    if (state.ratRunTime >= ratReady + Math.max(60, ratReady * 0.5)) {
      rationalExpand(state);
      ratReady = null;
      spendFractions();
    }
  } else if (!canRationalExpand(state)) {
    ratReady = null;
  }
}

setupAutos();
console.log(`出発点：分数 ${format(state.fractions)}、有理数の証明 ${PROOFS3.filter((p) => proven3(state, p.id)).length}（ここまでのプレイ ${fmtT(state.playTime || 0)}）`);

let realRuns = 0;
let reported = false;
let nextProof4 = PROOF_EVERY;
for (;;) {
  if (total > MAX_HOURS * 3600) {
    console.log(`\n打ち切り（${fmtT(total)}）小数 ${format(state.decimals)}、実数の証明 ${proven4Count(state)}`);
    break;
  }
  // この周の種類を決める：開平の周・実数の証明・通常の周
  let mode = 'normal';
  let proof = null;
  if (realRuns > 0 && realRuns >= nextProof4 && PROOFS4.some((p) => !proven4(state, p.id))) {
    proof = PROOFS4.find((p) => !proven4(state, p.id));
    if (proof && process.env.SIM4_PROBE) {
      // 測定：目標を外して 2 時間遊び、15 分ごとの分数の桁数を表示する
      const goal = proof.goal;
      proof.goal = 1e9;
      startProof4(state, proof.id);
      setupAutos();
      const marks = [];
      const t0 = total;
      while (total - t0 < 2 * 3600) {
        step();
        if (Math.floor((total - t0) / 900) !== Math.floor((total - t0 - DT) / 900)) marks.push(state.fractions.log10().toFixed(0));
      }
      console.log(`  [実数の証明の到達] ${proof.name}（${fmtT(t0)}、小数 ${format(state.decimals)}）：15 分ごと ${marks.join(' → ')}`);
      proof.goal = goal;
      abandonProof4(state);
      state.proofs4[proof.id] = true;
      nextProof4 = realRuns + PROOF_EVERY;
      proof = null;
    } else if (proof && startProof4(state, proof.id)) {
      mode = 'proof';
      nextProof4 = realRuns + PROOF_EVERY;
    }
  } else if (realRuns > 0 && realRuns % ROOT_EVERY === 0 && !state.lastRootAt?.[realRuns]) {
    state.lastRootAt = { [realRuns]: true };
    if (startRoot(state)) mode = 'root';
  }
  setupAutos();
  const runStart = total;
  let readyAt = null;
  let rootLast = { t: 0, peak: 0 };
  for (;;) {
    step();
    const t = total - runStart;
    if (mode === 'proof') {
      if (proven4(state, proof.id)) {
        console.log(`  実数の証明 完成：${proof.name}（${fmtT(total)}、挑戦 ${fmtT(t)}）小数 ${format(state.decimals)}`);
        realRuns += 1;
        break;
      }
      if (t > 2 * 3600) {
        console.log(`  実数の証明 断念：${proof.name}（分数 1e${state.fractions.log10().toFixed(0)} / 1e${proof.goal}）`);
        abandonProof4(state);
        break;
      }
      continue;
    }
    if (mode === 'root') {
      // 開平の周：分数の最高が 20 分伸びなくなるか、3 時間で終える
      if (state.rootPeak > rootLast.peak + 0.5) rootLast = { t, peak: state.rootPeak };
      if (t - rootLast.t > 20 * 60 || t > 3 * 3600) {
        const reward = rootReward(state);
        finishRoot(state);
        const bought = spendIrrationals();
        console.log(`  開平の周（${fmtT(total)}、${fmtT(t)}）：分数 1e${state.rootBest.toFixed(0)} まで、無理数 +${reward}（所持 ${format(state.irrationals)}、制約 ^${rootPower(state).toFixed(2)}）${bought.length ? `  買った: ${bought.join('、')}` : ''}`);
        break;
      }
      continue;
    }
    if (canRealExpand(state)) {
      if (readyAt === null) readyAt = t;
      if (t >= readyAt + Math.max(600, readyAt * 0.5)) {
        const g = decimalGain(state);
        const fracLog = state.fractions.log10();
        realExpand(state);
        realRuns += 1;
        const bought = spendDecimals();
        console.log(`実数への拡張 ${String(realRuns).padStart(2)} 回目：${fmtT(total).padStart(9)}（1 周 ${fmtT(t)}、拡張可能まで ${fmtT(readyAt)}）小数 +${format(g)} 所持 ${format(state.decimals)} 分数 1e${fracLog.toFixed(0)} 指数 ${decimalPower(state).toFixed(2)} 級数 ${seriesSum(state).toFixed(2)}${bought.length ? `  買った: ${bought.join('、')}` : ''}`);
        break;
      }
    }
    if (t > 12 * 3600) {
      console.log(`  12 時間たっても実数へ拡張できない（分数 1e${state.fractions.log10().toFixed(0)}、有理数の証明 ${PROOFS3.filter((p) => proven3(state, p.id)).length}）`);
      process.exit(0);
    }
  }
  if (!reported && state.decimals.gte('1e1000')) {
    reported = true;
    console.log(`  ◆小数 1e1000 到達：${fmtT(total)}`);
  }
  if (canReachLayer5(state)) {
    console.log(`\n★第 5 層の入口：第 4 層のプレイ ${fmtT(total)}`);
    break;
  }
}
