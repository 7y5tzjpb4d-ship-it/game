// ゲームの数値設計。バランス調整は基本的にこのファイルだけで行う。
// 第 1 層：自然数

// 数える道具。上の段が 1 つ下の段を毎秒生産する（1 段目は「数」を生む）
// アイコンはローマ数字（環境によって絵文字にならない文字を使う）
export const TIERS = [
  { id: 'finger', name: '指', icon: 'Ⅰ', baseCost: 10, growth: 1.15 },
  { id: 'tally', name: '刻み目', icon: 'Ⅱ', baseCost: 100, growth: 1.2 },
  { id: 'pebble', name: '小石', icon: 'Ⅲ', baseCost: 2e3, growth: 1.25 },
  { id: 'cord', name: '結び縄', icon: 'Ⅳ', baseCost: 1e5, growth: 1.3 },
  { id: 'tablet', name: '粘土板', icon: 'Ⅴ', baseCost: 1e7, growth: 1.35 },
  { id: 'rods', name: '算木', icon: 'Ⅵ', baseCost: 3e9, growth: 1.4 },
  { id: 'abacus', name: 'そろばん', icon: 'Ⅶ', baseCost: 1e12, growth: 1.45 },
];

// 1 個あたりの基本生産量（毎秒）。1 段目は「数」、2 段目以降は 1 つ下の段を生む
export const COUNT_RATE = 1;
export const CHAIN_RATE = 0.1;

// 節目：購入数が高度合成数（それより小さいどの数よりも約数が多い数）に届くたびに ×2
// 小さすぎる 1〜6 は除き、12 から使う
export const HCN = [
  12, 24, 36, 48, 60, 120, 180, 240, 360, 720, 840, 1260, 1680, 2520, 5040, 7560,
  10080, 15120, 20160, 25200, 27720, 45360, 50400, 55440, 83160, 110880, 166320,
  221760, 277200, 332640, 498960, 554400, 665280, 720720,
];
export const MILESTONE_FACTOR = 2;
export const MILESTONE_FACTOR_UPGRADED = 3;

// 繰り上がり（第 1 層のリセット）
export const START_COUNT = 10;
export const CARRY_LOG10 = 15; // 数 1e15 で繰り上がりできる
// 得られる桁 = floor((1 + (L - 15) / STEP)^POWER)。L はこの周で数えた合計の log10
// 例（STEP 3, POWER 1.5）：1e15 → 1, 1e18 → 2, 1e21 → 5, 1e27 → 11, 1e33 → 19
export const DIGIT_STEP = 3;
export const DIGIT_POWER = 1.5;
export const DIGIT_BONUS_EXPONENT = 0.5; // 数の生産 ×(1 + 累計の桁)^0.5

