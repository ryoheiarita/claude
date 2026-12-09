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
    // KV から作った素材（tools/build_kv_assets.py で作り直せる）
    kvPlate: 'assets/kv_plate.jpg', // 文字を消した写真
    kvTitle: 'assets/kv_title.png', // Ayumu Imazu / 日本武道館 / NIPPON BUDOKAN
    kvDate: 'assets/kv_date.png', // 2027.01.31
    // 背景（ホリゾント）での置き方。単位はガチャ本体と同じ。横はガチャの真後ろが 0、高さは床が 0
    kvBackdrop: {
      // 人物の写真: 右側（ドームの右端〜画面の右端）の中央に人物が来る大きさ・位置
      plateX: 3.1, // 写真の中心
      plateH: 3.57, // 写真の高さ
      horizonRow: 0.83, // 写真のこの行（街並みの足元）を
      horizon: 0.84, // この高さに合わせる（その下の地面は R の途中で黒へ溶かす）
      groundRow: 0.68, // この行から下（地平線の上の空・街並み・地面）を左右に並べてつなぐ
      groundFeather: 0.35,
      skyBlend: 1.4, // 帯の上の行を空へ伸ばす高さ
      // 文字の入れ方のパターン（右上の T1〜T3、または URL の ?type=1〜3 で切り替え）。
      // block: left（左端）・width（横幅）・centerY（上下の中心）。items を上から同じ横幅で積む。
      // 待機画面の中心が背景に当たる高さは約 2.27、ドームは横 ±1.9 にかかる
      stretch: { title: 1.06, date: 1.12 }, // 壁を見下ろす角度で縦が縮んで見える分の補正
      gap: 0.1,
      patterns: {
        1: [{ left: -4.15, width: 1.95, centerY: 2.27, items: ['title', 'date'] }], // 左にまとめる
        2: [
          { left: -4.15, width: 1.95, centerY: 2.27, items: ['title'] }, // 左に日本武道館
          { left: 2.2, width: 1.95, centerY: 2.27, items: ['date'] }, // 右に日付
        ],
        3: [
          { left: -3.4, width: 6.8, centerY: 3.55, items: ['title'], stretch: { title: 1.0 } }, // KV のように大きく上下に
          { left: -3.4, width: 6.8, centerY: 1.15, items: ['date'], stretch: { date: 1.3 } },
        ],
      },
      // 縦長モニターでは、KV と同じく文字をドームの上に中央でまとめる
      portrait: {
        plateX: 2.2,
        patterns: {
          1: [{ left: -1.75, width: 3.5, centerY: 5.75, items: ['title', 'date'] }],
          2: [{ left: -1.75, width: 3.5, centerY: 5.75, items: ['title', 'date'] }],
          3: [{ left: -2.6, width: 5.2, centerY: 5.6, items: ['title', 'date'] }],
        },
      },
    },
  },
  prizes: {
    A: { label: 'A賞', name: 'ミーグリ参加券', en: 'MEET & GREET TICKET', stock: 10 },
    B: { label: 'B賞', name: 'ピクチャーチケット', en: 'PICTURE TICKET', stock: 2000 },
    C: { label: 'C賞', name: '武道館ステッカー', en: 'BUDOKAN STICKER', stock: 1500 },
  },
  sound: false, // 効果音を鳴らすか（いまはオフ。audio.js の音はそのまま残してある）
  // A賞を出し切る時間帯（当日の時刻）。開場時刻が決まったら差し替える
  aWindow: { start: '11:00', deadline: '16:00' },
};
