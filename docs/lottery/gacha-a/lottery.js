// 抽選ロジック。押した瞬間に結果を決め、演出はそれを見せるだけ。
// 端末 1 台で完結させるため、発行数と履歴は localStorage に残す（電源断でも続きから）。
const MIN = 60 * 1000;

function todayAt(hhmm, now) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export class Lottery {
  constructor(skin) {
    this.skin = skin;
    this.key = `gacha:${skin.id}`;
    this.state = this.load();
  }

  load() {
    try {
      const s = JSON.parse(localStorage.getItem(this.key));
      if (s && s.issued) return s;
    } catch {}
    return { issued: { A: 0, B: 0, C: 0 }, history: [] };
  }

  save() {
    localStorage.setItem(this.key, JSON.stringify(this.state));
  }

  reset() {
    this.state = { issued: { A: 0, B: 0, C: 0 }, history: [] };
    this.save();
  }

  remaining(rank) {
    return this.skin.prizes[rank].stock - this.state.issued[rank];
  }

  // A賞の当選確率。締切までの残り回数の見込みに対して残り本数を均等に割り当てる
  probabilityA(now = Date.now()) {
    const remA = this.remaining('A');
    if (remA <= 0) return 0;
    const start = todayAt(this.skin.aWindow.start, now);
    const deadline = todayAt(this.skin.aWindow.deadline, now);
    if (now < start) return 0;
    if (now >= deadline) return 1;
    // 直近 30 分の回転数から、締切までに何回回るかを見積もる（最低 1 分 1 回）
    const since = Math.max(start, now - 30 * MIN);
    const recent = this.state.history.filter((h) => h.t >= since).length;
    const perMs = Math.max(recent / Math.max(now - since, MIN), 1 / MIN);
    const expected = perMs * (deadline - now);
    return Math.min(1, remA / Math.max(1, expected));
  }

  pick(now) {
    if (Math.random() < this.probabilityA(now)) return 'A';
    const remB = this.remaining('B');
    const remC = this.remaining('C');
    if (remB + remC <= 0) return this.remaining('A') > 0 ? 'A' : null;
    return Math.random() * (remB + remC) < remB ? 'B' : 'C';
  }

  // force はデモ用（右上の A/B/C）。在庫・履歴には数えず、いつでもその賞を出す
  draw(force) {
    if (force) return { rank: force, serial: this.state.history.length + 1, prize: this.skin.prizes[force], demo: true };
    const now = Date.now();
    const rank = this.pick(now);
    if (!rank) return null;
    this.state.issued[rank]++;
    this.state.history.push({ t: now, rank });
    this.save();
    return { rank, serial: this.state.history.length, prize: this.skin.prizes[rank] };
  }
}