// 桁で買う永続強化
export const UPGRADES = [
  {
    id: 'tenFingers', name: '十本の指', cost: 2, requires: [],
    desc: '指の生産 ×5',
  },
  {
    id: 'memory', name: '暗記', cost: 3, requires: [],
    desc: '繰り上がり後、数 1,000 から始まる',
  },
  {
    id: 'divisor', name: '約数の力', cost: 5, requires: ['tenFingers'],
    desc: '各段の生産 ×(購入数の約数の個数)^0.25。高度合成数で買い止めると強い',
  },
  {
    id: 'openHands', name: '手を開いて', cost: 6, requires: ['memory'],
    desc: '繰り上がり後、指を 10 本持って始まる',
  },
  {
    id: 'autoCount', name: '自動計数', cost: 8, requires: ['memory'],
    desc: '指・刻み目・小石を自動で購入する。買い止め方（最大・節目・素数）を選べる',
  },
  {
    id: 'placeValue', name: '位取り', cost: 10, requires: ['divisor'],
    desc: '数の生産 ×2',
  },
  {
    id: 'decimal', name: '十進法', cost: 12, requires: ['placeValue'],
    desc: '数の桁数 1 つにつき、数の生産 ×1.05',
  },
  {
    id: 'prime', name: '素数の輝き', cost: 15, requires: ['divisor'],
    desc: '購入数が素数の段は生産 ×2。約数の力とは相反する',
  },
  {
    id: 'autoCount2', name: '自動計数Ⅱ', cost: 25, requires: ['autoCount'],
    desc: '結び縄から上の段も自動で購入する',
  },
  {
    id: 'hcn', name: '高度合成数', cost: 35, requires: ['decimal'],
    desc: '節目のボーナスが ×2 から ×3 になる',
  },
  {
    id: 'perfect', name: '完全数', cost: 50, requires: ['prime'],
    desc: '購入数が完全数（6, 28, 496, 8128）を通過するたびに、その段の生産 ×6',
  },
  {
    id: 'autoCarry', name: '自動繰り上がり', cost: 60, requires: ['autoCount2'],
    desc: '桁の獲得効率が落ち始めたら、自動で繰り上がる（ON/OFF 可）',
  },
  {
    id: 'sexagesimal', name: '六十進法', cost: 80, requires: ['hcn', 'autoCount2'],
    desc: '繰り上がりで得られる桁 ×2',
  },
  // ここから「記数法の進化」：桁の式そのものを強くしていく
  {
    id: 'exponent', name: '指数表記', cost: 1e3, requires: ['sexagesimal'],
    desc: '得られる桁 ×10^((L − 15) / 12)。L はこの周で数えた合計の log10。数えるほど桁が指数的に増える',
  },
  {
    id: 'weight', name: '桁の重み', cost: 1e6, requires: ['exponent'],
    desc: '累計の桁による数の生産ボーナスが ^0.5 から ^1 になる',
  },
  {
    id: 'scientific', name: '科学的記数法', cost: 1e15, requires: ['weight'],
    desc: '指数表記の式の「÷12」が「÷9」になる',
  },
  {
    id: 'power', name: '累乗', cost: 1e25, requires: ['scientific'],
    desc: '累計の桁による数の生産ボーナスが ^2 になる',
  },
  {
    id: 'logarithm', name: '対数', cost: 1e40, requires: ['power'],
    desc: '累計の桁による数の生産ボーナスが ^3 になる',
  },
  // ここから証明の数で開く（proofs: 必要な証明の数）
  {
    id: 'recurrence', name: '漸化式', cost: 1e60, requires: ['logarithm'], proofs: 3,
    desc: '繰り返し強化「倍の桁」の効果が ×2 から ×3 になる',
  },
  {
    id: 'googol', name: 'グーゴル', cost: 1e100, requires: ['recurrence'], proofs: 6,
    desc: '完成した証明 1 つにつき、得られる桁 ×1e5。繰り返し強化の値段が急に上がり始めるレベルが 80 から 160 になる',
  },
  {
    id: 'arrow', name: '矢印表記', cost: 1e200, requires: ['googol'], proofs: 6,
    desc: '得られる桁の指数部分 ×1.1（10^x 桁なら 10^(1.1x) 桁に）',
  },
];

// 証明：対数を取ると挑戦できる、制約付きの周。
// 開始すると今の周がリセットされ、この周で数えた合計が 10^goal に届くと完成。
// 並びは難しさの目安順（シミュレーションで調整）
// 完成すると定理（永続効果）が手に入り、通常の繰り上がりと同じだけ桁も得る
export const PROOFS = [
  {
    id: 'primeTheorem', name: '素数定理', goal: 150,
    rule: '購入数が素数でない段は生産しない',
    reward: '素数の輝きが ×2 から ×5 になる',
  },
  {
    id: 'perfectQuest', name: '完全数の探求', goal: 178,
    rule: '数の生産が ^0.75 になる',
    reward: '完全数の倍率が ×6 から ×28 になる',
  },
  {
    id: 'forgetDigits', name: '桁を忘れて', goal: 135,
    rule: '累計の桁による数の生産ボーナスがない',
    reward: '累計の桁による数の生産ボーナスの指数 +0.5',
  },
  {
    id: 'naive', name: '素朴な計算', goal: 280,
    rule: '繰り返し強化（三倍の数・倍の桁）の効果がない',
    reward: '繰り返し強化の値段の上がり方がゆるやかになる（×3 → ×2.8、×4 → ×3.6）',
  },
  {
    id: 'divisorStudy', name: '約数の研究', goal: 360,
    rule: '節目（高度合成数）のボーナスがない',
    reward: '約数の力が ^0.25 から ^0.4 になる',
  },
  {
    id: 'fewTools', name: '少ない道具', goal: 500,
    rule: '使える道具は指から結び縄までの 4 段だけ',
    reward: '粘土板・算木・そろばんの生産 ×1000',
  },
];
export const PRIME_MULT_PROVEN = 5;
export const DIVISOR_EXPONENT_PROVEN = 0.4;
export const FEW_TOOLS_REWARD_MULT = 1000;
export const NAIVE_GROWTH = { countTriple: 2.8, digitDouble: 3.6 };
export const PERFECT_MULT_PROVEN = 28;
export const PERFECT_QUEST_POWER = 0.75;
export const FORGET_DIGITS_BONUS = 0.5;
export const RECURRENCE_MULT = 3;
export const GOOGOL_LOG_PER_PROOF = 5;
export const FEW_TOOLS_LIMIT = 4;

