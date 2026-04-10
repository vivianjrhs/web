require('dotenv').config();

const express = require('express');
const line = require('@line/bot-sdk');
const cron = require('node-cron');
const path = require('path');
const {
  initStorage,
  getDateStr,
  saveMessage,
  saveImage,
  generateDailyReport,
  listDailyReports,
  loadDailyReport,
  loadMessages,
  IMAGES_DIR,
} = require('./storage');

// ============================================================
// LINE Bot 設定
// ============================================================
const LINE_CONFIG = {
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || '',
  channelSecret: process.env.LINE_CHANNEL_SECRET || '',
};

// 要監聽的群組 ID（可設多個，以逗號分隔）
const TARGET_GROUP_IDS = (process.env.LINE_TARGET_GROUP_IDS || '')
  .split(',')
  .map(id => id.trim())
  .filter(Boolean);

const lineClient = new line.messagingApi.MessagingApiClient({
  channelAccessToken: LINE_CONFIG.channelAccessToken,
});

const blobClient = new line.messagingApi.MessagingApiBlobClient({
  channelAccessToken: LINE_CONFIG.channelAccessToken,
});

const app = express();
const PORT = process.env.PORT || 3001;

// ============================================================
// 初始化
// ============================================================
initStorage();

// ============================================================
// LINE Webhook 端點
// ============================================================
app.post('/webhook', line.middleware(LINE_CONFIG), async (req, res) => {
  try {
    await Promise.all(req.body.events.map(handleEvent));
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('[Webhook] 處理事件錯誤:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * 處理單一 LINE 事件
 */
async function handleEvent(event) {
  // 只處理訊息事件
  if (event.type !== 'message') return;

  const source = event.source;

  // 如果有設定群組過濾，只處理指定群組
  if (TARGET_GROUP_IDS.length > 0 && source.type === 'group') {
    if (!TARGET_GROUP_IDS.includes(source.groupId)) {
      return;
    }
  }

  // 取得發送者名稱
  let senderName = '未知';
  try {
    if (source.type === 'group' && source.userId) {
      const profile = await lineClient.getGroupMemberProfile(
        source.groupId,
        source.userId
      );
      senderName = profile.displayName;
    } else if (source.type === 'user' && source.userId) {
      const profile = await lineClient.getProfile(source.userId);
      senderName = profile.displayName;
    }
  } catch (e) {
    console.warn('[Webhook] 無法取得使用者資料:', e.message);
  }

  const message = event.message;
  const timestamp = new Date(event.timestamp).toISOString();
  const dateStr = getDateStr(new Date(event.timestamp));

  const baseData = {
    messageId: message.id,
    type: message.type,
    timestamp,
    senderId: source.userId || '',
    senderName,
    groupId: source.groupId || '',
    sourceType: source.type,
  };

  switch (message.type) {
    case 'text':
      saveMessage({ ...baseData, text: message.text });
      console.log(`[訊息] ${senderName}: ${message.text}`);
      break;

    case 'image':
      try {
        const stream = await blobClient.getMessageContent(message.id);
        const chunks = [];
        for await (const chunk of stream) {
          chunks.push(chunk);
        }
        const buffer = Buffer.concat(chunks);
        const localPath = saveImage(buffer, message.id, dateStr);
        saveMessage({ ...baseData, localImagePath: localPath });
        console.log(`[圖片] ${senderName} 傳送了一張圖片`);
      } catch (e) {
        console.error('[Webhook] 下載圖片失敗:', e.message);
        saveMessage({ ...baseData, error: '圖片下載失敗' });
      }
      break;

    case 'video':
      saveMessage({ ...baseData, contentProvider: message.contentProvider });
      console.log(`[影片] ${senderName} 傳送了一段影片`);
      break;

    case 'sticker':
      saveMessage({
        ...baseData,
        stickerId: message.stickerId,
        packageId: message.packageId,
      });
      console.log(`[貼圖] ${senderName} 傳送了貼圖`);
      break;

    case 'file':
      saveMessage({ ...baseData, fileName: message.fileName, fileSize: message.fileSize });
      console.log(`[檔案] ${senderName}: ${message.fileName}`);
      break;

    default:
      saveMessage(baseData);
      console.log(`[其他] ${senderName} 傳送了 ${message.type} 類型訊息`);
  }
}

// ============================================================
// 排程：每天早上 9:30 整理前一天的訊息
// ============================================================
const CRON_TIMEZONE = process.env.CRON_TIMEZONE || 'Asia/Taipei';

cron.schedule('30 9 * * *', () => {
  console.log('====================================');
  console.log('[排程] 開始整理昨日訊息...');
  console.log(`[排程] 執行時間: ${new Date().toISOString()}`);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const dateStr = getDateStr(yesterday);

  const report = generateDailyReport(dateStr);

  if (report) {
    console.log(`[排程] ${dateStr} 報告完成:`);
    console.log(`  - 總訊息數: ${report.summary.totalMessages}`);
    console.log(`  - 文字訊息: ${report.summary.textCount}`);
    console.log(`  - 圖片數量: ${report.summary.imageCount}`);
    console.log(`  - 貼圖數量: ${report.summary.stickerCount}`);

    // 可選：傳送報告摘要到 LINE 群組
    if (process.env.LINE_NOTIFY_GROUP_ID) {
      notifyDailyReport(report);
    }
  }

  console.log('[排程] 整理完成');
  console.log('====================================');
}, {
  timezone: CRON_TIMEZONE,
});

/**
 * 傳送每日報告摘要至 LINE 群組
 */
async function notifyDailyReport(report) {
  const groupId = process.env.LINE_NOTIFY_GROUP_ID;
  if (!groupId) return;

  const topSenders = Object.entries(report.senderStats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => `  ${name}: ${count} 則`)
    .join('\n');

  const text = [
    `📋 ${report.date} 群組訊息歸檔報告`,
    ``,
    `📊 統計:`,
    `  總訊息: ${report.summary.totalMessages} 則`,
    `  文字: ${report.summary.textCount} 則`,
    `  圖片: ${report.summary.imageCount} 張`,
    `  貼圖: ${report.summary.stickerCount} 個`,
    ``,
    `👥 發言排行:`,
    topSenders,
  ].join('\n');

  try {
    await lineClient.pushMessage({
      to: groupId,
      messages: [{ type: 'text', text }],
    });
    console.log('[排程] 報告已傳送至群組');
  } catch (e) {
    console.error('[排程] 傳送報告失敗:', e.message);
  }
}

// ============================================================
// API 端點 - 查看歸檔資料
// ============================================================

// 靜態圖片存取
app.use('/images', express.static(IMAGES_DIR));

// 取得所有報告列表
app.get('/api/reports', (req, res) => {
  const reports = listDailyReports();
  res.json({ reports });
});

// 取得特定日期的報告
app.get('/api/reports/:date', (req, res) => {
  const report = loadDailyReport(req.params.date);
  if (report) {
    res.json(report);
  } else {
    res.status(404).json({ error: '報告不存在' });
  }
});

// 取得特定日期的原始訊息
app.get('/api/messages/:date', (req, res) => {
  const messages = loadMessages(req.params.date);
  res.json({ date: req.params.date, messages });
});

// 手動觸發報告產生
app.post('/api/reports/:date/generate', (req, res) => {
  const report = generateDailyReport(req.params.date);
  if (report) {
    res.json(report);
  } else {
    res.json({ message: '該日無訊息' });
  }
});

// 健康檢查
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    targetGroups: TARGET_GROUP_IDS.length,
    timezone: CRON_TIMEZONE,
    nextSchedule: '每天 09:30 (Asia/Taipei)',
  });
});

// ============================================================
// 啟動伺服器
// ============================================================
app.listen(PORT, () => {
  console.log('====================================');
  console.log('  LINE 群組訊息歸檔系統');
  console.log('====================================');
  console.log(`  伺服器啟動: http://localhost:${PORT}`);
  console.log(`  Webhook URL: http://localhost:${PORT}/webhook`);
  console.log(`  時區: ${CRON_TIMEZONE}`);
  console.log(`  每日整理排程: 09:30`);
  console.log(`  監聽群組數: ${TARGET_GROUP_IDS.length || '全部'}`);
  console.log('====================================');
});
