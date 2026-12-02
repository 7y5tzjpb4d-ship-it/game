import { format } from './big.js';
import { OFFLINE_CAP_SEC, PROOFS3, PROOFS4, RESEARCH } from './data.js';
import { newGame, serialize, deserialize, tick, advance } from './logic.js';
import { UI } from './ui.js';

const SAVE_KEY = 'kazu-save';
const AUTOSAVE_MS = 10_000;
const RENDER_MS = 100;
const AUTO_TOAST_GAP_MS = 20_000;

function fmtDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}時間${m}分`;
  if (m > 0) return `${m}分`;
  return `${Math.floor(sec)}秒`;
}

class Game {
  constructor() {
    this.state = this.load() ?? newGame();
    this.ui = new UI(this);
    this.lastFrame = performance.now();
    this.lastRender = 0;
    this.lastAutoToast = -Infinity;
  }

  load() {
    try {
      const text = localStorage.getItem(SAVE_KEY);
      return text ? deserialize(text) : null;
    } catch (e) {
      console.error('セーブデータを読み込めませんでした', e);
      return null;
    }
  }

  save() {
    this.state.lastSaved = Date.now();
    try {
      localStorage.setItem(SAVE_KEY, serialize(this.state));
    } catch (e) {
      console.error('保存に失敗しました', e);
    }
  }

  exportSave() {
    this.save();
    return btoa(unescape(encodeURIComponent(serialize(this.state))));
  }

  importSave(text) {
    try {
      const json = decodeURIComponent(escape(atob(text)));
      this.state = deserialize(json);
      this.state.lastSaved = Date.now();
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  hardReset() {
    this.state = newGame();
    this.save();
  }

  // 離れていた時間をまとめて進める
  catchUp(seconds) {
    const sec = Math.min(seconds, OFFLINE_CAP_SEC);
    if (sec < 1) return;
    const before = this.state.digitsTotal;
    const beforeTotal = this.state.runTotal;
    const carries = advance(this.state, sec);
    if (sec >= 10) {
      const capped = seconds > OFFLINE_CAP_SEC ? '（上限 24 時間）' : '';
      const result = carries > 0
        ? `${carries} 回繰り上がり、桁 +${format(this.state.digitsTotal.sub(before))}`
        : `数 +${format(this.state.runTotal.sub(beforeTotal))}`;
      const done = RESEARCH.find((x) => x.id === this.state.lastResearchDone);
      const research = done ? `\n研究「${done.name}」が完成` : '';
      this.state.lastResearchDone = null;
      this.ui.toast(`離れていた ${fmtDuration(sec)}${capped}の間に\n${result}${research}`, 4000);
    }
  }

  start() {
    // 前回の保存からの経過時間（オフライン進行）
    this.catchUp((Date.now() - this.state.lastSaved) / 1000);
    this.ui.render();

    setInterval(() => this.save(), AUTOSAVE_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.save();
      } else {
        // 裏に回っている間は描画ループが止まるので、戻ったときに追いつく
        this.catchUp((Date.now() - this.state.lastSaved) / 1000);
        this.lastFrame = performance.now();
      }
    });
    window.addEventListener('pagehide', () => this.save());

    const loop = (now) => {
      const dt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      let carries = 0;
      if (dt > 1) {
        carries = advance(this.state, dt);
      } else if (dt > 0) {
        carries = tick(this.state, dt);
      }
      // 自動の繰り上がり・拡張が続けて起きるときは、トーストを 20 秒に 1 回までに間引く
      const quiet = now - this.lastAutoToast < AUTO_TOAST_GAP_MS;
      if (this.state.lastRealGain) {
        const p = PROOFS4.find((x) => x.id === this.state.lastProof4);
        this.ui.toast(`実数の証明が完成！ 定理「${p?.name ?? ''}」\n${p?.reward ?? ''}\n小数 +${format(this.state.lastRealGain)}`, 4500);
        this.lastAutoToast = now;
        this.state.lastRealGain = null;
        this.state.lastProof4 = null;
        this.state.lastExpandGain = null;
      } else if (this.state.lastAutoRational) {
        // 自動の有理数の拡張は、ほかの自動と同じく 20 秒に 1 回までに間引く
        if (!quiet) {
          this.ui.toast(`自動の有理数の拡張！ 分数 +${format(this.state.lastRationalGain)}`);
          this.lastAutoToast = now;
        }
        this.state.lastAutoRational = false;
        this.state.lastRationalGain = null;
        this.state.lastExpandGain = null;
      } else if (this.state.lastRationalGain) {
        // 有理数の証明の完成は間引かずに必ず知らせる
        const p = PROOFS3.find((x) => x.id === this.state.lastProof3);
        this.ui.toast(`有理数の証明が完成！ 定理「${p?.name ?? ''}」\n${p?.reward ?? ''}\n分数 +${format(this.state.lastRationalGain)}`, 4500);
        this.lastAutoToast = now;
        this.state.lastRationalGain = null;
        this.state.lastProof3 = null;
        this.state.lastExpandGain = null;
      } else if (this.state.lastResearchDone) {
        const r = RESEARCH.find((x) => x.id === this.state.lastResearchDone);
        this.ui.toast(`研究「${r?.name ?? ''}」が完成！\n${r?.desc ?? ''}`, 4000);
        this.lastAutoToast = now;
        this.state.lastResearchDone = null;
      } else if (this.state.lastExpandGain) {
        if (!quiet) {
          this.ui.toast(`自動拡張！ 整数 +${format(this.state.lastExpandGain)}`);
          this.lastAutoToast = now;
        }
        this.state.lastExpandGain = null;
      } else if (carries > 0 && !quiet) {
        this.ui.toast(`自動繰り上がり！ 桁 +${format(this.state.lastGain)}`);
        this.lastAutoToast = now;
      }
      if (now - this.lastRender >= RENDER_MS) {
        this.lastRender = now;
        this.ui.render();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

new Game().start();