// 何度でも買える強化。値段は baseCost × growth^(レベル)
export const REPEATABLES = [
  {
    id: 'countTriple', name: '三倍の数', requires: ['divisor'], baseCost: 10, growth: 3,
    desc: '数の生産 ×3',
  },
  {
    id: 'digitDouble', name: '倍の桁', requires: ['placeValue'], baseCost: 20, growth: 4,
    desc: '繰り上がりで得られる桁 ×2',
  },
];

export const MEMORY_START_COUNT = 1e3;
export const START_FINGERS = 10;
export const TEN_FINGERS_MULT = 5;
export const PLACE_VALUE_MULT = 2;
export const DECIMAL_MULT_PER_DIGIT = 1.05;
export const DIVISOR_EXPONENT = 0.25;
export const PRIME_MULT = 2;
export const PERFECT_NUMBERS = [6, 28, 496, 8128, 33550336];
export const PERFECT_MULT = 6;
export const SEXAGESIMAL_MULT = 2;
export const EXPONENT_DIVISOR = 12;
export const SCIENTIFIC_DIVISOR = 9;
export const BONUS_EXPONENT_WEIGHT = 1;
export const BONUS_EXPONENT_POWER = 2;
export const BONUS_EXPONENT_LOG = 2.5;
export const ARROW_POWER = 1.1;
// 繰り返し強化は SOFTCAP_LEVEL を超えると値段の上がり方が急になる：
// 値段の log10 に (レベル − SOFTCAP_LEVEL)^2 × SOFTCAP_STEEPNESS を足す
export const REPEATABLE_SOFTCAP_LEVEL = 80;
export const REPEATABLE_SOFTCAP_LEVEL_GOOGOL = 160;
export const REPEATABLE_SOFTCAP_STEEPNESS = 0.02;
export const COUNT_TRIPLE_MULT = 3;
export const DIGIT_DOUBLE_MULT = 2;

// 第 2 層「整数」への拡張に必要な所持桁（強化に使うと減る）
export const EXPAND_DIGITS = '1.8e308';

// ================= 第 2 層：整数 =================

// 拡張：所持している桁が EXPAND_DIGITS に届くと実行でき、第 1 層の進行をリセットして「整数」を得る。
// 証明の完成状態は拡張でリセットされる（整数の強化「定理の記憶」で残せる）。
// 得られる整数 = max(EXPAND_MIN_GAIN, 10^((log10(所持桁) − EXPAND_LOG10) / EXPAND_GAIN_DIVISOR) × (1 + 負のエネルギー)^指数)（切り捨て）
export const EXPAND_LOG10 = 308 + Math.log10(1.8); // 1.8e308 は JS の数では Infinity になるので分けて計算する
export const EXPAND_GAIN_DIVISOR = 600;
export const EXPAND_MIN_GAIN = 1; // 1 回の拡張で最低これだけもらえる
export const EXPAND_NEG_EXPONENT = 0.45;

// 基礎の継承で、拡張後に最初から持っている強化（記数法の進化より前の 13 種）
export const BASIC_UPGRADES = [
  'tenFingers', 'memory', 'divisor', 'openHands', 'autoCount', 'placeValue', 'decimal',
  'prime', 'autoCount2', 'hcn', 'perfect', 'autoCarry', 'sexagesimal',
];

// 負の数の工場：整数で買う生産ライン。上の段が 1 つ下の段を、−1 は「負のエネルギー」を生む。
// 工場も負のエネルギーも拡張でリセットされない。
// 負のエネルギーの効き目にはソフトキャップがあり、一定量を超えると伸びが鈍る（強くなりすぎない補正）
export const FACTORY = [
  { id: 'neg1', name: '−1', baseCost: 1, growth: 1.5 },
  { id: 'neg10', name: '−10', baseCost: 5, growth: 1.8 },
  { id: 'neg100', name: '−100', baseCost: 50, growth: 2.2 },
  { id: 'neg1000', name: '−1000', baseCost: 1000, growth: 2.6 },
];
export const FACTORY_ENERGY_RATE = 1;
export const FACTORY_CHAIN_RATE = 0.05;
// ソフトキャップ：負のエネルギーの桁数（log10）が NEG_SOFTCAP を超えた分は、効き目が NEG_SOFTCAP_SLOPE 倍になる
export const NEG_SOFTCAP = 30;
export const NEG_SOFTCAP_SLOPE = 0.6;
// 負のエネルギー E の効果：数の生産 ×(1 + E)^NEG_COUNT_EXPONENT、得られる桁 ×(1 + E)^NEG_DIGIT_EXPONENT
export const NEG_COUNT_EXPONENT = 2;
export const NEG_DIGIT_EXPONENT = 4;

