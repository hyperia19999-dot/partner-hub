# PartnerHub - 協作管理中心

一個專為情侶/夥伴設計的協作管理平台，即時同步所有資料。

## 功能特色

### 📋 需求任務管理
- 區分「幫忙需求」與「任務事項」
- 優先度設定（普通/高/緊急）
- 指派功能
- 狀態追蹤（待處理/進行中/已完成）

### 📅 行程安排
- 日曆式行程管理
- 支援全天事件
- 自定義顏色標籤
- 地點與說明欄位

### 📝 會議記錄
- 記錄每次討論的重點
- 追蹤待辦事項
- 與會者追蹤

### 💭 想法牆
- 每日想法/心情記錄
- 標籤分類
- 釘選重要想法
- 時間篩選（今天/本週/全部）

### 🔄 即時同步
- WebSocket 雙向同步
- 任何更新即時推送到所有裝置
- 離線自動重連

## 快速開始

### 安裝依賴
```bash
cd partner-hub
npm install
```

### 啟動伺服器
```bash
npm start
```

### 開啟應用程式
瀏覽器開啟：`http://localhost:3000`

## 使用說明

1. **選擇身份**：點擊左上角切換「Hyperia」或「夥伴」
2. **新增資料**：在各分頁填寫表單後點擊新增
3. **即時同步**：所有資料會自動同步到另一個裝置
4. **篩選查看**：使用篩選功能快速找到需要的資料

## 技術架構

- **前端**：原生 HTML/CSS/JavaScript（無框架依賴）
- **後端**：Node.js + Express
- **即時通訊**：WebSocket
- **資料庫**：SQLite（輕量、零配置）
- **部署**：支援本地或雲端伺服器

## 專案結構

```
partner-hub/
├── server.js         # 後端伺服器
├── package.json      # 專案配置
├── partnerhub.db     # SQLite 資料庫（執行後自動建立）
└── public/
    └── index.html    # 前端應用
```

## 生產環境部署

### 使用 PM2
```bash
npm install -g pm2
pm2 start server.js --name "partner-hub"
pm2 save
pm2 startup
```

### 使用 Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

## 自訂配置

修改 `server.js` 中的：
- `PORT`：伺服器連接埠（預設 3000）

---

Made with ❤️ for couples and partners
