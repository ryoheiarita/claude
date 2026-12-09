# FCブース ガチャ（Ayumu Imazu 武道館 2027.01.31）

Three.js の 3D ガチャ。11/25 の定例で決まった仕様（ブース 1 台で完結・オフライン・はずれなし）と、12/3 の「C. ガチャ」で進める決定に沿っている。

## 開き方
ES Modules を使うので、ファイルをダブルクリックしただけでは動かない。ローカルサーバーで開く。

```bash
cd ~/claude/bwu/roulette/gacha
python3 -m http.server 8765
# ブラウザで http://localhost:8765/ → F で全画面
```

## 操作
| キー | 動き |
| --- | --- |
| Space / Enter / クリック | 回す → 結果 → もう一度押すと待機画面へ（外付けボタンは Space に割り当てる） |
| 1 / 2 / 3 | 次の結果を A / B / C に固定（デモ用） |
| D | 残り在庫と A賞の確率を表示 |
| F | 全画面 |

## 構成
- `config.js` … アーティストごとに差し替える部分（色・ロゴ・KV・景品名・在庫・A賞の時間帯）
- `lottery.js` … 抽選。押した瞬間に結果を決める。A賞は締切（16:00）までに出し切るよう回転数から確率を調整。発行数は localStorage に保存
- `main.js` … 3D の演出（待機 → ハンドル → 取り出し口 → カプセルが開く → 景品カード）
- `audio.js` … 効果音（WebAudio で合成。音源ファイルなし）。いまは `config.js` の `sound: false` で鳴らしていない
- `vendor/three/` … three.js r187（同梱。ネット不要）
- `tools/build_kv_assets.py` … KV から背景用の素材（文字を消した写真 `kv_plate.jpg`、文字 `kv_title.png`・`kv_date.png`）を作る。腕で隠れた「道」のしんにょう・「武」の点・U は描き足している。KV を差し替えたら `python3 tools/build_kv_assets.py`
- 背景は床から壁へ R でつながるホリゾント。写真・街並み・文字の置き方は `config.js` の `kvBackdrop`（縦長モニター用の配置もある）
- `video/` … 獲得までの動画（`?capture` で 1 フレームずつ書き出し、音も同期）
- `assets/NotoSansJP-Black-subset.woff2` … 画面で使う文字だけのサブセット。文言を変えたら作り直す

## 仮のもの・未確定
- `assets/kv_budokan.jpg` は PR TIMES のプレスリリース画像。使ってよいか事務所確認が要る
- A賞の時間帯 `11:00〜16:00` は仮（開場時刻が未確定）
- 景品の画像は未入手のため、カードは文字だけ
- 管理画面（裏）は未着手