// 整数で買う強化（1 回ずつ）
export const INTEGER_UPGRADES = [
  { id: 'startBasics', name: '基礎の継承', cost: 2, desc: '拡張後、記数法の進化より前の強化 13 種を持って始まる' },
  { id: 'autoDigitUpgrades', name: '自動の公理', cost: 3, desc: '桁の強化と繰り返し強化を、自動で安い順に買う（ON/OFF 可）' },
  { id: 'factoryBoost', name: '負の増幅', cost: 10, desc: '負の数の工場の生産 ×3' },
  { id: 'keepProofs', name: '定理の記憶', cost: 100, desc: '拡張しても証明の完成状態が残る' },
  { id: 'autoExpand', name: '自動拡張', cost: 25, desc: '拡張できるようになったら自動で拡張する（ON/OFF 可）' },
  { id: 'expandBoost', name: '拡張の効率', cost: 1000, desc: '拡張で得られる整数 ×2' },
  { id: 'softcapShift', name: '限界の突破', cost: 1e4, desc: '繰り返し強化の値段が急に上がり始めるレベル +40' },
  // ここから、拡張で得られる整数への負のエネルギーの効き目を強める強化（整数の証明の数が条件）
  { id: 'negGain1', name: '負の二乗', cost: 1e4, negExponent: 1, desc: '拡張で得られる整数への負のエネルギーの効き目 ^0.45 → ^1' },
  { id: 'negGain2', name: '負の三乗', cost: 1e15, negExponent: 1.3, proofs2: 1, desc: '負のエネルギーの効き目 ^1 → ^1.3' },
  { id: 'negGain3', name: '負の累乗', cost: 1e40, negExponent: 1.6, proofs2: 2, desc: '負のエネルギーの効き目 ^1.3 → ^1.6' },
  { id: 'negGain4', name: '負の塔', cost: 1e90, negExponent: 1.9, proofs2: 4, desc: '負のエネルギーの効き目 ^1.6 → ^1.9' },
];

// 整数で何度でも買える強化。値段は baseCost × growth^(レベル)
export const INTEGER_REPEATABLES = [
  { id: 'factoryDouble', name: '負の倍化', baseCost: 100, growth: 3, desc: '負の数の工場の生産 ×2' },
];
export const FACTORY_DOUBLE_MULT = 2;
export const FACTORY_BOOST_MULT = 3;
export const EXPAND_BOOST_MULT = 2;
export const SOFTCAP_SHIFT = 40;

// 整数の証明（第 2 層の証明）：整数タブが開くと同時に、証明タブで挑戦できる（4 つとも最初から）。
// 開始すると第 1 層がリセットされ（整数はもらえない）、制約付きで第 1 層を遊び直す。
// 所持している桁が 10^goal に届けば完成。定理が手に入り、通常の拡張と同じだけ整数ももらえる。
// 目標は、上から順に 1 つずつ届くよう段階的に置いている（負のエネルギーの効き目を強める強化の条件にもなる）
export const PROOFS2 = [
  {
    id: 'blankSlate', name: '白紙から', goal: 185,
    rule: '基礎の継承が効かず、第 1 層の証明もなかったことになる（終われば元に戻る）',
    reward: '基礎の継承に、指数表記〜対数も含まれる',
  },
  {
    id: 'noRepeat', name: '繰り返しの禁止', goal: 340,
    rule: '繰り返し強化（三倍の数・倍の桁）が買えない',
    reward: '負の数の工場の生産 ×100',
  },
  {
    id: 'halfDigits', name: '桁の目減り', goal: 285,
    rule: '繰り上がりで得られる桁が大きく減る（10^x 桁 → 10^(x/2) 桁）',
    reward: '負のエネルギーのソフトキャップが緩む（1e30 を超えた分の効き目 0.6 倍 → 0.8 倍）',
  },
  {
    id: 'selfCalc', name: '自力の計算', goal: 620,
    rule: '自動購入・自動繰り上がり・自動の公理が使えない',
    reward: '拡張で得られる整数 ×10',
  },
];
export const SELF_CALC_REWARD = 10;
export const NO_REPEAT_REWARD = 100;
export const BLANK_SLATE_EXTRA_UPGRADES = ['exponent', 'weight', 'scientific', 'power', 'logarithm'];
export const HALF_DIGITS_POWER = 0.5;
export const HALF_DIGITS_SOFTCAP_SLOPE = 0.8;

// 第 3 層「有理数」への入口（未実装）：所持している整数がこの値に届き、整数の証明を 4 つ完成させる
export const LAYER3_INTEGERS = '1e300';

// ================= 第 3 層：有理数 =================

