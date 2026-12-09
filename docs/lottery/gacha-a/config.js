// アーティストごとに差し替える部分（スキン）。ガチャ本体・抽選ロジックは共通。
export const SKIN = {
  id: 'ayumu-imazu-budokan-2027',
  artist: 'Ayumu Imazu',
  event: 'Ayumu Imazu LIVE 2027 at 日本武道館',
  titleJp: '日本武道館',
  titleEn: 'NIPPON BUDOKAN',
  date: '2027.01.31',
  booth: 'FC BOOTH PRESENT',
  boothJp: '全員プレゼント　はずれなし',
  colors: {
    accent: '#E3DE2B', // 武道館KVのライムイエロー
    ink: '#0A0A0A',
    paper: '#F2F1EC',
  },
  assets: {
    logo: 'assets/logo_ayumu.svg', // fill="currentColor" の SVG
    kv: 'assets/kv_budokan.jpg',   // 公演キービジュアル（事務所確認前の仮素材）
    // KV のうち背景に使う範囲（画像の幅・高さに対する割合）と、背景での置き方（単位はガチャ本体と同じ）
    kvBackdrop: {
      figure: [0, 0.207, 1, 0.72], // 人物の範囲 [左, 上, 右, 下]。この縦の範囲の左端の列が空のグラデーションになる
      figureX: 2.3, // 右上の空に置く（ガチャの真後ろが 0）
      figureY: 3.25,
      figureH: 2.45,
      skyline: [0.76, 0.9], // 街並みのシルエット
      skylineH: 0.75,
    },
  },
  prizes: {
    A: { label: 'A賞', name: 'ミーグリ参加券', en: 'MEET & GREET TICKET', stock: 10 },
    B: { label: 'B賞', name: 'ピクチャーチケット', en: 'PICTURE TICKET', stock: 2000 },
    C: { label: 'C賞', name: '武道館ステッカー', en: 'BUDOKAN STICKER', stock: 1500 },
  },
  // A賞を出し切る時間帯（当日の時刻）。開場時刻が決まったら差し替える
  aWindow: { start: '11:00', deadline: '16:00' },
};
