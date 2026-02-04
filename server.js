/**
 * PartnerHub - 協作需求管理平台
 * 伺服器主程式
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const Database = require('better-sqlite3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// 中介軟體
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 初始化資料庫
const db = new Database('partnerhub.db');

// 建立資料表
db.exec(`
  -- 需求任務表
  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,           -- 'help' | 'task'
    title TEXT NOT NULL,
    description TEXT,
    priority TEXT DEFAULT 'normal', -- 'low' | 'normal' | 'high' | 'urgent'
    status TEXT DEFAULT 'pending', -- 'pending' | 'in_progress' | 'completed' | 'archived'
    created_by TEXT NOT NULL,     -- 'hyperia' | 'partner'
    assignee TEXT,                -- 'hyperia' | 'partner' | null
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  -- 行程安排表
  CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time TEXT NOT NULL,
    end_time TEXT,
    all_day INTEGER DEFAULT 0,
    color TEXT DEFAULT '#3B82F6',
    created_by TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  -- 會議記錄表
  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    attendees TEXT,               -- JSON array of names
    notes TEXT,
    action_items TEXT,            -- JSON array of action items
    created_by TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  -- 每日想法表
  CREATE TABLE IF NOT EXISTS thoughts (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    author TEXT NOT NULL,         -- 'hyperia' | 'partner'
    date TEXT NOT NULL,           -- YYYY-MM-DD
    mood TEXT,                    -- optional mood/emoji
    tags TEXT,                    -- JSON array of tags
    is_pinned INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now', 'localtime'))
  );

  -- 同步追蹤表（用於推播更新）
  CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id TEXT NOT NULL,
    action TEXT NOT NULL,         -- 'insert' | 'update' | 'delete'
    timestamp TEXT DEFAULT (datetime('now', 'localtime'))
  );
`);

// ============ WebSocket 即時同步 ============
const clients = new Set();

wss.on('connection', (ws) => {
  console.log('客戶端連線已建立');
  clients.add(ws);
  
  ws.on('close', () => {
    console.log('客戶端已斷線');
    clients.delete(ws);
  });
});

// 廣播更新到所有客戶端
function broadcastUpdate(tableName, action, recordId) {
  const message = JSON.stringify({
    type: 'update',
    table: tableName,
    action: action,
    recordId: recordId,
    timestamp: new Date().toISOString()
  });
  
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
  
  // 記錄同步
  db.prepare('INSERT INTO sync_log (table_name, record_id, action) VALUES (?, ?, ?)').run(tableName, recordId, action);
}

// ============ API 路由 ============

// --- 需求任務 API ---

// 取得所有任務
app.get('/api/requests', (req, res) => {
  const requests = db.prepare('SELECT * FROM requests ORDER BY created_at DESC').all();
  res.json(requests);
});

// 新增任務
app.post('/api/requests', (req, res) => {
  const { type, title, description, priority, created_by, assignee } = req.body;
  const id = uuidv4();
  
  db.prepare(`
    INSERT INTO requests (id, type, title, description, priority, created_by, assignee)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, type, title, description, priority || 'normal', created_by, assignee);
  
  broadcastUpdate('requests', 'insert', id);
  res.json({ id });
});

// 更新任務狀態
app.patch('/api/requests/:id', (req, res) => {
  const { id } = req.params;
  const { status, assignee, priority } = req.body;
  
  db.prepare(`
    UPDATE requests 
    SET status = COALESCE(?, status),
        assignee = COALESCE(?, assignee),
        priority = COALESCE(?, priority),
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(status, assignee, priority, id);
  
  broadcastUpdate('requests', 'update', id);
  res.json({ success: true });
});

// 刪除任務
app.delete('/api/requests/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM requests WHERE id = ?').run(id);
  broadcastUpdate('requests', 'delete', id);
  res.json({ success: true });
});

// --- 行程安排 API ---

// 取得所有行程
app.get('/api/schedules', (req, res) => {
  const schedules = db.prepare('SELECT * FROM schedules ORDER BY start_time ASC').all();
  res.json(schedules);
});

// 新增行程
app.post('/api/schedules', (req, res) => {
  const { title, description, location, start_time, end_time, all_day, color, created_by } = req.body;
  const id = uuidv4();
  
  db.prepare(`
    INSERT INTO schedules (id, title, description, location, start_time, end_time, all_day, color, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, title, description, location, start_time, end_time, all_day ? 1 : 0, color || '#3B82F6', created_by);
  
  broadcastUpdate('schedules', 'insert', id);
  res.json({ id });
});

// 刪除行程
app.delete('/api/schedules/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
  broadcastUpdate('schedules', 'delete', id);
  res.json({ success: true });
});

// --- 會議記錄 API ---

// 取得所有會議
app.get('/api/meetings', (req, res) => {
  const meetings = db.prepare('SELECT * FROM meetings ORDER BY date DESC').all();
  res.json(meetings);
});

// 新增會議
app.post('/api/meetings', (req, res) => {
  const { title, date, attendees, notes, action_items, created_by } = req.body;
  const id = uuidv4();
  
  db.prepare(`
    INSERT INTO meetings (id, title, date, attendees, notes, action_items, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, title, date, JSON.stringify(attendees || []), notes, JSON.stringify(action_items || []), created_by);
  
  broadcastUpdate('meetings', 'insert', id);
  res.json({ id });
});

// 刪除會議
app.delete('/api/meetings/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM meetings WHERE id = ?').run(id);
  broadcastUpdate('meetings', 'delete', id);
  res.json({ success: true });
});

// --- 每日想法 API ---

// 取得當天想法
app.get('/api/thoughts', (req, res) => {
  const { date } = req.query;
  let query = 'SELECT * FROM thoughts';
  const params = [];
  
  if (date) {
    query += ' WHERE date = ?';
    params.push(date);
  }
  query += ' ORDER BY is_pinned DESC, created_at DESC';
  
  const thoughts = db.prepare(query).all(...params);
  res.json(thoughts);
});

// 新增想法
app.post('/api/thoughts', (req, res) => {
  const { content, author, date, mood, tags } = req.body;
  const id = uuidv4();
  const thoughtDate = date || new Date().toISOString().split('T')[0];
  
  db.prepare(`
    INSERT INTO thoughts (id, content, author, date, mood, tags)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, content, author, thoughtDate, mood, JSON.stringify(tags || []));
  
  broadcastUpdate('thoughts', 'insert', id);
  res.json({ id });
});

// 刪除想法
app.delete('/api/thoughts/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM thoughts WHERE id = ?').run(id);
  broadcastUpdate('thoughts', 'delete', id);
  res.json({ success: true });
});

// 釘選/取消釘選想法
app.patch('/api/thoughts/:id/pin', (req, res) => {
  const { id } = req.params;
  const { is_pinned } = req.body;
  
  db.prepare('UPDATE thoughts SET is_pinned = ? WHERE id = ?').run(is_pinned ? 1 : 0, id);
  broadcastUpdate('thoughts', 'update', id);
  res.json({ success: true });
});

// --- 同步狀態 API ---
app.get('/api/sync/status', (req, res) => {
  const lastSync = db.prepare('SELECT * FROM sync_log ORDER BY id DESC LIMIT 1').get();
  res.json({ 
    connected: true,
    lastSync: lastSync?.timestamp || null,
    clientsCount: clients.size
  });
});

// 啟動伺服器
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════╗
║     PartnerHub 伺服器已啟動 🚀                  ║
║                                                ║
║   本地端：http://localhost:${PORT}                ║
║   即時同步：已啟用                              ║
║                                                ║
║   功能模組：                                   ║
║   ✓ 需求任務管理                               ║
║   ✓ 行程安排                                   ║
║   ✓ 會議記錄                                   ║
║   ✓ 每日想法牆                                 ║
╚════════════════════════════════════════════════╝
  `);
});