// 有理数の拡張：整数 1e300 ＋ 整数の証明 4 つ（2 回目以降は整数 1e300 だけ）で実行でき、
// 第 1 層と第 2 層の進行をリセットして「分数」を得る。
// 得られる分数 = (1 + (log10(整数) − 300) / FRACTION_GAIN_STEP)^指数 × (1 + 累計の分数)^自己指数（切り捨て、最低 1）
// 指数ははじめ FRACTION_GAIN_POWER で、分数の強化・研究・証明・第 3 層への配分で増える。
// 累計の分数に比例して増えるので、分数は周を重ねるたびに掛け算で育つ（最初は数十、最後は 1e500）
export const RATIONAL_LOG10 = 300;
export const FRACTION_GAIN_STEP = 100;
export const FRACTION_GAIN_POWER = 1.5;
// 累計の分数の効き目（指数）。はじめは弱く、有理数の拡張 1 回ごとに強くなる（上限 1）
export const FRACTION_SELF_BASE = 0.3;
export const FRACTION_SELF_PER_RUN = 0.0075;
// 累計の分数による常時ボーナス：数の生産 ×(1 + 累計)^FRACTION_COUNT_EXPONENT、
// 負のエネルギーの効き目 + log10(1 + 累計) × FRACTION_NEG_BONUS
export const FRACTION_COUNT_EXPONENT = 0.04;
export const FRACTION_NEG_BONUS = 0.006;

// 比の配分：分母（ポイント）を 3 か所に割り振る。割り振った量 p に対して効果は coef × p^ALLOC_POWER で増える
export const ALLOC_BASE = 3;
export const ALLOC_POWER = 0.75;
export const ALLOC_TARGETS = [
  { id: 'layer1', name: '第 1 層', effect: '拡張で得られる整数が増える', coef: 5 },
  { id: 'layer2', name: '第 2 層', effect: '負のエネルギーの効き目が上がる', coef: 1.5 },
  // 第 3 層だけは、得られる分数の「指数」に足す
  { id: 'layer3', name: '第 3 層', effect: '得られる分数の指数が上がる', coef: 0.5 },
];

// 得られる分数の指数に足す量
export const FRAC_GAIN1_POWER = 0.5;
export const FRAC_GAIN2_POWER = 12;
export const REDUCE_POWER = 2;
export const REPEATING_POWER = 30;
export const NO_THEOREM_POWER = 15;

// 分数で買う強化（4 系統の系統図）。値段は周を重ねるごとに順に手が届くように並べている
export const FRACTION_UPGRADES = [
  // 便利機能
  { id: 'keepAuto', branch: 'auto', name: '自動の継承', cost: 1, requires: [], desc: '有理数の拡張後も、基礎の継承・自動の公理・負の増幅・自動拡張を持って始まる' },
  { id: 'keepTheorems', branch: 'auto', name: '定理の継承', cost: 2, requires: ['keepAuto'], desc: '有理数の拡張後も、第 1 層の証明と「定理の記憶」を持って始まる' },
  { id: 'startIntegers', branch: 'auto', name: '整数の蓄え', cost: 10, requires: ['keepTheorems'], desc: '有理数の拡張後、整数 1e20 を持って始まる' },
  { id: 'autoFactory', branch: 'auto', name: '工場の自動化', cost: 300, requires: ['startIntegers'], desc: '負の数の工場を自動で買う（ON/OFF 可）' },
  { id: 'autoIntUpgrades', branch: 'auto', name: '整数の強化の自動化', cost: 1000, requires: ['autoFactory'], desc: '整数の強化と整数の繰り返し強化を、自動で安い順に買う（ON/OFF 可）' },
  { id: 'keepProofs2', branch: 'auto', name: '整数の定理の継承', cost: 1e4, requires: ['autoIntUpgrades'], desc: '有理数の拡張後も、整数の証明の完成状態が残る' },
  // 第 1 層
  { id: 'fracDigits1', branch: 'layer1', name: '分数の桁', cost: 3, requires: [], desc: '繰り上がりで得られる桁の指数部分 ×1.05' },
  { id: 'denom1', branch: 'layer1', name: '分母を増やす Ⅰ', cost: 1000, requires: ['fracDigits1'], desc: '分母 +1' },
  { id: 'fracDigits2', branch: 'layer1', name: '既約の桁', cost: 1e7, requires: ['denom1'], desc: '繰り上がりで得られる桁の指数部分 ×1.1（分数の桁と重なる）' },
  // 第 2 層
  { id: 'fracNeg1', branch: 'layer2', name: '負の分数', cost: 5, requires: [], desc: '負のエネルギーの効き目 +4 桁（×1e4）' },
  { id: 'denom2', branch: 'layer2', name: '分母を増やす Ⅱ', cost: 1e5, requires: ['fracNeg1'], desc: '分母 +1' },
  { id: 'softcapUp', branch: 'layer2', name: '緩やかな上限', cost: 1e12, requires: ['denom2'], desc: '負のエネルギーのソフトキャップが 1e30 から 1e60 になる' },
  // 第 3 層
  { id: 'fracGain1', branch: 'layer3', name: '分数の倍化', cost: 30, requires: [], desc: '得られる分数の指数 +0.5' },
  { id: 'denom3', branch: 'layer3', name: '分母を増やす Ⅲ', cost: 1e8, requires: ['fracGain1'], desc: '分母 +1' },
  { id: 'fracGain2', branch: 'layer3', name: '分数の累乗', cost: 1e15, requires: ['denom3'], desc: '得られる分数の指数 +12' },
];
export const FRACTION_BRANCHES = [
  { id: 'auto', name: '便利機能' },
  { id: 'layer1', name: '第 1 層' },
  { id: 'layer2', name: '第 2 層' },
  { id: 'layer3', name: '第 3 層' },
];
export const KEEP_AUTO_INT_UPGRADES = ['startBasics', 'autoDigitUpgrades', 'factoryBoost', 'autoExpand'];
export const START_INTEGERS = 1e20;
export const FRAC_DIGITS1_POWER = 1.05;
export const FRAC_DIGITS2_POWER = 1.1;
export const FRAC_NEG1_BONUS = 4;
export const SOFTCAP_UP_START = 60;

