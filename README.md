# 口袋名單網頁範本

繁體中文 | [English](README.en.md)

把收藏的店家做成可以分享的網頁。放在 GitHub Pages 上就能用，不需要主機、資料庫或金鑰。

## 功能

- 依分類、價格、地區和「營業中」篩選，也能搜尋店名、標籤和備註
- 在地圖上看店家位置，並依直線距離排序
- 支援手機版面與深淺色切換
- 貼上 Google 地圖的店家或清單連結，讓 AI Agent 新增店家
- 預設使用免費的 OpenStreetMap，也可以改用 Google 地圖

## 快速開始

1. 在本專案頁面按「Fork」或「Use this template」，建立自己的專案。
2. 到新專案的「Settings → Pages」，Source 選「Deploy from a branch」，Branch 選 `main` 和 `/ (root)`，按「Save」。
3. 等幾分鐘，打開 `https://<帳號>.github.io/<專案名稱>/`。
4. 編輯 `config.js`，改成自己的標題和出發點。
5. 依下一節新增店家。

> [!IMPORTANT]
> GitHub 免費帳號的 Pages 需要公開的專案。店家資料、備註和設定檔，任何人都看得到。

## 新增店家

### 方法一：使用 AI Agent

需要 Git、Python 3，以及會讀取 `AGENTS.md` 或 `CLAUDE.md` 的 Agent，例如 Claude Code 或 Codex。

1. 下載自己的專案：

   ```bash
   git clone https://github.com/<帳號>/<專案名稱>.git
   ```

2. 在專案資料夾開啟 Agent，貼上連結：

   ```text
   新增這家 https://maps.app.goo.gl/…
   備註：朋友推薦，要先訂位
   ```

   ```text
   把這份清單全部加進去 https://maps.app.goo.gl/…
   ```

3. 看過 Agent 的回報，確認店名、營業時間和價格。

注意事項：

- Agent 完成後會推送到 GitHub。想先檢查，請加一句「先不要公開」。
- 清單必須設成「知道連結的人都能看」。已經在名單裡的店會自動略過。
- 店家越多，花的時間和 Agent 用量越多。費用依你使用的 Agent 服務計算。

#### 定期加入新店

第一次使用時，Agent 會先向你要 Google 地圖清單的連結。加入完成後，它會問你要不要建立排程，定期把清單裡的新店加進來。你同意之前，不會建立任何排程。

之後想設定時，也可以直接說：

```text
幫我設定排程，定期同步清單
```

- Agent 需要有內建的排程功能。
- 使用本機排程時，電腦在執行時間必須開著。
- 每次執行都會使用 Agent 用量，沒有新店時也一樣。
- 排程只會新增店家，不會修改或刪除。
- 清單連結只存在排程裡，不會寫進公開的專案。

### 方法二：使用網頁編輯模式

1. 在網址最後加上 `?edit`，例如 `https://<帳號>.github.io/<專案名稱>/?edit`。
2. 按「新增店家」，貼上 Google 地圖的完整網址，按「儲存」。分類、價格和營業時間，之後按店家的「編輯」補上。
3. 按「下載 places.json」。
4. 按「上傳到 GitHub」，拖入檔案，再按「Commit changes」。

注意事項：

- 完整網址是電腦版網址列上的 `https://www.google.com/maps/place/…`。編輯模式讀不了 `maps.app.goo.gl` 短網址。
- 修改會先存在瀏覽器裡，上傳後才會公開。
- 其他人也能打開 `?edit`，但沒有你的 GitHub 權限，不能改你的網頁。

### 方法三：登入後直接新增

設定 [Cloudflare 同步](docs/sync.md)後，可以登入網頁，貼上店家的連結，或從 Google 地圖清單匯入新店。不用下載檔案或推送到 GitHub，手機也能用。

### 方法四：直接編輯檔案

編輯 `places.json`，格式見[店家資料格式](docs/data-format.md)。

## 修改店家和分類

建議交給 Agent 處理。它會同時更新店家和設定，並在完成後檢查格式。

### 使用 AI Agent（建議）

在專案資料夾開啟 Agent，直接說要改什麼：

```text
把「某某店」的分類改成串燒和宵夜
```

```text
刪除「某某店」
```

```text
把分類「西式」改名為「義美式」，店家也一起換
```

```text
新增分類「素食」，列出適合的店給我確認
```

### 自己修改店家

