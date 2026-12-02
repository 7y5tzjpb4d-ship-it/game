// 画面の組み立てと更新
import { Big, format } from './big.js';
import {
  TIERS, UPGRADES, REPEATABLES, PROOFS, PROOFS2, CARRY_LOG10, HCN, EXPAND_DIGITS, FEW_TOOLS_LIMIT,
  FACTORY, INTEGER_UPGRADES, LAYER3_INTEGERS, INTEGER_REPEATABLES, NEG_SOFTCAP,
  LINE_SEGMENTS, IRRATIONAL_UPGRADES, DECIMAL_UPGRADES, DECIMAL_BRANCHES, PROOFS4, LAYER5_DECIMALS, ROOT_MIN,
  DECIMAL_COUNT_EXPONENT, ALLOC_TARGETS, FRACTION_COUNT_EXPONENT, FRACTION_UPGRADES, FRACTION_BRANCHES, RESEARCH, PROOFS3, LAYER4_FRACTIONS, RATIONAL_LOG10,
} from './data.js';
import {
  tierCost, bulkCost, tierMult, tierProduction, countPerSec, isTierUnlocked, maxAffordable,
  buyByMode, canCarry, canExpand, nextPrime, digitsOnCarry, nextDigitAt, carry, digitBonus,
  upgradeState, buyUpgrade, hasAnyAuto, milestoneFactor, nextMilestone, milestonesPassed,
  divisorCount, isPrime, perfectPassed, has, autoCarryAvailable, countDigits,
  repeatableCost, repeatableState, buyRepeatable, repeatableMax, buyRepeatableMax, level, autoCarryGuardTime,
  proofsAvailable, proofUnlocked, proven, provenCount, activeProof, inProof, proofGoalReached,
  startProof, abandonProof, completeProof,
  expand, expandGain, layer2Visible, hasInt, factoryCost, factoryUnlocked, buyFactory, factoryProduction,
  negCountLog, negDigitLog, integerUpgradeState, buyIntegerUpgrade,
  proofs2Available, proven2, proven2Count, inProof2, activeProof2, startProof2, abandonProof2,
  intLevel, integerRepeatableCost, buyIntegerRepeatable, integerRepeatableMax, buyIntegerRepeatableMax, expandNegExponent, buyFactoryMax, negEnergy, negEffectLog,
  hasFrac, proven3, proven3Count, inProof3, activeProof3, denominator, allocLog, canChangeAlloc, setAlloc,
  canRationalExpand, fractionGain, rationalExpand, layer3Visible, fracUpgradeState, buyFracUpgrade,
  researchState, startResearch, fractionPower, researchRemaining, proofs3Available, startProof3, abandonProof3,
  hasDec, hasIrr, proven4, proven4Count, inProof4, activeProof4, lineCost, segmentState, exploreSegment,
  seriesFirst, seriesRatio, seriesSum, seriesLimit, seriesTermCost, buySeriesTerm, seriesFirstCost, buySeriesFirst,
  decimalPower, decimalSelfExponent, canRealExpand, decimalGain, realExpand, decUpgradeState, buyDecUpgrade,
  rootPower, rootAvailable, startRoot, rootReward, finishRoot, irrUpgradeState, buyIrrUpgrade, irrationalsFor,
  proofs4Available, startProof4, abandonProof4,
} from './logic.js';

const $ = (sel) => document.querySelector(sel);

// タブが属する層（テーマの切り替えに使う）。ここにないタブは今いる層のテーマ
const TAB_LAYER = { count: '1', digits: '1', proofs: '1', integers: '2', fractions: '3', decimals: '4' };