// 研究：分数を払って始め、時間がたつと完成する永続強化。同時に進められるのは 1 つ。
// 後半の研究は、有理数の証明（proof3）を完成させると始められる
export const RESEARCH = [
  { id: 'basics', name: '分数の基礎', cost: 5, hours: 10 / 60, desc: '分母 +1' },
  { id: 'ratio', name: '比の理論', cost: 300, hours: 15 / 60, desc: '比の配分の効き目 ×1.2' },
  { id: 'reduce', name: '約分', cost: 2e4, hours: 20 / 60, desc: '得られる分数の指数 +2' },
  { id: 'common', name: '通分', cost: 1e6, hours: 0.5, desc: '第 1 層への配分の効き目 ×1.5' },
  { id: 'irreducible', name: '既約分数', cost: 1e12, hours: 40 / 60, desc: '分母 +1' },
  { id: 'continued', name: '連分数', cost: 1e20, hours: 1, proof3: 'evenRatio', desc: '第 2 層への配分の効き目 ×1.5' },
  { id: 'dense', name: '稠密性', cost: 1e35, hours: 1.25, proof3: 'shortFactory', desc: '分母 +2' },
  { id: 'repeating', name: '循環小数', cost: 1e60, hours: 1.5, proof3: 'noTheorem', desc: '得られる分数の指数 +30' },
];
export const RATIO_RESEARCH_MULT = 1.2;
export const COMMON_MULT = 1.5;
export const CONTINUED_MULT = 1.5;

// 有理数の証明：第 3 層の今の周をリセットし、制約付きで第 1・2 層を遊び直す。
// 所持している整数が 10^goal に届くと完成し、定理が手に入り、通常の有理数の拡張と同じだけ分数ももらえる
export const PROOFS3 = [
  {
    id: 'evenRatio', name: '偏りのない比', goal: 1880,
    rule: '配分は 3 か所に均等（差は 1 まで）で、変えられない',
    reward: '分母 +1',
  },
  {
    id: 'shortFactory', name: '短い工場', goal: 2150,
    rule: '負の数の工場は −1 と −10 しか使えない',
    reward: '第 2 層への配分の効き目 ×1.5',
  },
  {
    id: 'noTheorem', name: '定理なし', goal: 411,
    rule: '第 1 層と第 2 層の証明の定理が効かない',
    reward: '得られる分数の指数 +15、分母 +1',
  },
];
export const SHORT_FACTORY_LIMIT = 2;
export const SHORT_FACTORY_REWARD = 1.5;

// 第 4 層「実数」への入口
export const LAYER4_FRACTIONS = '1e500';

// ================= 第 4 層：実数 =================

// 実数への拡張：分数 1e500 ＋ 有理数の証明 3 つで実行でき、第 1〜3 層の進行をリセットして「小数」を得る。
// 得られる小数 = (1 + (log10(分数) − 500) / DECIMAL_GAIN_STEP)^指数 × (1 + 累計の小数)^自己指数 × 倍率
export const REAL_LOG10 = 500;
export const DECIMAL_GAIN_STEP = 25;
export const DECIMAL_GAIN_POWER = 2;
export const DECIMAL_SELF_BASE = 0.3;
export const DECIMAL_SELF_PER_RUN = 0.08;
// 累計の小数による常時ボーナス：数の生産 ×(1 + 累計)^DECIMAL_COUNT_EXPONENT
export const DECIMAL_COUNT_EXPONENT = 0.02;

