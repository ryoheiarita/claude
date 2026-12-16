---
name: proto-publish
description: BWITHU プロトタイプサイト (このリポジトリの docs/ = GitHub Pages) にプロトを新しく追加する・更新して公開するときの手順。「プロトサイトに上げて」「公開して」「サイトに載せて」「一覧に追加して」と言われたときに使う。
---

# プロトをプロトサイトに公開する

前提とルールはリポジトリ直下の `CLAUDE.md`。ここでは手順だけを書く。

## 0. 最初に聞くこと (分からないときだけ)
- 新しいプロトか、既存プロトの更新か。既存なら `docs/` のどのフォルダか。
- 新しいなら: フォルダ名 (英小文字)、トップ一覧に出すタイトルと 1〜2 行の説明、どのセクションに入れるか (既存セクションか新しいセクションか)。
- 元になるファイルの場所 (手元の HTML フォルダ、Claude のアーティファクト、Figma の URL など)。
推測で決められるもの (フォルダ名の案、説明文の下書き) は案を出して確認する。

## 1. 最新にする
```bash
git status            # 自分の未コミットの変更が無いか確認
git pull --rebase
```
未コミットの変更があり pull できないときは、内容をユーザーに見せてどうするか聞く (勝手に捨てない)。

## 2. ファイルを置く
- `docs/<名前>/index.html` と、そのページが読む画像・CSS・JS を同じフォルダの中に置く。
- 手元のフォルダから写すときは中身を確認してから写す (`.DS_Store`、`node_modules`、元データの .psd / .fig / 大きな動画は写さない)。
- 外のフォルダや別プロトのファイルを `../../` で読みにいかない (共有の `gate.js` だけは例外)。
- Claude のアーティファクトから持ってくる場合: アーティファクトは `<!DOCTYPE html>` や `<head>` が無いことがあるので、完全な HTML (`<!DOCTYPE html><html lang="ja"><head>…<meta charset="UTF-8"><meta name="viewport" …>`) に包む。

## 3. ゲートと robots を付ける
すべての公開 .html の `<head>` の先頭に (深さに合わせて `../` を調整):
```html
<meta name="robots" content="noindex, nofollow">
<script src="../gate.js"></script>
```
iframe で読み込むだけの子ページも、単体で開けてしまうので付ける。

## 4. トップ一覧 (`docs/index.html`) にカードを足す (新しいプロトのとき)
既存のカードを 1 つ真似る。構成は次の 3 か所:

1. `<style>` の `.card-icon.xxx` が並んでいるところに、アイコンの背景を 1 行足す:
   ```css
   .card-icon.<名前> { background: linear-gradient(135deg, #色1 0%, #色2 100%); }
   ```
2. 入れたいセクションの `<div class="cards">` の中にカードを足す。新しいセクションなら `<div class="section">` ごと足す (ジェネレーターの前あたり):
   ```html
   <div class="section">
     <div class="section-title">セクション名</div>
     <div class="cards">
       <a class="card" href="<名前>/">
         <div class="card-icon <名前>">
           <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><!-- 24x24 の線アイコン --></svg>
         </div>
         <div class="card-body">
           <div class="card-title">タイトル</div>
           <div class="card-desc">何のプロトか 1〜2 行 (前提・見どころ)</div>
         </div>
         <div class="card-arrow">&rsaquo;</div>
       </a>
     </div>
   </div>
   ```
3. 他の人のカードは並び順も含めて変えない。

更新のときは、説明文が古くなっていればカードの `card-desc` だけ直す。

## 5. ローカルで確認
- プレビューの `badge-static` を起動 (無ければリポジトリ直下で `python3 -m http.server 8123`)。
- http://localhost:8123/docs/ でトップ一覧のカード → プロトの順に開き、ゲート (パスワード画面) が出ること、画像が全部読めていること、コンソールにエラーが無いことを確かめる。

## 6. チェック → コミット → push
```bash
python3 tools/check_site.py          # OK になるまで直す
git add docs/<名前> docs/index.html  # 名指しで add。-A / . は使わない
git status                           # 余計なファイルが入っていないか見る
git commit -m "<プロト名>: 何をしたか (日本語で短く)"
git push
```
- push が `rejected` (他の人が先に push した) なら `git pull --rebase` → `git push`。`docs/index.html` が衝突したら、両方のカードを残すように直して `git add docs/index.html` → `git rebase --continue`。
- `--force` は使わない。認証エラーならユーザーに `gh auth login` をしてもらう。

## 7. 公開を確かめて伝える
1〜2 分待って `https://ryoheiarita.github.io/claude/<名前>/` を開き、表示を確認する (古い表示ならキャッシュなので少し待つか再読み込み)。
ユーザーには **公開 URL** と、何を変えたか (1〜3 行) を伝える。パスワードは書かない。
