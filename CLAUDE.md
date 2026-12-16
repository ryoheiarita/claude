# BWITHU プロトタイプサイト (このリポジトリ)

このリポジトリの `docs/` が GitHub Pages でそのまま公開されている。
- 公開 URL: https://ryoheiarita.github.io/claude/ (フォルダ `docs/foo/` → `https://ryoheiarita.github.io/claude/foo/`)
- main に push すると 1〜2 分で反映される。ビルドは無い (静的な HTML / CSS / JS / 画像をそのまま置く)。
- 複数のデザイナーが同じ main に push する。返答・コミットメッセージ・説明は日本語。

プロトを追加・更新して公開するときは、スキル `/proto-publish` (`.claude/skills/proto-publish/SKILL.md`) の手順に従う。

## 必ず守ること
1. **作業の前に `git pull --rebase`**。他の人の push を先に取り込む。push で弾かれたらもう一度 `git pull --rebase` してから push。**`--force` は絶対に使わない。**
2. **公開する .html には必ずゲートと robots を付ける** (`<head>` の先頭):
   ```html
   <meta name="robots" content="noindex, nofollow">
   <script src="../gate.js"></script>
   ```
   `gate.js` は `docs/gate.js`。深さに合わせて `../` の数を変える (`docs/foo/index.html` は `../gate.js`、`docs/foo/bar/index.html` は `../../gate.js`)。
   ゲートは見た目だけの鍵で、**リポジトリ自体は公開 (Public)**。パスワード・トークン・個人情報・契約書などはファイルにもコミットにも入れない。パスワードをチャットや文書に書き写さない。
3. **自分のプロトのフォルダだけを触る。** 他の人のフォルダ・`docs/gate.js`・リポジトリ直下のファイル (`docs/` の外) は、頼まれたとき以外は変えない。共有で触ってよいのは `docs/index.html` (トップ一覧) にカードを足す・直すところだけ。
4. **`git add` はファイル/フォルダを名指しする。** `git add -A` / `git add .` は使わない (`.DS_Store` や作業用の素材が混ざるため)。
5. push の前に `python3 tools/check_site.py` を実行して `OK` を確認する。
6. 1 ファイル 50MB を超えるもの (動画など) は置かない。圧縮するか、外部の共有リンクにする。

## フォルダの決まり
- 1 プロト = `docs/<名前>/` 1 フォルダ。名前は英小文字・数字・`_` / `-` だけ (例 `docs/fan_letter/`)。入口は `index.html`。
- 中の画像やフォントは同じフォルダの中 (`docs/<名前>/assets/` など) に置き、相対パスで読む。
- 同じテーマで案が複数あるときは `docs/<名前>/a/`, `docs/<名前>/b/` のようにし、`docs/<名前>/index.html` を案の一覧にする (例 `docs/lottery/`)。
- 各プロトの左上などに、トップ一覧へ戻るリンク (`../`) を置くと親切。

## 確認
- ローカルで見るときはリポジトリ直下で `python3 -m http.server 8123` (プレビューの設定名 `badge-static`) → http://localhost:8123/docs/<名前>/
- push のあと 1〜2 分待って公開 URL を開き、表示を確かめてから URL をユーザーに伝える。

## 有田さん (リポジトリの持ち主) の作業について
有田さんのプロトは開発版が Dropbox の `bwu/<名前>/` にあり、そこから `docs/` に写して公開している。その場合は各プロトの手順 (Claude のメモリ) を優先する。
