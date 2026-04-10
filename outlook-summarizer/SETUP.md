# Outlook 郵件自動摘要工具

每天早上 6:00 自動抓取前一天 18:00 到當天 06:00 的 Outlook 郵件，使用 Claude AI 進行摘要、分類、中英對照翻譯。

## 功能特色

- **自動排程**：每天早上 6:00 自動執行
- **智慧分類**：自動將郵件分為 6 大類
  - 🔴 需要做決定
  - 🟡 需要準備東西
  - 💰 付款相關
  - 🔵 需要回覆/行動
  - 📢 通知類（僅需知悉）
  - 📄 一般資訊
- **中英對照**：英文郵件自動翻譯，提供中英對照
- **行動提醒**：標註需要採取的行動和截止日期
- **Dashboard**：React 前端元件可整合到現有系統

## 設定步驟

### 1. Azure AD 設定（取得 Outlook API 權限）

1. 前往 [Azure Portal](https://portal.azure.com)
2. **Azure Active Directory** → **App registrations** → **New registration**
3. 填寫名稱（如 `email-summarizer`），選擇帳戶類型
4. 註冊後記下：
   - **Application (client) ID** → `AZURE_CLIENT_ID`
   - **Directory (tenant) ID** → `AZURE_TENANT_ID`
5. **Certificates & secrets** → **New client secret** → 記下 secret value → `AZURE_CLIENT_SECRET`
6. **API permissions** → **Add a permission** → **Microsoft Graph** → **Application permissions**：
   - `Mail.Read`
   - `Mail.ReadBasic.All`
7. 點選 **Grant admin consent**

### 2. 安裝與啟動

```bash
cd outlook-summarizer

# 複製環境設定
cp .env.example .env

# 編輯 .env 填入你的 API 金鑰
nano .env

# 安裝套件
npm install

# 啟動服務（包含自動排程 + API）
npm start
```

### 3. 手動測試

```bash
# 透過 API 立即執行
curl -X POST http://localhost:3001/api/summarize/now

# 或直接用 script
npm run fetch-now
```

### 4. 手機設定（自動通知）

**方法 A：iOS 捷徑 (Shortcuts)**
1. 開啟「捷徑」App → 新增自動化 → 特定時間（06:05）
2. 加入「取得 URL 內容」動作：`GET http://你的伺服器:3001/api/summary/latest`
3. 加入「顯示通知」動作顯示摘要

**方法 B：Android Tasker**
1. 新增 Profile → Time → 06:05
2. Task → HTTP Request → `GET http://你的伺服器:3001/api/summary/latest`
3. 加入 Notify 動作顯示結果

**方法 C：持續運行（推薦）**
使用 PM2 保持服務常駐：
```bash
npm install -g pm2
pm2 start server.js --name outlook-summarizer
pm2 save
pm2 startup  # 開機自動啟動
```

## API 端點

| 方法 | 路徑 | 說明 |
|------|------|------|
| POST | `/api/summarize/now` | 立即執行摘要 |
| POST | `/api/summarize/range` | 自訂時間範圍 `{startTime, endTime}` |
| GET | `/api/summary/latest` | 取得最新摘要 |
| GET | `/api/summary/:date` | 取得指定日期摘要 (YYYY-MM-DD) |
| GET | `/api/summaries` | 歷史摘要列表 |
| GET | `/api/health` | 健康檢查 |

## 專案結構

```
outlook-summarizer/
├── server.js          # Express 伺服器 + 排程
├── emailFetcher.js    # Microsoft Graph API 郵件抓取
├── summarizer.js      # Claude AI 摘要/分類/翻譯
├── scripts/
│   └── fetch-now.js   # 手動執行腳本
├── data/              # 摘要結果 JSON (自動產生)
├── .env.example       # 環境變數範本
└── package.json
```
