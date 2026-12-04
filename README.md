# 墨光 Ink & Light

一個有精選輪播、系列瀏覽、手勢大圖與共享按讚數的攝影作品集。首版使用九張授權示範照片，各張原始來源收錄在網站頁尾和 `public/photos/credits.json`。

## 本機執行

需要 Node.js 22.13 或以上版本。專案沒有額外的 npm 套件依賴。

```sh
npm run dev
```

開啟終端機服務所在的 http://localhost:3000 。本機按讚記錄保存在 `.local/gallery.db`。使用 `npm test` 可驗證不同訪客的總數、重複按讚和取消讚。

## 編輯作品與分類

1. 將自己的 WebP 照片放進 `public/photos/`，並更新同目錄的 `credits.json`。
2. 每張記錄包含永久且唯一的 `id`、`file`、`title`、`alt`、`category`、`width` 和 `height`。替換成不同作品時使用新的 ID，避免沿用舊作品的讚數。
3. 照片陣列順序就是策展排序。使用新的分類名稱會自動產生分類按鈕。照片可附上攝影者 `photographer` 與 `source` 連結。
4. 將要輪播的作品加上 `featured`（從 1 開始的序號）及 `english`（英文作品名）。更換首張照片時，一併調整首頁的預載連結。改用自己的作品後，可更新頁尾與關於視窗的示範影像說明。
5. 若使用照片裁切位置 `position`，接受 CSS object-position 值。大圖會顯示完整影像。

## 部署與按讚

`npm run build` 產生 `dist/server/index.js`（ES module Worker，含所有靜態資源）。在支援 Cloudflare Workers API 的環境部署，綁定名為 `DB` 的 D1 資料庫，並套用 `drizzle/0001_photo_likes.sql`。Sites 設定在 `.openai/hosting.json`，複製為獨立專案時換成自己的 Site ID。單用 GitHub Pages 無法執行這個 Worker。

瀏覽器利用第一方匿名 cookie 記住按讚。伺服器以照片 ID 與匿名訪客 ID 作為共同主鍵，每個瀏覽器對一張照片最多計一次。清除 cookie 或更換瀏覽器會視為新訪客。頁面預設採用策展排序，訪客可切換為最多讚；票數相同時維持策展順序。