function fmtTime(sec) {
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}時間${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

export class UI {
  constructor(game) {
    this.game = game;
    this.tierEls = [];
    this.upgradeEls = [];
    this.toastTimer = null;
    this.buildTiers();
    this.buildUpgrades();
    this.buildRepeatables();
    this.buildProofs();
    this.buildProofs2();
    this.buildFactory();
    this.buildIntegerUpgrades();
    this.buildIntegerRepeatables();
    this.buildProofs3();
    this.buildAlloc();
    this.buildResearch();
    this.buildFracTree();
    this.buildLayer4();
    this.allocDraft = null;
    // サブメニューの選択と、タブ・サブメニューごとのスクロール位置
    this.subTab = {};
    this.scrollPos = {};
    this.bindEvents();
  }

  get state() {
    return this.game.state;
  }

  // ---------- 組み立て ----------

  buildTiers() {
    const list = $('#tiers');
    list.innerHTML = '';
    this.tierEls = TIERS.map((t, i) => {
      const li = document.createElement('li');
      li.className = 'tier';
      li.innerHTML = `
        <div class="tier-icon">${t.icon}</div>
        <div class="tier-body">
          <div class="tier-head">
            <span class="tier-name">${t.name}</span>
            <span class="tier-mult"></span>
          </div>
          <div class="tier-count"><span class="tier-count-num"></span><span class="tier-bought"></span></div>
          <div class="tier-prod"></div>
          <div class="tier-adapt"><span class="tier-adapt-text"></span><div class="bar"><div class="bar-fill"></div></div></div>
        </div>
        <button type="button" class="buy" data-tier="${i}"><span class="buy-label"></span><small class="buy-cost"></small></button>`;
      list.appendChild(li);
      return {
        li,
        mult: li.querySelector('.tier-mult'),
        count: li.querySelector('.tier-count-num'),
        bought: li.querySelector('.tier-bought'),
        prod: li.querySelector('.tier-prod'),
        adaptText: li.querySelector('.tier-adapt-text'),
        adaptBar: li.querySelector('.tier-adapt .bar-fill'),
        adapt: li.querySelector('.tier-adapt'),
        buy: li.querySelector('.buy'),
        buyLabel: li.querySelector('.buy-label'),
        buyCost: li.querySelector('.buy-cost'),
        name: li.querySelector('.tier-name'),
        icon: li.querySelector('.tier-icon'),
      };
    });
  }

  buildUpgrades() {
    const list = $('#upgrades');
    list.innerHTML = '';
    this.upgradeEls = UPGRADES.map((u) => {
      const li = document.createElement('li');
      li.className = 'upgrade';
      const reqs = u.requires.map((id) => UPGRADES.find((x) => x.id === id).name);
      if (u.proofs) reqs.push(`証明 ${u.proofs} つ`);
      const req = reqs.length ? `必要：${reqs.join('・')}` : '';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${u.name}</div>
          <div class="upgrade-desc">${u.desc}</div>
          ${req ? `<div class="upgrade-req">${req}</div>` : ''}
        </div>
        <button type="button" class="buy" data-upgrade="${u.id}"></button>`;
      list.appendChild(li);
      return { li, buy: li.querySelector('.buy'), u };
    });
  }

  buildRepeatables() {
    const list = $('#repeatables');
    list.innerHTML = '';
    this.repeatableEls = REPEATABLES.map((r) => {
      const li = document.createElement('li');
      li.className = 'upgrade';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${r.name} <span class="upgrade-level"></span></div>
          <div class="upgrade-desc">${r.desc}（買うたびに重なる）</div>
        </div>
        <button type="button" class="buy" data-repeatable="${r.id}"></button>`;
      list.appendChild(li);
      return { li, buy: li.querySelector('.buy'), level: li.querySelector('.upgrade-level'), r };
    });
  }

  buildProofs() {
    const list = $('#proofs');
    list.innerHTML = '';
    this.proofEls = PROOFS.map((p, i) => {
      const li = document.createElement('li');
      li.className = 'proof';
      li.innerHTML = `
        <div class="proof-head">
          <span class="proof-name">${i + 1}. ${p.name}</span>
          <span class="proof-status"></span>
        </div>
        <div class="proof-line"><b>制約</b>　${p.rule}</div>
        <div class="proof-line"><b>目標</b>　この周で数えた合計 1e${p.goal}</div>
        <div class="proof-line"><b>定理</b>　${p.reward}</div>
        <button type="button" class="proof-start" data-proof="${p.id}">挑戦する</button>`;
      list.appendChild(li);
      return { li, status: li.querySelector('.proof-status'), btn: li.querySelector('.proof-start'), p };
    });
  }

  buildProofs2() {
    const list = $('#proofs2');
    list.innerHTML = '';
    this.proof2Els = PROOFS2.map((p) => {
      const li = document.createElement('li');
      li.className = 'proof';
      li.innerHTML = `
        <div class="proof-head">
          <span class="proof-name">${p.name}</span>
          <span class="proof-status"></span>
        </div>
        <div class="proof-line"><b>制約</b>　${p.rule}</div>
        <div class="proof-line"><b>目標</b>　所持している桁 1e${p.goal}</div>
        <div class="proof-line"><b>定理</b>　${p.reward}</div>
        <button type="button" class="proof-start" data-proof2="${p.id}">挑戦する</button>`;
      list.appendChild(li);
      return { li, status: li.querySelector('.proof-status'), btn: li.querySelector('.proof-start'), p };
    });
  }

  buildFactory() {
    const list = $('#factory');
    list.innerHTML = '';
    this.factoryEls = FACTORY.map((f, i) => {
      const li = document.createElement('li');
      li.className = 'tier';
      li.innerHTML = `
        <div class="tier-icon">${f.name}</div>
        <div class="tier-body">
          <div class="tier-count"><span class="tier-count-num"></span><span class="tier-bought"></span></div>
          <div class="tier-prod"></div>
        </div>
        <button type="button" class="buy" data-factory="${i}"><span>購入</span><small class="buy-cost"></small></button>`;
      list.appendChild(li);
      return {
        li,
        count: li.querySelector('.tier-count-num'),
        bought: li.querySelector('.tier-bought'),
        prod: li.querySelector('.tier-prod'),
        buy: li.querySelector('.buy'),
        cost: li.querySelector('.buy-cost'),
      };
    });
  }

  buildIntegerUpgrades() {
    const list = $('#integer-upgrades');
    list.innerHTML = '';
    this.integerUpgradeEls = INTEGER_UPGRADES.map((u) => {
      const li = document.createElement('li');
      li.className = 'upgrade';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${u.name}</div>
          <div class="upgrade-desc">${u.desc}</div>
          ${u.proofs2 ? `<div class="upgrade-req">必要：整数の証明 ${u.proofs2} つ</div>` : ''}
        </div>
        <button type="button" class="buy" data-int-upgrade="${u.id}"></button>`;
      list.appendChild(li);
      return { li, buy: li.querySelector('.buy'), u };
    });
  }

  buildIntegerRepeatables() {
    const list = $('#integer-repeatables');
    list.innerHTML = '';
    this.integerRepeatableEls = INTEGER_REPEATABLES.map((r) => {
      const li = document.createElement('li');
      li.className = 'upgrade';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${r.name} <span class="upgrade-level"></span></div>
          <div class="upgrade-desc">${r.desc}（買うたびに重なる）</div>
        </div>
        <button type="button" class="buy" data-int-repeatable="${r.id}"></button>`;
      list.appendChild(li);
      return { li, buy: li.querySelector('.buy'), level: li.querySelector('.upgrade-level'), r };
    });
  }

  buildProofs3() {
    const list = $('#proofs3');
    list.innerHTML = '';
    this.proof3Els = PROOFS3.map((p) => {
      const li = document.createElement('li');
      li.className = 'proof';
      li.innerHTML = `
        <div class="proof-head">
          <span class="proof-name">${p.name}</span>
          <span class="proof-status"></span>
        </div>
        <div class="proof-line"><b>制約</b>　${p.rule}</div>
        <div class="proof-line"><b>目標</b>　所持している整数 1e${p.goal}</div>
        <div class="proof-line"><b>定理</b>　${p.reward}</div>
        <button type="button" class="proof-start" data-proof3="${p.id}">挑戦する</button>`;
      list.appendChild(li);
      return { li, status: li.querySelector('.proof-status'), btn: li.querySelector('.proof-start'), p };
    });
  }

  buildAlloc() {
    const list = $('#alloc-list');
    list.innerHTML = '';
    this.allocEls = ALLOC_TARGETS.map((t, i) => {
      const li = document.createElement('li');
      li.className = 'alloc-row';
      li.innerHTML = `
        <div class="alloc-swatch"></div>
        <div class="alloc-info">
          <div class="alloc-name">${t.name}</div>
          <div class="alloc-effect"></div>
        </div>
        <button type="button" class="alloc-step" data-alloc="${i}" data-step="-1">−</button>
        <span class="alloc-num"></span>
        <button type="button" class="alloc-step" data-alloc="${i}" data-step="1">＋</button>`;
      list.appendChild(li);
      return {
        effect: li.querySelector('.alloc-effect'),
        num: li.querySelector('.alloc-num'),
        minus: li.querySelector('[data-step="-1"]'),
        plus: li.querySelector('[data-step="1"]'),
      };
    });
  }

  buildResearch() {
    const list = $('#research');
    list.innerHTML = '';
    this.researchEls = RESEARCH.map((r) => {
      const li = document.createElement('li');
      li.className = 'research-item';
      li.innerHTML = `
        <div class="research-body">
          <div class="research-name">${r.name}</div>
          <div class="research-desc">${r.desc}</div>
          <div class="research-time"></div>
          <div class="bar hidden"><div class="bar-fill"></div></div>
        </div>
        <button type="button" class="buy" data-research="${r.id}"></button>`;
      list.appendChild(li);
      return {
        li, r,
        time: li.querySelector('.research-time'),
        bar: li.querySelector('.bar'),
        fill: li.querySelector('.bar-fill'),
        buy: li.querySelector('.buy'),
      };
    });
  }

  buildFracTree() {
    const tree = $('#frac-tree');
    tree.innerHTML = '';
    this.fracEls = [];
    for (const b of FRACTION_BRANCHES) {
      const div = document.createElement('div');
      div.className = 'frac-branch';
      div.innerHTML = `<div class="frac-branch-name">${b.name}</div><ul class="frac-branch-list"></ul>`;
      const ul = div.querySelector('ul');
      for (const u of FRACTION_UPGRADES.filter((x) => x.branch === b.id)) {
        const li = document.createElement('li');
        li.className = 'frac-node';
        li.innerHTML = `
          <div class="upgrade-body">
            <div class="upgrade-name">${u.name}</div>
            <div class="upgrade-desc">${u.desc}</div>
          </div>
          <button type="button" class="buy" data-frac="${u.id}"></button>`;
        ul.appendChild(li);
        this.fracEls.push({ li, buy: li.querySelector('.buy'), u });
      }
      tree.appendChild(div);
    }
  }

  buildLayer4() {
    // 数直線：目盛りの絵と、区間の一覧
    const ruler = $('#line-ruler');
    ruler.innerHTML = [...LINE_SEGMENTS].sort((a, b) => a.pos - b.pos)
      .map((g) => `<div class="line-seg" data-seg-cell="${g.id}"><span>${g.name}</span></div>`).join('')
      .replace(/(<div class="line-seg" data-seg-cell="p1">)/, '<div class="line-zero">0</div>$1');
    const list = $('#line-list');
    list.innerHTML = '';
    this.lineEls = [...LINE_SEGMENTS].sort((a, b) => Math.abs(a.pos) - Math.abs(b.pos) || b.pos - a.pos).map((g) => {
      const li = document.createElement('li');
      li.className = 'upgrade line-item';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${g.name} <span class="line-value">${g.value}</span></div>
          <div class="upgrade-desc">${g.range}：${g.effect}</div>
          <div class="upgrade-req"></div>
        </div>
        <button type="button" class="buy" data-seg="${g.id}"></button>`;
      list.appendChild(li);
      return { li, g, req: li.querySelector('.upgrade-req'), buy: li.querySelector('.buy'), cell: ruler.querySelector(`[data-seg-cell="${g.id}"]`) };
    });
    // 無理数の強化
    const irr = $('#irr-upgrades');
    irr.innerHTML = '';
    this.irrEls = IRRATIONAL_UPGRADES.map((u) => {
      const li = document.createElement('li');
      li.className = 'upgrade';
      li.innerHTML = `
        <div class="upgrade-body">
          <div class="upgrade-name">${u.name}</div>
          <div class="upgrade-desc">${u.desc}</div>
          ${u.proofs4 ? `<div class="upgrade-req">必要：実数の証明 ${u.proofs4} つ</div>` : ''}
        </div>
        <button type="button" class="buy" data-irr="${u.id}"></button>`;
      irr.appendChild(li);
      return { li, buy: li.querySelector('.buy'), u };
    });
    // 小数の強化（系統図）
    const tree = $('#dec-tree');
    tree.innerHTML = '';
    this.decEls = [];
    for (const b of DECIMAL_BRANCHES) {
      const div = document.createElement('div');
      div.className = 'frac-branch';
      div.innerHTML = `<div class="frac-branch-name">${b.name}</div><ul class="frac-branch-list"></ul>`;
      const ul = div.querySelector('ul');
      for (const u of DECIMAL_UPGRADES.filter((x) => x.branch === b.id)) {
        const li = document.createElement('li');
        li.className = 'frac-node';
        li.innerHTML = `
          <div class="upgrade-body">
            <div class="upgrade-name">${u.name}</div>
            <div class="upgrade-desc">${u.desc}</div>
          </div>
          <button type="button" class="buy" data-dec="${u.id}"></button>`;
        ul.appendChild(li);
        this.decEls.push({ li, buy: li.querySelector('.buy'), u });
      }
      tree.appendChild(div);
    }
    // 実数の証明
    const pl = $('#proofs4');
    pl.innerHTML = '';
    this.proof4Els = PROOFS4.map((p) => {
      const li = document.createElement('li');
      li.className = 'proof';
      li.innerHTML = `
        <div class="proof-head">
          <span class="proof-name">${p.name}</span>
          <span class="proof-status"></span>
        </div>
        <div class="proof-line"><b>制約</b>　${p.rule}</div>
        <div class="proof-line"><b>目標</b>　所持している分数 1e${p.goal}</div>
        <div class="proof-line"><b>定理</b>　${p.reward}</div>
        <button type="button" class="proof-start" data-proof4="${p.id}">挑戦する</button>`;
      pl.appendChild(li);
      return { li, status: li.querySelector('.proof-status'), btn: li.querySelector('.proof-start'), p };
    });
  }

  bindLayer4Events() {
    const save = () => { this.game.save(); this.render(); };
    $('#layer4-btn').addEventListener('click', () => {
      const gain = decimalGain(this.state);
      if (gain.isZero()) return;
      const first = this.state.reals === 0;
      const ok = window.confirm(first
        ? `実数へ拡張すると、第 1〜3 層（分数・分数の強化・研究・配分・有理数の証明を含む）がすべてリセットされます。\n代わりに「小数」を ${format(gain)} 個手に入れ、数直線の開拓・級数・小数の強化に使えます。\n拡張しますか？`
        : `実数へ拡張しますか？（小数 +${format(gain)}）\n第 1〜3 層がリセットされます。`);
      if (!ok) return;
      realExpand(this.state);
      this.allocDraft = null;
      this.game.save();
      this.toast(first ? `無限に続く小数の発見！\n数の世界が「実数」へ広がった。小数 +${format(gain)}` : `実数への拡張！ 小数 +${format(gain)}`, first ? 4000 : 2500);
      this.showTab(first ? 'decimals' : 'count');
    });
    $('#line-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seg]');
      if (btn && exploreSegment(this.state, btn.dataset.seg)) {
        const g = LINE_SEGMENTS.find((x) => x.id === btn.dataset.seg);
        this.toast(`${g.name}（${g.value}）を見つけた！\n${g.effect}`, 3000);
        save();
      }
    });
    $('#series-term').addEventListener('click', () => { if (buySeriesTerm(this.state)) save(); });
    $('#series-first').addEventListener('click', () => { if (buySeriesFirst(this.state)) save(); });
    $('#root-start').addEventListener('click', () => {
      if (!window.confirm(`開平の周を始めますか？\n第 4 層の今の周がやり直しになり（小数はもらえません）、有理数の拡張で得られる分数が ^${rootPower(this.state).toFixed(2)} になります。\n分数を 1e${ROOT_MIN} より伸ばしてから終えると、無理数がもらえます。`)) return;
      if (startRoot(this.state)) {
        this.game.save();
        this.showTab('count');
      }
    });
    $('#root-finish').addEventListener('click', () => {
      const reward = rootReward(this.state);
      if (!window.confirm(`開平の周を終えますか？\n無理数 +${format(reward)}\n第 4 層の今の周がやり直しになります。`)) return;
      const gain = finishRoot(this.state);
      this.toast(gain > 0 ? `開平の周を終えた。無理数 +${format(gain)}` : '開平の周を終えた（自己ベストを超えなかったので、無理数は増えない）', 3000);
      save();
    });
    $('#irr-upgrades').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-irr]');
      if (btn && buyIrrUpgrade(this.state, btn.dataset.irr)) save();
    });
    $('#dec-tree').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dec]');
      if (btn && buyDecUpgrade(this.state, btn.dataset.dec)) save();
    });
    $('#auto-rational-toggle').addEventListener('click', () => {
      this.state.autoRational = !this.state.autoRational;
      this.render();
    });
    $('#auto-frac-up-toggle').addEventListener('click', () => {
      this.state.autoFracUp = !this.state.autoFracUp;
      this.render();
    });
    $('#proofs4').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof4]');
      if (!btn) return;
      const p = PROOFS4.find((x) => x.id === btn.dataset.proof4);
      if (!window.confirm(`実数の証明「${p.name}」を始めますか？\n第 4 層の今の周がやり直しになり、小数はもらえません。\n制約：${p.rule}\n目標：所持している分数 1e${p.goal}`)) return;
      if (startProof4(this.state, p.id)) {
        this.allocDraft = null;
        this.game.save();
        this.showTab('count');
      }
    });
    $('#proof4-abandon').addEventListener('click', () => {
      const p = activeProof4(this.state);
      if (!p || !window.confirm(`実数の証明「${p.name}」をやめますか？\n第 4 層の今の周がやり直しになり、小数はもらえません。`)) return;
      abandonProof4(this.state);
      save();
    });
  }

  bindEvents() {
    this.bindLayer4Events();
    // 購入ボタン：タップで 1 回、長押しで連続購入
    const tiers = $('#tiers');
    let repeatTimer = null;
    const stopRepeat = () => {
      clearTimeout(repeatTimer);
      clearInterval(repeatTimer);
      repeatTimer = null;
    };
    tiers.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('[data-tier]');
      if (!btn) return;
      const i = Number(btn.dataset.tier);
      stopRepeat();
      repeatTimer = setTimeout(() => {
        repeatTimer = setInterval(() => {
          this.buy(i);
          this.render();
        }, 70);
      }, 350);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => tiers.addEventListener(ev, stopRepeat));
    $('#main').addEventListener('scroll', stopRepeat, { passive: true });
    tiers.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tier]');
      if (!btn) return;
      this.buy(Number(btn.dataset.tier));
      this.render();
    });

    document.querySelectorAll('[data-buymode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.buyMode = btn.dataset.buymode;
        this.render();
      });
    });

    document.querySelectorAll('[data-automode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.automode;
        this.state.auto = mode !== 'off';
        if (mode !== 'off') this.state.autoMode = mode;
        this.render();
      });
    });
    document.querySelectorAll('[data-carrymode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.autoCarryMode = btn.dataset.carrymode;
        this.render();
      });
    });
    const amount = $('#carry-amount');
    const time = $('#carry-time');
    amount.addEventListener('change', () => {
      const v = Number(amount.value);
      if (v > 0) this.state.autoCarryAmount = v;
      this.render();
    });
    time.addEventListener('change', () => {
      const v = Math.floor(Number(time.value));
      if (v >= 1) this.state.autoCarryTime = v;
      this.render();
    });

    $('#auto-carry-toggle').addEventListener('click', () => {
      this.state.autoCarry = !this.state.autoCarry;
      this.render();
    });

    $('#carry').addEventListener('click', () => {
      const gain = digitsOnCarry(this.state);
      if (gain.isZero()) return;
      const first = this.state.carries === 0;
      if (first) {
        const ok = window.confirm(
          `繰り上がると、数とすべての道具がリセットされます。\n代わりに「桁」を ${format(gain)} 個手に入れ、永続的な強化に使えます。\n繰り上がりますか？`,
        );
        if (!ok) return;
      }
      carry(this.state);
      this.game.save();
      this.toast(first
        ? `零の発見！\nまとまった数を「位」で表せるようになった。桁 +${format(gain)}`
        : `繰り上がり！ 桁 +${format(gain)}`, first ? 4000 : 2500);
      this.render();
    });

    $('#repeatables').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-repeatable]');
      if (!btn) return;
      const id = btn.dataset.repeatable;
      const ok = this.state.repeatBuyMode === 'max' ? buyRepeatableMax(this.state, id) > 0 : buyRepeatable(this.state, id);
      if (ok) {
        this.game.save();
        this.render();
      }
    });

    $('#proofs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof]');
      if (!btn) return;
      const p = PROOFS.find((x) => x.id === btn.dataset.proof);
      const ok = window.confirm(
        `「${p.name}」の証明を始めますか？\n今の周はリセットされ、桁はもらえません。\n制約：${p.rule}`,
      );
      if (!ok) return;
      if (startProof(this.state, p.id)) {
        this.game.save();
        this.showTab('count');
      }
    });
    $('#proofs2').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof2]');
      if (!btn) return;
      const p = PROOFS2.find((x) => x.id === btn.dataset.proof2);
      const ok = window.confirm(
        `整数の証明「${p.name}」を始めますか？\n第 1 層がリセットされ、整数はもらえません。\n制約：${p.rule}\n目標：所持している桁 1e${p.goal}`,
      );
      if (!ok) return;
      if (startProof2(this.state, p.id)) {
        this.game.save();
        this.showTab('count');
      }
    });
    $('#proof2-abandon').addEventListener('click', () => {
      const p = activeProof2(this.state);
      if (!p) return;
      if (!window.confirm(`整数の証明「${p.name}」をやめますか？\n第 1 層がリセットされ、整数はもらえません。`)) return;
      abandonProof2(this.state);
      this.game.save();
      this.render();
    });
    $('#proof-complete').addEventListener('click', () => {
      const p = activeProof(this.state);
      if (!p || !proofGoalReached(this.state)) return;
      completeProof(this.state);
      this.game.save();
      this.toast(`証明完成！ 定理「${p.name}」\n${p.reward}`, 4000);
      this.render();
    });
    $('#proof-abandon').addEventListener('click', () => {
      const p = activeProof(this.state);
      if (!p) return;
      if (!window.confirm(`「${p.name}」の証明をやめますか？\n今の周はリセットされ、桁はもらえません。`)) return;
      abandonProof(this.state);
      this.game.save();
      this.render();
    });

    $('#expand-btn').addEventListener('click', () => {
      const gain = expandGain(this.state);
      if (gain.isZero() || this.state.proof) return;
      const ok = window.confirm(this.state.expansions === 0 && this.state.rationals === 0
        ? `拡張すると、数・道具・桁・桁の強化・繰り返し強化・証明がすべてリセットされます。\n代わりに「整数」を ${format(gain)} 個手に入れ、負の数の工場などに使えます。\n拡張しますか？`
        : `拡張しますか？（整数 +${format(gain)}）`);
      if (!ok) return;
      const first = this.state.expansions === 0 && this.state.rationals === 0;
      expand(this.state);
      this.game.save();
      this.toast(first ? `負の数の発見！\n数の世界が「整数」へ広がった。整数 +${format(gain)}` : `拡張！ 整数 +${format(gain)}`, first ? 4000 : 2500);
      this.showTab(first ? 'integers' : 'count');
    });
    $('#factory').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-factory]');
      if (!btn) return;
      const i = Number(btn.dataset.factory);
      const ok = this.state.factoryBuyMode === 'max' ? buyFactoryMax(this.state, i) > 0 : buyFactory(this.state, i);
      if (ok) this.render();
    });
    $('#integer-upgrades').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-int-upgrade]');
      if (!btn) return;
      if (buyIntegerUpgrade(this.state, btn.dataset.intUpgrade)) {
        this.game.save();
        this.render();
      }
    });
    document.querySelectorAll('[data-repmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.repeatBuyMode = btn.dataset.repmode;
        this.render();
      });
    });
    document.querySelectorAll('[data-intrepmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.intRepeatBuyMode = btn.dataset.intrepmode;
        this.render();
      });
    });
    document.querySelectorAll('[data-factorymode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.factoryBuyMode = btn.dataset.factorymode;
        this.render();
      });
    });
    $('#integer-repeatables').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-int-repeatable]');
      if (!btn) return;
      const id = btn.dataset.intRepeatable;
      const ok = this.state.intRepeatBuyMode === 'max' ? buyIntegerRepeatableMax(this.state, id) > 0 : buyIntegerRepeatable(this.state, id);
      if (ok) {
        this.game.save();
        this.render();
      }
    });
    $('#auto-digit-up-toggle').addEventListener('click', () => {
      this.state.autoDigitUpgrades = !this.state.autoDigitUpgrades;
      this.render();
    });
    $('#auto-expand-toggle').addEventListener('click', () => {
      this.state.autoExpand = !this.state.autoExpand;
      this.render();
    });

    $('#layer3-btn').addEventListener('click', () => {
      const gain = fractionGain(this.state);
      if (gain.isZero()) return;
      const first = this.state.rationals === 0;
      const ok = window.confirm(first
        ? `有理数へ拡張すると、第 1 層と第 2 層（整数・工場・負のエネルギー・整数の強化・整数の証明を含む）がすべてリセットされます。\n代わりに「分数」を ${format(gain)} 個手に入れ、比の配分・研究・分数の強化に使えます。\n拡張しますか？`
        : `有理数へ拡張しますか？（分数 +${format(gain)}）\n第 1・2 層がリセットされます。`);
      if (!ok) return;
      rationalExpand(this.state);
      this.allocDraft = null;
      this.game.save();
      this.toast(first ? `分数の発見！\n数の世界が「有理数」へ広がった。分数 +${format(gain)}` : `有理数の拡張！ 分数 +${format(gain)}`, first ? 4000 : 2500);
      this.showTab(first ? 'fractions' : 'count');
    });
    $('#alloc-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-alloc]');
      if (!btn || !canChangeAlloc(this.state)) return;
      const i = Number(btn.dataset.alloc);
      const step = Number(btn.dataset.step);
      const draft = this.allocDraft ?? [...this.state.alloc];
      const left = denominator(this.state) - draft.reduce((a, b) => a + b, 0);
      if (step < 0 && draft[i] <= 0) return;
      if (step > 0 && left <= 0) return;
      draft[i] += step;
      this.allocDraft = draft;
      this.render();
    });
    $('#alloc-reset').addEventListener('click', () => {
      this.allocDraft = null;
      this.render();
    });
    $('#alloc-apply').addEventListener('click', () => {
      const d = this.allocDraft;
      if (!d) return;
      const ok = window.confirm(`配分を ${d.join(' : ')} に変えますか？\n第 3 層の今の周がやり直しになります（整数・工場・負のエネルギー・整数の強化がリセットされ、分数はもらえません）。`);
      if (!ok) return;
      if (setAlloc(this.state, d)) {
        this.allocDraft = null;
        this.game.save();
        this.toast('配分を変えた。第 3 層の周をやり直す');
      }
      this.render();
    });
    $('#research').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-research]');
      if (!btn) return;
      if (startResearch(this.state, btn.dataset.research)) {
        this.game.save();
        this.render();
      }
    });
    $('#frac-tree').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-frac]');
      if (!btn) return;
      if (buyFracUpgrade(this.state, btn.dataset.frac)) {
        this.allocDraft = null;
        this.game.save();
        this.render();
      }
    });
    $('#auto-factory-toggle').addEventListener('click', () => {
      this.state.autoFactory = !this.state.autoFactory;
      this.render();
    });
    $('#auto-int-up-toggle').addEventListener('click', () => {
      this.state.autoIntUpgrades = !this.state.autoIntUpgrades;
      this.render();
    });
    $('#proofs3').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-proof3]');
      if (!btn) return;
      const p = PROOFS3.find((x) => x.id === btn.dataset.proof3);
      const ok = window.confirm(
        `有理数の証明「${p.name}」を始めますか？\n第 3 層の今の周がやり直しになり、分数はもらえません。\n制約：${p.rule}\n目標：所持している整数 1e${p.goal}`,
      );
      if (!ok) return;
      if (startProof3(this.state, p.id)) {
        this.allocDraft = null;
        this.game.save();
        this.showTab('count');
      }
    });
    $('#proof3-abandon').addEventListener('click', () => {
      const p = activeProof3(this.state);
      if (!p) return;
      if (!window.confirm(`有理数の証明「${p.name}」をやめますか？\n第 3 層の今の周がやり直しになり、分数はもらえません。`)) return;
      abandonProof3(this.state);
      this.game.save();
      this.render();
    });

    $('#upgrades').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-upgrade]');
      if (!btn) return;
      if (buyUpgrade(this.state, btn.dataset.upgrade)) {
        this.game.save();
        this.render();
      }
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this.showTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-subtabs]').forEach((nav) => {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sub]');
        if (btn) this.showSub(nav.dataset.subtabs, btn.dataset.sub);
      });
    });

    $('#save-now').addEventListener('click', () => {
      this.game.save();
      this.toast('保存しました');
    });
    $('#export').addEventListener('click', async () => {
      const text = this.game.exportSave();
      const area = $('#save-text');
      area.value = text;
      area.classList.remove('hidden');
      area.select();
      try {
        await navigator.clipboard.writeText(text);
        this.toast('セーブデータをコピーしました');
      } catch {
        this.toast('下の文字列をコピーして保管してください');
      }
    });
    $('#import').addEventListener('click', () => {
      const area = $('#save-text');
      if (area.classList.contains('hidden') || !area.value.trim()) {
        area.value = '';
        area.placeholder = 'ここにセーブデータを貼り付けて、もう一度「読み込み」を押してください';
        area.classList.remove('hidden');
        area.focus();
        return;
      }
      if (!window.confirm('今のデータを上書きして読み込みますか？')) return;
      if (this.game.importSave(area.value.trim())) {
        area.value = '';
        area.classList.add('hidden');
        this.toast('読み込みました');
        this.showTab('count');
      } else {
        this.toast('読み込めませんでした。文字列を確認してください');
      }
    });
    $('#hard-reset').addEventListener('click', () => {
      if (!window.confirm('すべての進行状況を消して、最初からやり直しますか？')) return;
      if (!window.confirm('本当に消しますか？元に戻せません。')) return;
      this.game.hardReset();
      this.toast('最初からやり直します');
      this.showTab('count');
    });
  }

  buy(i) {
    return buyByMode(this.state, i);
  }

  // 一度出たタブは記録して、以降は出したままにする
  tabSeen(name, visibleNow) {
    const s = this.state;
    if (!s.seenTabs) s.seenTabs = {};
    if (visibleNow) s.seenTabs[name] = true;
    return !!s.seenTabs[name];
  }

  // 今見ている場所（タブとサブメニュー）。スクロール位置を覚えるときの鍵
  viewKey() {
    const tab = document.querySelector('[data-tab].active')?.dataset.tab;
    return `${tab}:${this.subTab[tab] ?? ''}`;
  }

  // 切り替える前のスクロール位置を覚え、切り替えた先の位置に戻す
  switchView(change) {
    const main = $('#main');
    this.scrollPos[this.viewKey()] = main.scrollTop;
    change();
    this.render();
    main.scrollTop = this.scrollPos[this.viewKey()] ?? 0;
  }

  showTab(name) {
    this.switchView(() => {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
      document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('active', p.dataset.panel === name));
    });
  }

  showSub(tab, sub) {
    this.switchView(() => {
      this.subTab[tab] = sub;
    });
  }

  // サブメニューを出すかどうか（まだ開いていないものは隠す）
  subVisible(tab, sub) {
    const s = this.state;
    if (tab === 'digits' && sub === 'rep') return REPEATABLES.some((r) => repeatableState(s, r) !== 'locked');
    if (tab === 'proofs' && sub === 'p1') return true;
    if (tab === 'proofs' && sub === 'p2') return proofs2Available(s) || s.rationals > 0;
    if (tab === 'proofs' && sub === 'p3') return proofs3Available(s);
    if (tab === 'proofs' && sub === 'p4') return proofs4Available(s);
    return true;
  }

  // サブメニューの表示。「次の層へ」は拡張できるときに印を付ける
  renderSubtabs() {
    const s = this.state;
    const ready = {
      digits: canExpand(s) && !s.proof && !s.proof2,
      integers: canRationalExpand(s),
      fractions: canRealExpand(s),
      decimals: false,
    };
    document.querySelectorAll('[data-subtabs]').forEach((nav) => {
      const tab = nav.dataset.subtabs;
      const buttons = [...nav.querySelectorAll('[data-sub]')];
      const visible = buttons.filter((b) => this.subVisible(tab, b.dataset.sub));
      if (!visible.some((b) => b.dataset.sub === this.subTab[tab])) this.subTab[tab] = visible[0]?.dataset.sub;
      // 1 つしかなければサブメニュー自体を隠す
      nav.classList.toggle('hidden', visible.length <= 1);
      buttons.forEach((b) => {
        b.classList.toggle('hidden', !visible.includes(b));
        b.classList.toggle('active', b.dataset.sub === this.subTab[tab]);
        b.classList.toggle('ready', b.dataset.sub === 'next' && !!ready[tab]);
      });
      document.querySelectorAll(`[data-sub-panel^="${tab}:"]`).forEach((p) => {
        p.classList.toggle('hidden', p.dataset.subPanel !== `${tab}:${this.subTab[tab]}`);
      });
    });
  }

  toast(text, ms = 2500) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // ---------- 更新 ----------

  // 表示中のタブが属する層に合わせて、画面のテーマ（黒板・帳簿など）を切り替える。
  // 設定タブは、今いる層のテーマ
  applyTheme() {
    const active = document.querySelector('[data-tab].active')?.dataset.tab;
    const current = this.state.reals > 0 ? '4' : this.state.rationals > 0 ? '3' : this.state.expansions > 0 ? '2' : '1';
    const layer = TAB_LAYER[active] ?? current;
    if (document.body.dataset.layer === layer) return;
    document.body.dataset.layer = layer;
    const color = getComputedStyle(document.body).getPropertyValue(layer === '1' ? '--frame-dark' : layer === '2' ? '--surface' : layer === '4' ? '--frame' : '--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color || '#1f3a2e');
  }

  render() {
    const s = this.state;
    this.applyTheme();
    this.renderSubtabs();
    $('#count').textContent = format(s.count.floor());
    $('#rate').textContent = `+${format(countPerSec(s), 1)} /秒`;

    this.renderProofBanner();
    this.renderGoal();
    this.renderTiers();

    // 素数を使うモードは「素数の輝き」を取ってから出す
    const primeOn = has(s, 'prime');
    if (!primeOn && s.buyMode === 'prime') s.buyMode = 'one';
    if (!primeOn && s.autoMode === 'prime') s.autoMode = 'max';
    document.querySelector('[data-buymode="prime"]').classList.toggle('hidden', !primeOn);
    document.querySelector('[data-automode="prime"]').classList.toggle('hidden', !primeOn);
    document.querySelectorAll('[data-buymode]').forEach((b) => b.classList.toggle('active', b.dataset.buymode === s.buyMode));
    $('#auto-row').classList.toggle('hidden', !hasAnyAuto(s));
    const autoActive = s.auto ? s.autoMode : 'off';
    document.querySelectorAll('[data-automode]').forEach((b) => b.classList.toggle('active', b.dataset.automode === autoActive));
    this.renderAutoCarry();
    document.querySelectorAll('[data-repmode]').forEach((b) => b.classList.toggle('active', b.dataset.repmode === s.repeatBuyMode));
    const autoCarryBtn = $('#auto-carry-toggle');
    autoCarryBtn.classList.toggle('hidden', !autoCarryAvailable(s));
    autoCarryBtn.classList.toggle('on', s.autoCarry);
    autoCarryBtn.textContent = `自動繰り上がり ${s.autoCarry ? 'ON' : 'OFF'}`;

    // 桁タブは一度でも繰り上がれるようになったら出す
    const digitsTab = document.querySelector('[data-tab="digits"]');
    digitsTab.classList.toggle('hidden', !this.tabSeen('digits', s.carries > 0 || canCarry(s)));
    digitsTab.classList.toggle('badge', s.carries > 0 && UPGRADES.some((u) => upgradeState(s, u) === 'affordable'));

    const intTab = document.querySelector('[data-tab="integers"]');
    intTab.classList.toggle('hidden', !this.tabSeen('integers', layer2Visible(s)));
    intTab.classList.toggle('badge', s.expansions > 0 && INTEGER_UPGRADES.some((u) => integerUpgradeState(s, u) === 'affordable'));
    if (document.querySelector('[data-panel="integers"]').classList.contains('active')) this.renderIntegers();

    const proofsTab = document.querySelector('[data-tab="proofs"]');
    const fracTab = document.querySelector('[data-tab="fractions"]');
    fracTab.classList.toggle('hidden', !this.tabSeen('fractions', s.rationals > 0));
    fracTab.classList.toggle('badge', s.rationals > 0 && !s.research.current
      && RESEARCH.some((r) => researchState(s, r) === 'affordable'));
    if (document.querySelector('[data-panel="fractions"]').classList.contains('active')) this.renderFractions();

    const decTab = document.querySelector('[data-tab="decimals"]');
    decTab.classList.toggle('hidden', !this.tabSeen('decimals', s.reals > 0));
    decTab.classList.toggle('badge', s.reals > 0 && DECIMAL_UPGRADES.some((u) => decUpgradeState(s, u) === 'affordable'));
    if (document.querySelector('[data-panel="decimals"]').classList.contains('active')) this.renderDecimals();

    proofsTab.classList.toggle('hidden', !this.tabSeen('proofs', proofsAvailable(s) || proofs2Available(s) || proofs3Available(s)));
    proofsTab.classList.toggle('badge', proofsAvailable(s) && !s.proof && PROOFS.some((p) => !proven(s, p.id) && proofUnlocked(s, p.id)) && provenCount(s) === 0);

    if (document.querySelector('[data-panel="digits"]').classList.contains('active')) this.renderDigits();
    if (document.querySelector('[data-panel="proofs"]').classList.contains('active')) this.renderProofs();
    if (document.querySelector('[data-panel="settings"]').classList.contains('active')) this.renderStats();
  }

  renderAutoCarry() {
    const s = this.state;
    const show = autoCarryAvailable(s) && s.autoCarry;
    $('#auto-carry-row').classList.toggle('hidden', !show);
    $('#carry-note').classList.toggle('hidden', !show);
    if (!show) return;
    document.querySelectorAll('[data-carrymode]').forEach((b) => b.classList.toggle('active', b.dataset.carrymode === s.autoCarryMode));
    $('#carry-amount-wrap').classList.toggle('hidden', s.autoCarryMode !== 'amount');
    $('#carry-time-wrap').classList.toggle('hidden', s.autoCarryMode !== 'time');
    // 入力中は上書きしない
    const amount = $('#carry-amount');
    const time = $('#carry-time');
    if (document.activeElement !== amount) amount.value = String(s.autoCarryAmount);
    if (document.activeElement !== time) time.value = String(s.autoCarryTime);
    let note;
    if (s.autoCarryMode === 'amount') note = `得られる桁が所持している桁の ${s.autoCarryAmount} 倍以上になったら繰り上がる`;
    else if (s.autoCarryMode === 'time') note = `1 周が ${s.autoCarryTime} 秒になったら繰り上がる`;
    else {
      const guard = autoCarryGuardTime(s);
      note = '桁の獲得効率が下がり始めたら繰り上がる。'
        + (guard === null ? '上がり続ける場合も、一定時間で繰り上がる' : `上がり続けても、この周の ${fmtTime(guard)} で繰り上がる`);
    }
    if (s.proof) note = '証明中は自動繰り上がりが止まる';
    $('#carry-note').textContent = note;
  }

  renderProofBanner() {
    const s = this.state;
    $('#root-banner').classList.toggle('hidden', !s.rootRun);
    if (s.rootRun) {
      $('#root-banner-power').textContent = rootPower(s).toFixed(2);
      const peak = Math.max(0, s.rootPeak);
      const next = irrationalsFor(Math.max(peak, s.rootBest)) + 1;
      $('#root-banner-text').textContent = `この周の分数の最高 1e${Math.floor(peak)}（自己ベスト 1e${Math.floor(s.rootBest)}）`;
      $('#root-banner-bar').style.width = `${Math.min(100, (peak / Math.max(ROOT_MIN, s.rootBest + 20)) * 100)}%`;
      const reward = rootReward(s);
      $('#root-banner-reward').textContent = peak < ROOT_MIN ? `分数 1e${ROOT_MIN} から無理数がもらえる` : `今終えると 無理数 +${format(reward)}`;
      void next;
    }
    const p4 = activeProof4(s);
    $('#proof4-banner').classList.toggle('hidden', !p4);
    if (p4) {
      $('#proof4-banner-name').textContent = p4.name;
      $('#proof4-banner-rule').textContent = `制約：${p4.rule}`;
      const l4 = Math.max(0, s.fractions.add(1).log10());
      $('#proof4-banner-text').textContent = `所持している分数 ${format(s.fractions)} / 1e${p4.goal}`;
      $('#proof4-banner-bar').style.width = `${Math.min(100, (l4 / p4.goal) * 100)}%`;
    }
    const p3 = activeProof3(s);
    $('#proof3-banner').classList.toggle('hidden', !p3);
    if (p3) {
      $('#proof3-banner-name').textContent = p3.name;
      $('#proof3-banner-rule').textContent = `制約：${p3.rule}`;
      const l3 = Math.max(0, s.integers.add(1).log10());
      $('#proof3-banner-text').textContent = `所持している整数 ${format(s.integers)} / 1e${p3.goal}`;
      $('#proof3-banner-bar').style.width = `${Math.min(100, (l3 / p3.goal) * 100)}%`;
    }
    const p2 = activeProof2(s);
    $('#proof2-banner').classList.toggle('hidden', !p2);
    if (p2) {
      $('#proof2-banner-name').textContent = p2.name;
      $('#proof2-banner-rule').textContent = `制約：${p2.rule}`;
      const l2 = Math.max(0, s.digits.log10());
      $('#proof2-banner-text').textContent = `所持している桁 ${format(s.digits)} / 1e${p2.goal}`;
      $('#proof2-banner-bar').style.width = `${Math.min(100, (l2 / p2.goal) * 100)}%`;
    }
    const p = activeProof(s);
    $('#proof-banner').classList.toggle('hidden', !p);
    if (!p) return;
    $('#proof-banner-name').textContent = p.name;
    $('#proof-banner-rule').textContent = `制約：${p.rule}`;
    const l = Math.max(0, s.runTotal.log10());
    $('#proof-banner-text').textContent = `この周で数えた合計 ${format(s.runTotal.floor())} / 1e${p.goal}`;
    $('#proof-banner-bar').style.width = `${Math.min(100, (l / p.goal) * 100)}%`;
    $('#proof-complete').classList.toggle('hidden', !proofGoalReached(s));
  }

  renderProofs() {
    const s = this.state;
    if (proofs4Available(s)) {
      this.proof4Els.forEach(({ li, status, btn, p }) => {
        const done = proven4(s, p.id);
        const active = inProof4(s, p.id);
        li.classList.toggle('proven', done);
        li.classList.toggle('active', active);
        status.textContent = done ? '完成' : active ? '挑戦中' : '挑戦できる';
        btn.classList.toggle('hidden', done || active || !!s.proof4 || !!s.proof3 || !!s.proof2 || !!s.proof || s.rootRun);
      });
    }
    const show3 = proofs3Available(s);
    if (show3) {
      this.proof3Els.forEach(({ li, status, btn, p }) => {
        const done = proven3(s, p.id);
        const active = inProof3(s, p.id);
        li.classList.toggle('proven', done);
        li.classList.toggle('active', active);
        status.textContent = done ? '完成' : active ? '挑戦中' : '挑戦できる';
        btn.classList.toggle('hidden', done || active || !!s.proof3 || !!s.proof2 || !!s.proof);
      });
    }
    const can2 = proofs2Available(s);
    if (can2 || s.rationals > 0) {
      this.proof2Els.forEach(({ li, status, btn, p }) => {
        const done = !!s.proofs2[p.id];
        const active = inProof2(s, p.id);
        li.classList.toggle('proven', done);
        li.classList.toggle('active', active);
        status.textContent = done ? '完成' : active ? '挑戦中' : can2 ? '挑戦できる' : '整数へ拡張すると挑戦できる';
        btn.classList.toggle('hidden', done || active || !can2 || !!s.proof2 || !!s.proof);
      });
    }
    this.proofEls.forEach(({ li, status, btn, p }) => {
      const done = !!s.proofs[p.id];
      const active = inProof(s, p.id);
      const open = proofUnlocked(s, p.id);
      li.classList.toggle('proven', done);
      li.classList.toggle('active', active);
      li.classList.toggle('locked', !done && !open);
      status.textContent = done ? '完成' : active ? '挑戦中' : open ? '挑戦できる'
        : !proofsAvailable(s) ? '対数を取ると挑戦できる' : '前の証明を完成させると開く';
      btn.classList.toggle('hidden', done || active || !open || !!s.proof);
    });
  }

  renderGoal() {
    const s = this.state;
    const btn = $('#carry');
    if (s.proof) {
      // 証明中は繰り上がりではなく、上の証明の表示で目標を見せる
      btn.classList.add('hidden');
      $('#goal').classList.add('hidden');
      return;
    }
    const can = canCarry(s);
    btn.classList.toggle('hidden', !can);
    if (can) {
      const next = nextDigitAt(s);
      $('#carry-gain').textContent = next
        ? `桁 +${format(digitsOnCarry(s))}（次の +1 まで 合計 ${format(next)}）`
        : `桁 +${format(digitsOnCarry(s))}`;
      $('#goal').classList.add('hidden');
      return;
    }
    $('#goal').classList.remove('hidden');
    const l = Math.max(0, s.runTotal.log10());
    const pct = Math.min(100, (l / CARRY_LOG10) * 100);
    $('#goal-text').textContent = s.carries === 0
      ? `数えきれなくなりそうだ…（この周で数えた合計 ${format(s.runTotal.floor())} / 1e${CARRY_LOG10}）`
      : `繰り上がりまで：この周で数えた合計 ${format(s.runTotal.floor())} / 1e${CARRY_LOG10}`;
    $('#goal-bar').style.width = `${pct}%`;
  }

  // 購入数の整数論的な性質を短く表す
  numberNote(bought) {
    const s = this.state;
    if (bought <= 0) return '';
    const notes = [];
    if (has(s, 'prime') && isPrime(bought)) notes.push('素数');
    if (has(s, 'divisor')) notes.push(`約数${divisorCount(bought)}個`);
    if (has(s, 'perfect') && perfectPassed(bought) > 0) notes.push(`完全数${perfectPassed(bought)}`);
    return notes.length ? ` · ${notes.join(' · ')}` : '';
  }

  renderTiers() {
    const s = this.state;
    let shownLocked = false;
    TIERS.forEach((t, i) => {
      const el = this.tierEls[i];
      const unlocked = isTierUnlocked(s, i);
      // 「少ない道具」の証明中は、上の段を使えないことを 1 回だけ見せる
      if (!unlocked && inProof(s, 'fewTools') && i >= FEW_TOOLS_LIMIT) {
        if (i > FEW_TOOLS_LIMIT) {
          el.li.classList.add('hidden');
          return;
        }
        el.li.classList.remove('hidden');
        el.li.classList.add('locked');
        el.name.textContent = TIERS.slice(FEW_TOOLS_LIMIT).map((x) => x.name).join('・');
        el.icon.textContent = '×';
        el.mult.textContent = '';
        el.count.textContent = '';
        el.bought.textContent = '';
        el.prod.textContent = 'この証明では使えない';
        el.adapt.classList.add('hidden');
        el.buy.classList.add('hidden');
        return;
      }
      // 未解放の段は、次の 1 つだけ「？」で見せる
      if (!unlocked) {
        if (shownLocked) {
          el.li.classList.add('hidden');
          return;
        }
        shownLocked = true;
        el.li.classList.remove('hidden');
        el.li.classList.add('locked');
        el.name.textContent = '？？？';
        el.icon.textContent = '？';
        el.mult.textContent = '';
        el.count.textContent = '';
        el.bought.textContent = '';
        el.prod.textContent = `${TIERS[i - 1].name}を手に入れると現れる`;
        el.adapt.classList.add('hidden');
        el.buy.classList.add('hidden');
        return;
      }
      el.li.classList.remove('hidden', 'locked');
      el.name.textContent = t.name;
      el.icon.textContent = t.icon;
      el.buy.classList.remove('hidden');
      el.adapt.classList.remove('hidden');

      const tier = s.tiers[i];
      el.mult.textContent = `×${format(tierMult(s, i), 1)}`;
      el.count.textContent = format(tier.count.floor());
      el.bought.textContent = `購入 ${tier.bought}${this.numberNote(tier.bought)}`;
      const target = i === 0 ? '数' : TIERS[i - 1].name;
      el.prod.textContent = inProof(s, 'primeTheorem') && !isPrime(tier.bought)
        ? '停止中（購入数が素数でない）'
        : `毎秒 +${format(tierProduction(s, i), 1)} ${target}`;

      // 次の節目（高度合成数）
      const next = nextMilestone(tier.bought);
      const k = milestonesPassed(tier.bought);
      const prev = k === 0 ? 0 : HCN[k - 1];
      if (next === null) {
        el.adaptText.textContent = '節目をすべて通過';
        el.adaptBar.style.width = '100%';
      } else {
        el.adaptText.textContent = `節目 ${next} まで あと ${next - tier.bought}（×${milestoneFactor(s)}）`;
        el.adaptBar.style.width = `${((tier.bought - prev) / (next - prev)) * 100}%`;
      }

      let n;
      let cost;
      if (s.buyMode === 'max') {
        ({ n, cost } = maxAffordable(s, i));
        if (n === 0) {
          n = 1;
          cost = tierCost(i, tier.bought);
        }
      } else if (s.buyMode === 'milestone' && next !== null) {
        n = next - tier.bought;
        cost = bulkCost(i, tier.bought, n);
      } else if (s.buyMode === 'prime') {
        n = nextPrime(tier.bought) - tier.bought;
        cost = bulkCost(i, tier.bought, n);
      } else {
        n = 1;
        cost = tierCost(i, tier.bought);
      }
      const can = s.count.gte(cost);
      el.buy.classList.toggle('cant', !can);
      el.buyLabel.textContent = n > 1 ? `+${format(n)} 個` : '購入';
      el.buyCost.textContent = format(cost);
    });
  }

  renderDigits() {
    const s = this.state;
    $('#digits').textContent = format(s.digits);
    $('#digits-sub').innerHTML = `累計 ${format(s.digitsTotal)} 桁 → 数の生産 ×${format(digitBonus(s), 2)}<br>繰り上がり ${s.carries} 回`;
    this.upgradeEls.forEach(({ li, buy, u }) => {
      const st = upgradeState(s, u);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'locked');
      buy.classList.toggle('cant', st === 'expensive' || st === 'locked');
      buy.textContent = st === 'owned' ? '取得済み' : `${format(u.cost)} 桁`;
    });
    this.repeatableEls.forEach(({ li, buy, level: lvEl, r }) => {
      const st = repeatableState(s, r);
      li.classList.toggle('hidden', st === 'locked');
      lvEl.textContent = `Lv ${level(s, r.id)}`;
      buy.classList.toggle('cant', st !== 'affordable');
      const m = s.repeatBuyMode === 'max' ? repeatableMax(s, r.id) : { n: 0 };
      buy.textContent = m.n > 1 ? `+${m.n} Lv ${format(m.cost)} 桁` : `${format(repeatableCost(r, level(s, r.id), s))} 桁`;
    });
    // 進み具合は桁数（log10）で表す
    const goal = Big.from(EXPAND_DIGITS);
    const pct = Math.min(100, Math.max(0, s.digits.log10() / goal.log10()) * 100);
    $('#expand-text').textContent = `所持している桁 ${format(s.digits)} / ${format(goal)}`;
    $('#expand-bar').style.width = `${pct}%`;
    const ready = canExpand(s);
    $('#expand').classList.toggle('ready', ready);
    const expandBtn = $('#expand-btn');
    expandBtn.disabled = !ready || !!s.proof || !!s.proof2;
    expandBtn.textContent = s.proof2 ? `整数の証明中（目標 1e${activeProof2(s).goal} で自動で完成）`
      : !ready ? '拡張する' : s.proof ? '証明中は拡張できない' : `拡張する（整数 +${format(expandGain(s))}）`;
  }

  renderIntegers() {
    const s = this.state;
    $('#integers').textContent = format(s.integers);
    $('#integers-sub').innerHTML = `負のエネルギー ${format(negEnergy(s), 1)}<br>`
      + `→ 数の生産 ×${format(Big.fromLog10(negCountLog(s)), 1)}、得られる桁 ×${format(Big.fromLog10(negDigitLog(s)), 1)}<br>`
      + `→ 拡張で得られる整数 ×${format(Big.fromLog10(expandNegExponent(s) * negEffectLog(s)), 1)}（^${expandNegExponent(s)}）<br>`
      + (negEnergy(s).log10() > NEG_SOFTCAP ? `（1e${NEG_SOFTCAP} を超えた分は効き目が鈍る）<br>` : '')
      + `拡張 ${s.expansions} 回`;
    document.querySelectorAll('[data-factorymode]').forEach((b) => b.classList.toggle('active', b.dataset.factorymode === s.factoryBuyMode));
    let shownLocked = false;
    this.factoryEls.forEach((el, i) => {
      const unlocked = factoryUnlocked(s, i);
      if (!unlocked && shownLocked) {
        el.li.classList.add('hidden');
        return;
      }
      el.li.classList.remove('hidden');
      el.li.classList.toggle('locked', !unlocked);
      if (!unlocked) {
        shownLocked = true;
        el.count.textContent = '';
        el.bought.textContent = '';
        el.prod.textContent = `${FACTORY[i - 1].name} を手に入れると使える`;
        el.buy.classList.add('hidden');
        return;
      }
      const f = s.factory[i];
      el.count.textContent = format(f.count.floor());
      el.bought.textContent = `購入 ${f.bought}`;
      el.prod.textContent = `毎秒 +${format(factoryProduction(s, i), 1)} ${i === 0 ? '負のエネルギー' : FACTORY[i - 1].name}`;
      const cost = factoryCost(i, f.bought);
      el.buy.classList.remove('hidden');
      el.buy.classList.toggle('cant', s.integers.lt(cost));
      el.cost.textContent = `${format(cost)} 整数`;
    });
    this.integerUpgradeEls.forEach(({ li, buy, u }) => {
      const st = integerUpgradeState(s, u);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'locked');
      buy.classList.toggle('cant', st === 'expensive' || st === 'locked');
      buy.textContent = st === 'owned' ? '取得済み' : `${format(u.cost)} 整数`;
    });
    document.querySelectorAll('[data-intrepmode]').forEach((b) => b.classList.toggle('active', b.dataset.intrepmode === s.intRepeatBuyMode));
    this.integerRepeatableEls.forEach(({ buy, level: lvEl, r }) => {
      let cost = integerRepeatableCost(r, intLevel(s, r.id));
      let n = 1;
      if (s.intRepeatBuyMode === 'max') {
        const m = integerRepeatableMax(s, r.id);
        if (m.n > 1) ({ n, cost } = m);
      }
      lvEl.textContent = `Lv ${intLevel(s, r.id)}`;
      buy.classList.toggle('cant', s.integers.lt(cost));
      buy.textContent = n > 1 ? `+${n} Lv ${format(cost)} 整数` : `${format(cost)} 整数`;
    });
    const t1 = $('#auto-digit-up-toggle');
    t1.classList.toggle('hidden', !hasInt(s, 'autoDigitUpgrades'));
    t1.classList.toggle('on', s.autoDigitUpgrades);
    t1.textContent = `自動の公理 ${s.autoDigitUpgrades ? 'ON' : 'OFF'}`;
    const t2 = $('#auto-expand-toggle');
    t2.classList.toggle('hidden', !hasInt(s, 'autoExpand'));
    t2.classList.toggle('on', s.autoExpand);
    t2.textContent = `自動拡張 ${s.autoExpand ? 'ON' : 'OFF'}`;
    const goal = Big.from(LAYER3_INTEGERS);
    $('#layer3-text').textContent = s.rationals > 0
      ? `所持している整数 ${format(s.integers)} / ${format(goal)}`
      : `所持している整数 ${format(s.integers)} / ${format(goal)}　整数の証明 ${proven2Count(s)} / ${PROOFS2.length}`;
    $('#layer3-bar').style.width = `${Math.min(100, Math.max(0, s.integers.add(1).log10() / goal.log10()) * 100)}%`;
    const ready3 = canRationalExpand(s);
    $('#layer3').classList.toggle('ready', ready3);
    const btn3 = $('#layer3-btn');
    btn3.disabled = !ready3;
    btn3.textContent = s.proof3 ? '有理数の証明中（目標に届くと自動で完成）'
      : (s.proof || s.proof2) ? '証明中は拡張できない'
        : ready3 ? `拡張する（分数 +${format(fractionGain(s))}）` : '拡張する';
  }

  renderFractions() {
    const s = this.state;
    const d = denominator(s);
    $('#fractions').textContent = format(s.fractions);
    $('#fractions-sub').innerHTML = `累計 ${format(s.fractionsTotal)} 分数 → 数の生産 ×${format(s.fractionsTotal.add(1).pow(FRACTION_COUNT_EXPONENT), 1)}<br>`
      + `得られる分数の指数 ${fractionPower(s).toFixed(2)}（累計の分数にも比例）<br>有理数の拡張 ${s.rationals} 回`;
    // 配分（確定前の下書きがあればそれを見せる）
    const draft = this.allocDraft ?? s.alloc;
    const used = draft.reduce((a, b) => a + b, 0);
    const left = d - used;
    const changeable = canChangeAlloc(s);
    const bar = $('#alloc-bar');
    const segs = [];
    draft.forEach((n, i) => { for (let k = 0; k < n; k++) segs.push(`<div class="alloc-seg c${i}"></div>`); });
    for (let k = 0; k < left; k++) segs.push('<div class="alloc-seg empty"></div>');
    const html = segs.join('');
    if (bar.dataset.html !== html) {
      bar.innerHTML = html;
      bar.dataset.html = html;
    }
    // 効き目は下書きの配分で計算して見せる
    const preview = { ...s, alloc: draft };
    const effects = [
      (lg) => `得られる整数 ×${format(Big.fromLog10(lg), 1)}`,
      (lg) => `負のエネルギーの効き目 ×${format(Big.fromLog10(lg), 1)}`,
      (lg) => `指数 +${lg.toFixed(2)}`,
    ];
    this.allocEls.forEach((el, i) => {
      el.num.textContent = `${draft[i]}/${d}`;
      el.num.classList.toggle('changed', draft[i] !== s.alloc[i]);
      el.effect.textContent = `${ALLOC_TARGETS[i].effect}：${effects[i](allocLog(preview, i))}`;
      el.minus.disabled = !changeable || draft[i] <= 0;
      el.plus.disabled = !changeable || left <= 0;
    });
    const dirty = !!this.allocDraft && this.allocDraft.some((n, i) => n !== s.alloc[i]);
    $('#alloc-left').textContent = !changeable ? '「偏りのない比」の証明中は変えられない'
      : left > 0 ? `残り ${left} 目盛り（すべて割り振ると確定できる）` : dirty ? '確定すると周がやり直しになる' : `分母 ${d}`;
    $('#alloc-reset').disabled = !this.allocDraft;
    $('#alloc-apply').disabled = !dirty || left !== 0;

    this.researchEls.forEach(({ li, r, time, bar: rb, fill, buy }) => {
      const st = researchState(s, r);
      li.classList.toggle('done', st === 'done');
      li.classList.toggle('locked', st === 'locked');
      li.classList.toggle('running', st === 'running');
      rb.classList.toggle('hidden', st !== 'running');
      if (st === 'running') {
        const total = r.hours * 3600;
        time.textContent = `研究中：残り ${fmtTime(researchRemaining(s))}`;
        fill.style.width = `${Math.min(100, (s.research.progress / total) * 100)}%`;
      } else {
        time.textContent = st === 'done' ? '完成'
          : st === 'locked' ? `必要：有理数の証明「${PROOFS3.find((p) => p.id === r.proof3).name}」（所要 ${fmtTime(r.hours * 3600)}）`
            : `所要 ${fmtTime(r.hours * 3600)}`;
      }
      buy.classList.toggle('hidden', st === 'done' || st === 'running');
      buy.classList.toggle('cant', st !== 'affordable');
      buy.textContent = st === 'busy' ? '順番待ち' : st === 'locked' ? '未解放' : `${format(r.cost)} 分数`;
    });

    this.fracEls.forEach(({ li, buy, u }) => {
      const st = fracUpgradeState(s, u);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'locked');
      buy.classList.toggle('cant', st === 'expensive' || st === 'locked');
      buy.textContent = st === 'owned' ? '取得済み' : `${format(u.cost)} 分数`;
    });
    const tf = $('#auto-factory-toggle');
    tf.classList.toggle('hidden', !hasFrac(s, 'autoFactory'));
    tf.classList.toggle('on', s.autoFactory);
    tf.textContent = `工場の自動化 ${s.autoFactory ? 'ON' : 'OFF'}`;
    const ti = $('#auto-int-up-toggle');
    ti.classList.toggle('hidden', !hasFrac(s, 'autoIntUpgrades'));
    ti.classList.toggle('on', s.autoIntUpgrades);
    ti.textContent = `整数の強化の自動化 ${s.autoIntUpgrades ? 'ON' : 'OFF'}`;

    const ready4 = canRealExpand(s);
    $('#layer4').classList.toggle('ready', ready4);
    const btn4 = $('#layer4-btn');
    btn4.disabled = !ready4;
    btn4.textContent = s.rootRun ? '開平の周の間は拡張できない' : s.proof4 ? '実数の証明中（目標に届くと自動で完成）'
      : ready4 ? `拡張する（小数 +${format(decimalGain(s))}）` : '拡張する';
    const goal = Big.from(LAYER4_FRACTIONS);
    $('#layer4-text').textContent = `所持している分数 ${format(s.fractions)} / ${format(goal)}　有理数の証明 ${proven3Count(s)} / ${PROOFS3.length}`;
    $('#layer4-bar').style.width = `${Math.min(100, Math.max(0, s.fractions.add(1).log10() / goal.log10()) * 100)}%`;
  }

  renderDecimals() {
    const s = this.state;
    $('#decimals').textContent = format(s.decimals);
    $('#decimals-sub').innerHTML = `累計 ${format(s.decimalsTotal)} 小数 → 数の生産 ×${format(s.decimalsTotal.add(1).pow(DECIMAL_COUNT_EXPONENT), 1)}<br>`
      + `得られる小数の指数 ${decimalPower(s).toFixed(2)}・自己指数 ${decimalSelfExponent(s).toFixed(2)}<br>実数への拡張 ${s.reals} 回`;
    // 数直線
    const cost = lineCost(s);
    this.lineEls.forEach(({ li, g, req, buy, cell }) => {
      const st = segmentState(s, g);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'far' || st === 'gated');
      cell.classList.toggle('owned', st === 'owned');
      cell.classList.toggle('open', st === 'open');
      req.textContent = st === 'gated' ? `必要：実数の証明 ${Math.abs(g.pos) >= 4 ? 2 : 1} つ` : st === 'far' ? '手前の区間を開拓すると開ける' : '';
      buy.classList.toggle('hidden', st === 'far' || st === 'gated');
      buy.classList.toggle('cant', st !== 'open' || !cost || s.decimals.lt(cost));
      buy.textContent = st === 'owned' ? '発見済み' : cost ? `${format(cost)} 小数` : '';
    });
    // 級数
    const sum = seriesSum(s);
    const lim = seriesLimit(s);
    $('#series-sum').textContent = `合計 S = ${sum.toFixed(3)} / 上限 ${lim.toFixed(3)}　→ 得られる小数 ×${format(Big.fromLog10(sum), 2)}`;
    $('#series-bar').style.width = `${lim > 0 ? Math.min(100, (sum / lim) * 100) : 0}%`;
    $('#series-terms').textContent = `初項 ${seriesFirst(s)}・公比 ${seriesRatio(s).toFixed(2)}`;
    $('#series-n').textContent = `${s.seriesTerms} 項`;
    const nextTerm = seriesFirst(s) * seriesRatio(s) ** s.seriesTerms;
    $('#series-next').textContent = `次の項 +${nextTerm.toFixed(4)}`;
    const tc = seriesTermCost(s);
    $('#series-term').classList.toggle('cant', s.decimals.lt(tc));
    $('#series-term').textContent = `${format(tc)} 小数`;
    $('#series-first-row').classList.toggle('hidden', !hasDec(s, 'seriesUnlock'));
    $('#series-a').textContent = `Lv ${s.seriesFirstLv}`;
    const fc = seriesFirstCost(s);
    $('#series-first').classList.toggle('cant', s.decimals.lt(fc));
    $('#series-first').textContent = `${format(fc)} 小数`;
    // 開平と無理数
    $('#irrationals').textContent = format(s.irrationals);
    $('#irrationals-sub').innerHTML = `開平の周の自己ベスト：分数 1e${Math.floor(s.rootBest)}<br>伸びの制約 ^${rootPower(s).toFixed(2)}`;
    const rs = $('#root-start');
    rs.classList.toggle('hidden', s.rootRun);
    rs.disabled = !!(s.proof || s.proof2 || s.proof3 || s.proof4);
    this.irrEls.forEach(({ li, buy, u }) => {
      const st = irrUpgradeState(s, u);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'locked');
      buy.classList.toggle('cant', st !== 'affordable');
      buy.textContent = st === 'owned' ? '取得済み' : `${format(u.cost)} 無理数`;
    });
    // 小数の強化
    this.decEls.forEach(({ li, buy, u }) => {
      const st = decUpgradeState(s, u);
      li.classList.toggle('owned', st === 'owned');
      li.classList.toggle('locked', st === 'locked');
      buy.classList.toggle('cant', st === 'expensive' || st === 'locked');
      buy.textContent = st === 'owned' ? '取得済み' : `${format(u.cost)} 小数`;
    });
    const ta = $('#auto-rational-toggle');
    ta.classList.toggle('hidden', !hasDec(s, 'autoRational'));
    ta.classList.toggle('on', s.autoRational);
    ta.textContent = `自動の有理数の拡張 ${s.autoRational ? 'ON' : 'OFF'}`;
    const tf = $('#auto-frac-up-toggle');
    tf.classList.toggle('hidden', !hasDec(s, 'autoFracUp'));
    tf.classList.toggle('on', s.autoFracUp);
    tf.textContent = `分数の強化の自動化 ${s.autoFracUp ? 'ON' : 'OFF'}`;
    // 次の層へ
    const goal = Big.from(LAYER5_DECIMALS);
    $('#layer5-text').textContent = `所持している小数 ${format(s.decimals)} / ${format(goal)}　実数の証明 ${proven4Count(s)} / ${PROOFS4.length}`;
    $('#layer5-bar').style.width = `${Math.min(100, Math.max(0, s.decimals.add(1).log10() / goal.log10()) * 100)}%`;
  }

  renderStats() {
    const s = this.state;
    $('#stats').innerHTML = `
      <dt>プレイ時間</dt><dd>${fmtTime(s.playTime)}</dd>
      <dt>今回の周の時間</dt><dd>${fmtTime(s.runTime)}</dd>
      <dt>数の桁数</dt><dd>${countDigits(s)} 桁</dd>
      <dt>繰り上がった回数</dt><dd>${s.carries} 回</dd>
      <dt>累計の桁</dt><dd>${format(s.digitsTotal)}</dd>`
      + (s.reals > 0 ? `<dt>実数への拡張</dt><dd>${s.reals} 回</dd><dt>累計の小数</dt><dd>${format(s.decimalsTotal)}</dd><dt>無理数</dt><dd>${format(s.irrationals)}</dd>` : '')
      + (s.rationals > 0 ? `<dt>有理数の拡張</dt><dd>${s.rationals} 回</dd><dt>累計の分数</dt><dd>${format(s.fractionsTotal)}</dd>` : '');
  }
}