1. 在網址最後加上 `?edit`，找到店家後按「編輯」。
2. 修改欄位。分類可以選好幾個，第一個是主要分類，也決定顏色。
3. 按「儲存」。要刪除時，按「刪除」，再按「確定刪除？」。
4. 按「下載 places.json」，再上傳到 GitHub。

### 自己修改分類

分類寫在 `config.js` 的 `categories`，格式是 `名稱: '顏色', // 說明`。Agent 會依說明判斷新店要放哪一類。

- 新增：加一行名稱、顏色和說明。
- 改名：`config.js` 和 `places.json` 裡的舊名稱都要換掉。只改 `config.js` 時，舊店家仍會顯示舊名稱。
- 刪除：先把這一類的店換到其他分類，再刪掉那一行。

## 設定

所有設定都在 `config.js`。

| 設定                 | 說明                                                        | 預設值         |
| -------------------- | ----------------------------------------------------------- | -------------- |
| `title`              | 網頁標題                                                    | `我的口袋名單` |
| `startPoints`        | 計算距離的出發點，第一個是預設；`[]` 會使用所有店家的中心點 | 台北車站       |
| `categories`         | 大類與顏色                                                  | 十三個大類     |
| `prices`             | 每人價格的級距                                              | 四個級距       |
| `currency`           | 貨幣符號                                                    | `$`            |
| `timeZone`           | 判斷「營業中」的時區                                        | `Asia/Taipei`  |
| `googleMapsKey`      | Google 地圖金鑰，選填                                       | 空白           |
| `googleListPhotos`   | 清單是否顯示 Google 照片，有金鑰才有作用                    | `true`         |
| `syncUrl`            | 同步服務的網址，留空就不使用                                | 空白           |
| `language`、`region` | Google 地圖的語言和地區                                     | `zh-TW`、`TW`  |

要在網頁上標記去過、寫筆記，以及直接新增和刪除店家，請看 [Cloudflare 同步](docs/sync.md)。

要使用 Google 地圖，請先看完 [Google 地圖設定](docs/google-maps.md)。沒有限制用途和用量的金鑰可能會被盜用，並產生費用。

## 在電腦上預覽

在專案資料夾執行：

```bash
python3 -m http.server 8000
```

然後打開 `http://localhost:8000`。直接開啟 `index.html` 檔案無法使用。

## 開發

只有修改程式時才需要這一節。使用網頁和新增店家都不需要安裝這些工具。

需要 Node.js 和 [uv](https://docs.astral.sh/uv/)。第一次先安裝：

```bash
npm install
```

排版所有檔案：

```bash
npm run format
```

只檢查、不修改：

```bash
npm run format:check
```

JavaScript、CSS、HTML 和 Markdown 使用 Prettier，Python 使用 Ruff。`places.json` 由工具產生，不會被排版。

## 專案結構

| 路徑                                 | 用途                              |
| ------------------------------------ | --------------------------------- |
| `config.js`                          | 網頁設定                          |
| `places.json`                        | 店家資料                          |
| `index.html`、`app.js`、`style.css`  | 網頁本體                          |
| `privacy.html`                       | 隱私與資料來源說明                |
| `AGENTS.md`、`CLAUDE.md`             | AI Agent 的工作規範               |
| `tools/`                             | 讀取連結、新增和檢查店家的工具    |
| `docs/`                              | 詳細說明                          |
| `worker/`                            | 選用的同步服務，部署在 Cloudflare |
| `*.en.md`                            | 英文版文件                        |
| `vendor/`                            | 內附的 Leaflet 地圖套件           |
| `package.json`、`ruff.toml` 等設定檔 | 開發用的排版工具設定              |

## 已知限制

- 沒有設定 [Cloudflare 同步](docs/sync.md)時，網頁不會自動檢查 Google 地圖清單。清單有新店時，要再把連結交給 Agent，或請 Agent 設定排程。
- 從 Google 清單移除的店，不會從網頁自動刪除。
- 讀取清單使用 Google 地圖網頁的內部網址，沒有正式文件，Google 改版後可能會失效。
- 營業時間和價格可能過時，出發前請再確認。

## 使用的資源

- 地圖資料：[OpenStreetMap](https://www.openstreetmap.org/copyright)
- 地圖套件：[Leaflet](https://leafletjs.com/)，授權見 [`vendor/LICENSE-leaflet.txt`](vendor/LICENSE-leaflet.txt)
- 配色：[Flexoki](https://github.com/kepano/flexoki)

## 授權

本專案使用 [MIT 授權](LICENSE)。`vendor/` 裡的 Leaflet 使用它自己的授權。
