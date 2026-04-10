const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const IMAGES_DIR = path.join(DATA_DIR, 'images');
const MESSAGES_DIR = path.join(DATA_DIR, 'messages');
const DAILY_DIR = path.join(DATA_DIR, 'daily-reports');

/**
 * 初始化儲存目錄
 */
function initStorage() {
  [DATA_DIR, IMAGES_DIR, MESSAGES_DIR, DAILY_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
  console.log('[Storage] 儲存目錄初始化完成');
}

/**
 * 取得今天的日期字串 YYYY-MM-DD
 */
function getDateStr(date = new Date()) {
  return date.toISOString().split('T')[0];
}

/**
 * 取得今天的訊息檔案路徑
 */
function getMessagesFilePath(dateStr) {
  return path.join(MESSAGES_DIR, `${dateStr}.json`);
}

/**
 * 讀取某天的訊息列表
 */
function loadMessages(dateStr) {
  const filePath = getMessagesFilePath(dateStr);
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  }
  return [];
}

/**
 * 儲存一則訊息
 */
function saveMessage(messageData) {
  const dateStr = getDateStr(new Date(messageData.timestamp));
  const filePath = getMessagesFilePath(dateStr);
  const messages = loadMessages(dateStr);
  messages.push(messageData);
  fs.writeFileSync(filePath, JSON.stringify(messages, null, 2), 'utf-8');
  console.log(`[Storage] 訊息已儲存: ${dateStr} (共 ${messages.length} 則)`);
}

/**
 * 儲存圖片檔案，回傳本地檔案路徑
 */
function saveImage(imageBuffer, messageId, dateStr) {
  const dateImageDir = path.join(IMAGES_DIR, dateStr);
  if (!fs.existsSync(dateImageDir)) {
    fs.mkdirSync(dateImageDir, { recursive: true });
  }
  const fileName = `${messageId}.jpg`;
  const filePath = path.join(dateImageDir, fileName);
  fs.writeFileSync(filePath, imageBuffer);
  console.log(`[Storage] 圖片已儲存: ${filePath}`);
  return filePath;
}

/**
 * 產生每日整理報告
 */
function generateDailyReport(dateStr) {
  const messages = loadMessages(dateStr);

  if (messages.length === 0) {
    console.log(`[Storage] ${dateStr} 無訊息，跳過報告`);
    return null;
  }

  const textMessages = messages.filter(m => m.type === 'text');
  const imageMessages = messages.filter(m => m.type === 'image');
  const stickerMessages = messages.filter(m => m.type === 'sticker');
  const otherMessages = messages.filter(m => !['text', 'image', 'sticker'].includes(m.type));

  // 統計發訊者
  const senderStats = {};
  messages.forEach(m => {
    const name = m.senderName || m.senderId || '未知';
    senderStats[name] = (senderStats[name] || 0) + 1;
  });

  const report = {
    date: dateStr,
    generatedAt: new Date().toISOString(),
    summary: {
      totalMessages: messages.length,
      textCount: textMessages.length,
      imageCount: imageMessages.length,
      stickerCount: stickerMessages.length,
      otherCount: otherMessages.length,
    },
    senderStats,
    textMessages: textMessages.map(m => ({
      time: m.timestamp,
      sender: m.senderName || m.senderId,
      text: m.text,
    })),
    imageFiles: imageMessages.map(m => ({
      time: m.timestamp,
      sender: m.senderName || m.senderId,
      localPath: m.localImagePath,
    })),
  };

  const reportPath = path.join(DAILY_DIR, `${dateStr}-report.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`[Storage] 每日報告已產生: ${reportPath}`);

  return report;
}

/**
 * 列出所有可用的每日報告
 */
function listDailyReports() {
  if (!fs.existsSync(DAILY_DIR)) return [];
  return fs.readdirSync(DAILY_DIR)
    .filter(f => f.endsWith('-report.json'))
    .map(f => f.replace('-report.json', ''))
    .sort()
    .reverse();
}

/**
 * 讀取特定日期的報告
 */
function loadDailyReport(dateStr) {
  const reportPath = path.join(DAILY_DIR, `${dateStr}-report.json`);
  if (fs.existsSync(reportPath)) {
    return JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
  }
  return null;
}

module.exports = {
  initStorage,
  getDateStr,
  saveMessage,
  saveImage,
  loadMessages,
  generateDailyReport,
  listDailyReports,
  loadDailyReport,
  DATA_DIR,
  IMAGES_DIR,
};