// 数直線の開拓：0 から左右に 1 区間ずつ広げる。区間の値段は、開拓した数で決まる（どちらに広げても同じ）。
// 遠い区間（±3、±4）は実数の証明を完成させると開拓できる
export const LINE_SEGMENTS = [
  { id: 'p1', pos: 1, range: '0 〜 1', name: 'ln 2', value: '0.693…', effect: '得られる小数 ×10', kind: 'decLog', amount: 1 },
  { id: 'p2', pos: 2, range: '1 〜 2', name: '黄金比 φ', value: '1.618…', effect: '得られる分数の指数 +5', kind: 'fracPow', amount: 5 },
  { id: 'p3', pos: 3, range: '2 〜 3', name: 'e', value: '2.718…', effect: '級数の公比 +0.05', kind: 'seriesRatio', amount: 0.05 },
  { id: 'p4', pos: 4, range: '3 〜 4', name: '円周率 π', value: '3.141…', effect: '得られる小数の指数 +0.5', kind: 'decPow', amount: 0.5 },
  { id: 'm1', pos: -1, range: '−1 〜 0', name: '−ln 2', value: '−0.693…', effect: '負のエネルギーの効き目 ×1e10', kind: 'negLog', amount: 10 },
  { id: 'm2', pos: -2, range: '−2 〜 −1', name: '−φ', value: '−1.618…', effect: '拡張で得られる整数 ×1e50', kind: 'intLog', amount: 50 },
  { id: 'm3', pos: -3, range: '−3 〜 −2', name: '−e', value: '−2.718…', effect: '分数の自己指数 +0.1', kind: 'fracSelf', amount: 0.1 },
  { id: 'm4', pos: -4, range: '−4 〜 −3', name: '−π', value: '−3.141…', effect: '開平の周の制約が緩む（^+0.05）', kind: 'rootPow', amount: 0.05 },
];
// n 区間目（0 から数えて）の値段
export const LINE_COSTS = [3, 1e5, 1e20, 1e50, 1e100, 1e180, 1e280, 1e400];
// |pos| がこの値以上の区間に必要な実数の証明の数
export const LINE_PROOF_GATES = { 3: 1, 4: 2 };

// 級数：項を買うたびに、初項 × 公比^k が合計に足される。合計 S は 初項 / (1 − 公比) に近づく。
// 効果：得られる小数 ×10^S
export const SERIES_FIRST = 1;
export const SERIES_RATIO = 0.5;
export const SERIES_TERM_BASE = 10;
export const SERIES_TERM_GROWTH = 100;
// 初項を上げる（繰り返し）：1 レベルごとに初項 +1。値段の桁数はレベルの 2 乗で増える
// 値段 = 10^(SERIES_FIRST_COST_LOG + SERIES_FIRST_COST_LIN × Lv + SERIES_FIRST_COST_QUAD × Lv²)
export const SERIES_FIRST_COST_LOG = 2;
export const SERIES_FIRST_COST_LIN = 5;
export const SERIES_FIRST_COST_QUAD = 3;
export const SERIES_RATIO_MAX = 0.9;

// 開平の周：有理数の拡張で得られる分数（10 の指数）が ROOT_POWER 倍（はじめは平方根）になる周。
// 分数が 1e(ROOT_MIN) を超えると、終えたときに「無理数」がもらえる。
// もらえる無理数の累計 = 2^((届いた分数の桁数 − ROOT_MIN) / ROOT_STEP)（切り捨て）。自己ベストを超えた分だけ増える
export const ROOT_POWER = 0.5;
export const ROOT_MIN = 20;
export const ROOT_STEP = 8;

// 無理数で買う強化
export const IRRATIONAL_UPGRADES = [
  { id: 'rootEase1', name: '浅い根', cost: 1, desc: '開平の周の制約が緩む（^0.5 → ^0.55）', rootPow: 0.05 },
  { id: 'irrDec', name: '無理数の小数', cost: 2, desc: '得られる小数 ×1000' },
  { id: 'irrSeries', name: '無理数の公比', cost: 4, desc: '級数の公比 +0.05' },
  { id: 'irrLine', name: '数直線の近道', cost: 6, desc: '数直線の開拓の値段 ÷1e10' },
  { id: 'rootEase2', name: '開いた根', cost: 10, desc: '開平の周の制約が緩む（+0.05）', rootPow: 0.05 },
  { id: 'irrFracPow', name: '無理な指数', cost: 20, desc: '得られる分数の指数 +5' },
  { id: 'irrFirst', name: '無理数の初項', cost: 40, desc: '級数の初項 ×2' },
  { id: 'rootEase3', name: '根の解放', cost: 80, proofs4: 1, desc: '開平の周の制約が緩む（+0.1）', rootPow: 0.1 },
  { id: 'irrDecPow', name: '超越の指数', cost: 200, desc: '得られる小数の指数 +0.5' },
  { id: 'irrSelf', name: '無理数の循環', cost: 500, proofs4: 2, desc: '小数の自己指数 +0.1' },
];
export const IRR_DEC_LOG = 3;
export const IRR_LINE_LOG = 10;
export const IRR_FRAC_POW = 5;
export const IRR_DEC_POW = 0.5;
export const IRR_SELF = 0.1;

