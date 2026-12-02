// 第 3 層（有理数）のバランス確認用シミュレーション。
// tools/sim.js を SIM_DUMP=ファイル名 で動かして作った「第 3 層への入口」のセーブから始める。
// 想定するプレイヤー：
// - 第 1・2 層は自動（自動購入・自動繰り上がり・自動の公理・自動拡張）に任せ、整数は安い順に使う
// - 第 1 層の証明・整数の証明は、届きそうなら順に挑戦する（時間切れであきらめる）
// - 分数は安い順に、分数の強化と研究（研究は 1 つずつ）に使う
// - 有理数の拡張は、分数の獲得効率（分数 / 周の時間）が落ち始めたら行う
// - 有理数の証明は、前の周で届いた整数が目標を十分に超えていたら挑戦する
// 使い方: node tools/sim3.js セーブ.json
// 環境変数 SIM_ALLOC=1,1,1 で配分の割合（第 1 層・第 2 層・第 3 層）を変えられる
// 環境変数 SIM3_MAX_HOURS で打ち切り時間（初期値 80）
import { readFileSync, writeFileSync } from 'node:fs';
import {
  deserialize, serialize, tick, buyBest, has, canCarry, carry, proofsAvailable, proven, startProof, abandonProof,
  completeProof, proofGoalReached, buyIntegerUpgrade, integerUpgradeState, integerRepeatableCost, intLevel,
  buyIntegerRepeatable, buyFactoryMax, startProof2, abandonProof2, proven2, proven2Count,
  canRationalExpand, fractionGain, rationalExpand, setAlloc, denominator, fracUpgradeState, buyFracUpgrade,
  researchState, startResearch, startProof3, abandonProof3, proven3, proven3Count, canReachLayer4,
  hasFrac, allocLog, hasInt, upgradeState, buyUpgrade, repeatableState, repeatableCost, buyRepeatable, level,
} from '../src/logic.js';
import {
  TIERS, UPGRADES, REPEATABLES, PROOFS, PROOFS2, PROOFS3, FACTORY, INTEGER_UPGRADES, INTEGER_REPEATABLES, FRACTION_UPGRADES, RESEARCH,
} from '../src/data.js';
import { Big, format } from '../src/big.js';

