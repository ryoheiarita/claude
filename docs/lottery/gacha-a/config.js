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
      plateX: 2.3, // 写真の中心（人物が右上の空に来る）
      plateH: 4.8, // 写真の高さ
      horizonRow: 0.83, // 写真のこの行（街並みの足元）を
      horizon: 0.5, // この高さに合わせる（その下の地面は R の途中で黒へ溶かす）
      groundRow: 0.68, // この行から下（地平線の上の空・街並み・地面）を左右に並べてつなぐ
      groundFeather: 0.35,
      skyBlend: 1.4, // 帯の上の行を空へ伸ばす高さ
      // 文字は待機画面でドームにかからない位置（左上と左下）。
      // stretchY: 壁を見下ろす角度で縦が縮んで見える分を補う
      title: { left: -3.85, top: 4.05, width: 2.3, stretchY: 1.06 },
      date: { left: -3.85, top: 2.0, width: 1.75, stretchY: 1.32 },
      // 縦長モニターでは、KV と同じく文字をドームの上に中央でまとめる
      portrait: {
        title: { left: -1.75, top: 6.3, width: 3.5, stretchY: 1.1 },
        date: { left: -1.35, top: 5.0, width: 2.7, stretchY: 1.15 },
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