// 小数で買う強化（3 系統）
export const DECIMAL_UPGRADES = [
  // 便利機能
  { id: 'keepFracAuto', branch: 'auto', name: '分数の便利機能の継承', cost: 1, requires: [], desc: '実数への拡張後も、分数の強化の「便利機能」を持って始まる' },
  { id: 'keepResearch', branch: 'auto', name: '研究の継承', cost: 1, requires: ['keepFracAuto'], desc: '実数への拡張後も、完成した研究が残る' },
  { id: 'keepProofs3', branch: 'auto', name: '有理数の定理の継承', cost: 2, requires: ['keepResearch'], desc: '実数への拡張後も、有理数の証明の完成状態が残る' },
  { id: 'autoRational', branch: 'auto', name: '自動の有理数の拡張', cost: 10, requires: ['keepProofs3'], desc: '有理数の拡張を自動で行う（拡張できるようになってから、そこまでの時間の半分たったら）（ON/OFF 可）' },
  { id: 'autoFracUp', branch: 'auto', name: '分数の強化の自動化', cost: 30, requires: ['autoRational'], desc: '分数の強化と研究を、自動で安い順に買う（ON/OFF 可）' },
  { id: 'keepFracTree', branch: 'auto', name: '分数の強化の継承', cost: 1e6, requires: ['autoFracUp'], desc: '実数への拡張後も、分数の強化をすべて持って始まる' },
  // 第 3 層
  { id: 'decFracPow', branch: 'layer3', name: '小数の分数', cost: 5, requires: [], desc: '得られる分数の指数 +10' },
  { id: 'startFractions', branch: 'layer3', name: '分数の蓄え', cost: 1e3, requires: ['decFracPow'], desc: '実数への拡張後、分数 1e50 を持って始まる' },
  { id: 'decFracSelf', branch: 'layer3', name: '分数の自己増殖', cost: 1e12, requires: ['startFractions'], desc: '分数の自己指数 +0.2' },
  // 第 4 層
  { id: 'decGain1', branch: 'layer4', name: '小数の倍化', cost: 20, requires: [], desc: '得られる小数 ×100' },
  { id: 'seriesUnlock', branch: 'layer4', name: '級数の発見', cost: 50, requires: ['decGain1'], desc: '級数の初項を上げられるようになる' },
  { id: 'decPow1', branch: 'layer4', name: '小数の累乗', cost: 1e30, requires: ['seriesUnlock'], desc: '得られる小数の指数 +0.5' },
];
export const DECIMAL_BRANCHES = [
  { id: 'auto', name: '便利機能' },
  { id: 'layer3', name: '第 3 層' },
  { id: 'layer4', name: '第 4 層' },
];
export const KEEP_FRAC_AUTO_UPGRADES = ['keepAuto', 'keepTheorems', 'startIntegers', 'autoFactory', 'autoIntUpgrades', 'keepProofs2'];
export const DEC_FRAC_POW = 10;
export const START_FRACTIONS = 1e50;
export const DEC_FRAC_SELF = 0.2;
export const DEC_GAIN1_LOG = 2;
export const DEC_POW1 = 0.5;

// 実数の証明：第 4 層の今の周をやり直し、制約付きで第 1〜3 層を遊び直す。
// 所持している分数が 10^goal に届くと完成する
export const PROOFS4 = [
  {
    id: 'noAlloc', name: '比のない世界', goal: 300,
    rule: '比の配分の効果がない',
    reward: '級数の公比 +0.05、数直線の ±3 を開拓できる',
  },
  {
    id: 'noResearch', name: '研究の休み', goal: 300,
    rule: '研究の効果がない',
    reward: '得られる小数の指数 +0.5、数直線の ±4 を開拓できる',
  },
  {
    id: 'noSelf', name: '循環しない', goal: 66,
    rule: '分数の自己指数が 0.3 のまま',
    reward: '得られる小数の指数 +1',
  },
];
export const NO_ALLOC_SERIES = 0.05;
export const NO_RESEARCH_DEC_POW = 0.5;
export const NO_SELF_DEC_POW = 1;

// 第 5 層への入口（未実装）
export const LAYER5_DECIMALS = '1e1000';

// オフライン進行の上限（秒）
export const OFFLINE_CAP_SEC = 24 * 60 * 60;