const file = process.argv[2];
if (!file) {
  console.error('使い方: node tools/sim3.js セーブ.json');
  process.exit(1);
}
const state = deserialize(readFileSync(file, 'utf8'));
const DT = 0.5;
const MAX_HOURS = Number(process.env.SIM3_MAX_HOURS || 80);
const weights = (process.env.SIM_ALLOC || '1,1,1').split(',').map(Number);
const fmtT = (s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}時間${String(m).padStart(2, '0')}分` : `${m}分${String(Math.floor(s % 60)).padStart(2, '0')}秒`;
};

// 割合に沿って分母を割り振る（端数は大きい順）
function targetAlloc(w = weights) {
  const d = denominator(state);
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (x / sum) * d);
  const a = raw.map(Math.floor);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((x, y) => y[0] - x[0]);
  for (let k = 0; a.reduce((x, y) => x + y, 0) < d; k++) a[order[k % 3][1]] += 1;
  return a;
}

function setupAutos() {
  state.auto = true;
  state.autoMode = has(state, 'divisor') ? 'milestone' : 'max';
  state.autoCarry = true;
  state.autoCarryMode = 'rate';
  state.autoDigitUpgrades = true;
  state.autoExpand = true;
  state.autoFactory = true;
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

// 分数を安い順に使う（研究は 1 つずつ）
function spendFractions() {
  const bought = [];
  for (;;) {
    let best = null;
    for (const u of FRACTION_UPGRADES) {
      if (fracUpgradeState(state, u) === 'affordable' && (!best || u.cost < best.cost)) best = { cost: u.cost, buy: () => buyFracUpgrade(state, u.id), name: u.name };
    }
    for (const r of RESEARCH) {
      if (researchState(state, r) === 'affordable' && (!best || r.cost < best.cost)) best = { cost: r.cost, buy: () => startResearch(state, r.id), name: `研究:${r.name}` };
    }
    if (!best) break;
    best.buy();
    bought.push(best.name);
  }
  return bought;
}

let total = 0;
let proofCooldownUntil = 0;
let proof1Start = 0;
let nextProof2Try = 0;
let proof2Start = 0;
// 1 ステップ進める。第 1 層の証明・整数の証明の挑戦もここで行う
function step() {
  const mode = state.proof === 'primeTheorem' ? 'prime' : has(state, 'divisor') ? 'milestone' : 'max';
  state.autoMode = mode;
  // 自動購入がまだないとき・素数定理の証明中は、手で買う
  const selfCalc = state.proof2 === 'selfCalc';
  if (!has(state, 'autoCount2') || state.proof || (selfCalc && Math.floor(total / 5) !== Math.floor((total - DT) / 5))) {
    for (let i = TIERS.length - 1; i >= 0; i--) buyBest(state, i, mode);
  }
  tick(state, DT);
  total += DT;
  // 自動の公理がないときは、桁を手で安い順に使う
  if (!hasInt(state, 'autoDigitUpgrades')) {
    for (;;) {
      let best = null;
      for (const u of UPGRADES) if (upgradeState(state, u) === 'affordable' && (!best || Big.from(u.cost).lt(best.cost))) best = { cost: Big.from(u.cost), buy: () => buyUpgrade(state, u.id) };
      for (const r of REPEATABLES) {
        if (repeatableState(state, r) !== 'affordable') continue;
        const c = repeatableCost(r, level(state, r.id), state);
        if (!best || c.lt(best.cost)) best = { cost: c, buy: () => buyRepeatable(state, r.id) };
      }
      if (!best) break;
      best.buy();
    }
  }
  // 自動繰り上がりがまだないときは、繰り上がれるようになって 30 秒で手で繰り上がる
  if (!state.proof && (!has(state, 'autoCarry') || selfCalc) && canCarry(state) && state.runTime > 30) carry(state);

  // 第 1 層の証明
  if (state.proof) {
    if (proofGoalReached(state)) completeProof(state);
    else if (total - proof1Start > 10 * 60) {
      abandonProof(state);
      proofCooldownUntil = total + 10 * 60;
    }
  } else if (!state.proof2 && proofsAvailable(state) && total >= proofCooldownUntil) {
    const p = PROOFS.find((x) => !state.proofs[x.id]);
    if (p) {
      startProof(state, p.id);
      proof1Start = total;
    }
  }
  // 整数の証明（5 分で届かなければやめ、拡張 2 回あとに再挑戦）
  if (state.proof2) {
    if (total - proof2Start > 5 * 60) abandonProof2(state);
  } else if (!state.proof && state.expansions >= nextProof2Try && state.expansions > 0) {
    const p = PROOFS2.find((x) => !state.proofs2[x.id]);
    if (p) {
      startProof2(state, p.id);
      proof2Start = total;
      nextProof2Try = state.expansions + 2;
    }
  }
}

setupAutos();
// 配分を指定したときは、最初の周から使う（拡張直後のセーブなら失うものはない）
if (process.env.SIM_ALLOC && state.rationals > 0) setAlloc(state, targetAlloc());
setupAutos();
const startPlay = state.playTime || 0;
console.log(`出発点：整数 ${format(state.integers)}、整数の証明 ${proven2Count(state)}（第 1・2 層のプレイ ${fmtT(startPlay)}）`);

let runPeak = 0; // 前の周で届いた整数の桁数
let lastRationalAt = 0;
let rationalRuns = 0;
const proof3Tried = {};
const probed = {};
let reported1e500 = false;
for (;;) {
  if (total > MAX_HOURS * 3600) {
    console.log(`\n打ち切り（${fmtT(total)}）分数 ${format(state.fractions)}、有理数の証明 ${proven3Count(state)}`);
    break;
  }
  // 有理数の証明に挑戦するか（前の周の到達が目標 +15 桁以上、挑戦は 1 つにつき 3 回まで）
  let attempt = null;
  if (state.rationals > 0) {
    // 次の研究が有理数の証明を待っているときに、その証明に挑戦する（あきらめたら 3 周あとに再挑戦）
    const nextResearch = RESEARCH.find((r) => !state.research.done[r.id] && state.research.current !== r.id);
    const blocking = nextResearch?.proof3 && !proven3(state, nextResearch.proof3) && !state.research.current
      ? PROOFS3.find((p) => p.id === nextResearch.proof3) : null;
    if (blocking && process.env.SIM3_GATE_PROBE && !probed[blocking.id]) {
      // 測定：この時点で 15 分ごとに届く整数の桁数を測り、完成扱いにして先へ進む
      probed[blocking.id] = true;
      const base = JSON.stringify(state);
      const goal = blocking.goal;
      blocking.goal = 1e9;
      setAlloc(state, targetAlloc((process.env.SIM3_PROOF_ALLOC || '1,1,0').split(',').map(Number)));
      startProof3(state, blocking.id);
      setupAutos();
      const marks = [];
      const t0 = total;
      let tS = 0;
      while (total - t0 < 2 * 3600) {
        step();
        if (total - tS >= 5) { tS = total; spendIntegers(); }
        if (Math.floor((total - t0) / 900) !== Math.floor((total - t0 - DT) / 900)) marks.push(state.integers.log10().toFixed(0));
      }
      blocking.goal = goal;
      Object.assign(state, deserialize(base));
      total = t0;
      console.log(`  [証明の到達] ${blocking.name}（${fmtT(total)}、分数 ${format(state.fractions)}）：15 分ごと ${marks.join(' → ')}`);
      state.proofs3[blocking.id] = true;
      setupAutos();
    }
    attempt = blocking && !process.env.SIM3_GATE_PROBE && rationalRuns >= (proof3Tried[blocking.id] ?? 0) ? blocking : null;
    if (attempt) {
      proof3Tried[attempt.id] = rationalRuns + 3;
      // 証明の前に、整数が伸びる配分（第 1・2 層に半分ずつ）へ変える（証明を始めると周はどのみちやり直し）
      setAlloc(state, targetAlloc((process.env.SIM3_PROOF_ALLOC || '1,1,0').split(',').map(Number)));
      startProof3(state, attempt.id);
      setupAutos();
    }
  }
  const runStart = total;
  const hist = [];
  let readyAt = null;
  let peak = 0;
  let done = false;
  let tSpend = 0;
  while (!done) {
    step();
    if (total - tSpend >= 5) {
      tSpend = total;
      spendIntegers();
    }
    peak = Math.max(peak, state.integers.log10());
    const t = total - runStart;
    if (process.env.SIM3_V && Math.floor(t / 1800) !== Math.floor((t - DT) / 1800)) {
      console.log(`    ${fmtT(t)}：整数 1e${state.integers.log10().toFixed(0)} 拡張 ${state.expansions} 桁 1e${state.digits.log10().toFixed(0)} 証明 ${PROOFS.filter((p) => proven(state, p.id)).length} 整数の証明 ${proven2Count(state)} E1e${state.negEnergy.log10().toFixed(0)}`);
    }
    if (attempt) {
      if (proven3(state, attempt.id)) {
        console.log(`  有理数の証明 完成：${attempt.name}（${fmtT(total)}、挑戦 ${fmtT(t)}）分数 ${format(state.fractions)}`);
        done = true;
      } else if (t > 1.5 * 3600) {
        console.log(`  有理数の証明 断念：${attempt.name}（整数 1e${peak.toFixed(0)} / 1e${attempt.goal}）`);
        abandonProof3(state);
        done = true;
      }
      continue;
    }
    if (canRationalExpand(state)) {
      // 人の判断をまねる：得られる分数が、この周の最後の 2 割の時間で 1 割も増えていなければ拡張する
      // 分数の桁の大きさに左右されないよう、整数の超過分の伸び（1 + 超過 / 100）で判断する
      const g = fractionGain(state);
      const base = Math.log10(1 + Math.max(0, state.integers.log10() - 300) / 100);
      hist.push([t, base]);
      while (hist.length > 1 && hist[1][0] <= t * 0.8) hist.shift();
      const grew = base - hist[0][1];
      if (readyAt === null) readyAt = t;
      // 実際の遊び方（既定）：拡張できるようになってから、そこまでにかかった時間の半分（最低 10 分）待って拡張する
      // SIM3_PATIENT=1：伸びが止まるまで待つ（以前の判定。実際より周が長くなる）
      const humanStop = t >= readyAt + Math.max(600, readyAt * Number(process.env.SIM3_WAIT || 0.5));
      const patientStop = t > 600 && hist[0][0] <= t * 0.8 && grew < Math.log10(1.05);
      if ((process.env.SIM3_PATIENT ? patientStop : humanStop) || t > 12 * 3600) {
        rationalRuns += 1;
        runPeak = rationalRuns === 1 ? 0 : peak;
        rationalExpand(state);
        const bought = spendFractions();
        // SIM3_DUMP_DENOM=N:ファイル名：分母が N になった最初の拡張の直後のセーブを書き出して終わる
        if (process.env.SIM3_DUMP_DENOM) {
          const [dn, file] = process.env.SIM3_DUMP_DENOM.split(':');
          if (denominator(state) === Number(dn)) {
            state.playTime = total;
            writeFileSync(file, serialize(state));
            console.log(`分母 ${dn} のセーブを書き出した（${fmtT(total)}、分数 ${format(state.fractions)}）`);
            process.exit(0);
          }
        }
        const before = state.alloc.join(':');
        setAlloc(state, targetAlloc());
        setupAutos();
        console.log(`有理数の拡張 ${String(rationalRuns).padStart(2)} 回目：${fmtT(total).padStart(9)}（1 周 ${fmtT(t)}、拡張可能まで ${fmtT(readyAt)}）分数 +${format(g)} 所持 ${format(state.fractions)} 整数 1e${peak.toFixed(0)} 分母 ${denominator(state)} 配分 ${state.alloc.join(':')}${before !== state.alloc.join(':') ? '（変更）' : ''}`
          + `${state.research.current ? ` 研究中:${state.research.current}` : ''}${bought.length ? `  買った: ${bought.join('、')}` : ''}`);
        lastRationalAt = total;
        done = true;
      }
    }
    if (!done && t > 16 * 3600) {
      console.log(`  16 時間たっても届かない（整数 1e${state.integers.log10().toFixed(0)}）`);
      process.exit(0);
    }
  }
  if (attempt) {
    runPeak = Math.max(runPeak, peak);
    spendFractions();
  }
  // SIM3_PROBE=N：N 回目の有理数の拡張のあと、各有理数の証明を 3 時間ずつ試して届いた整数の桁数を表示する
  if (process.env.SIM3_PROBE && rationalRuns === Number(process.env.SIM3_PROBE) && !attempt) {
    const base = JSON.stringify(state);
    const goals = PROOFS3.map((p) => p.goal);
    const saved = { ...state };
    for (const p of PROOFS3) {
      Object.assign(state, deserialize(base));
      p.goal = 1e9;
      startProof3(state, p.id);
      setupAutos();
      const marks = [];
      const t0 = total;
      let tS = 0;
      while (total - t0 < 3 * 3600) {
        step();
        if (total - tS >= 5) { tS = total; spendIntegers(); }
        if (Math.floor((total - t0) / 1800) !== Math.floor((total - t0 - DT) / 1800)) marks.push(state.integers.log10().toFixed(0));
      }
      total = t0;
      console.log(`  [証明の到達] ${p.name}：30 分ごと ${marks.join(' → ')}`);
    }
    PROOFS3.forEach((p, i) => { p.goal = goals[i]; });
    process.exit(0);
  }
  // SIM3_STOP_FRAC=1e12：分数がこの量に届いた時間を表示して終わる
  if (process.env.SIM3_STOP_FRAC && state.fractions.gte(process.env.SIM3_STOP_FRAC)) {
    console.log(`STOP ${(total / 3600).toFixed(2)}`);
    process.exit(0);
  }
  if (!reported1e500 && state.fractions.gte('1e500')) {
    reported1e500 = true;
    console.log(`  ◆分数 1e500 到達：${fmtT(total)}`);
  }
  if (canReachLayer4(state)) {
    // SIM3_DUMP=ファイル名：第 4 層の入口のセーブを書き出す（tools/sim4.js の出発点）
    if (process.env.SIM3_DUMP) {
      state.playTime = startPlay + total;
      writeFileSync(process.env.SIM3_DUMP, serialize(state));
      console.log(`セーブを書き出した：${process.env.SIM3_DUMP}`);
    }
    console.log(`\n★第 4 層の入口：第 3 層のプレイ ${fmtT(total)}（合計 ${fmtT(startPlay + total)}）`);
    console.log(`研究：${Object.keys(state.research.done).join('、')}`);
    break;
  }
}
