require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const OutlookEmailFetcher = require('./emailFetcher');
const { EmailSummarizer } = require('./summarizer');

const app = express();
app.use(cors());
app.use(express.json());

// ===== 設定 =====
const config = {
  clientId: process.env.AZURE_CLIENT_ID,
  clientSecret: process.env.AZURE_CLIENT_SECRET,
  tenantId: process.env.AZURE_TENANT_ID,
  userEmail: process.env.OUTLOOK_USER_EMAIL,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  port: process.env.PORT || 3001,
  timezone: process.env.TZ || 'Asia/Taipei',
  dataDir: path.join(__dirname, 'data'),
};

// 確保 data 目錄存在
if (!fs.existsSync(config.dataDir)) {
  fs.mkdirSync(config.dataDir, { recursive: true });
}

const fetcher = new OutlookEmailFetcher(config);
const summarizer = new EmailSummarizer(config.anthropicApiKey);

// ===== 核心排程任務 =====

/**
 * 執行郵件摘要任務
 * 抓取前一天 18:00 ~ 當天 06:00 的郵件
 */
async function runEmailSummaryJob() {
  const now = new Date();
  const endTime = new Date(now);
  endTime.setHours(6, 0, 0, 0);

  const startTime = new Date(endTime);
  startTime.setDate(startTime.getDate() - 1);
  startTime.setHours(18, 0, 0, 0);

  console.log(`\n========================================`);
  console.log(`📧 開始郵件摘要任務`);
  console.log(`📅 時間範圍: ${startTime.toLocaleString('zh-TW')} ~ ${endTime.toLocaleString('zh-TW')}`);
  console.log(`========================================\n`);

  try {
    // 1. 抓取郵件
    console.log('📥 正在從 Outlook 抓取郵件...');
    const emails = await fetcher.fetchEmails(startTime, endTime);
    console.log(`✅ 抓取到 ${emails.length} 封郵件`);

    // 2. AI 摘要 + 分類
    console.log('🤖 正在使用 Claude 進行摘要與分類...');
    const result = await summarizer.summarizeAll(emails);
    console.log(`✅ 摘要完成`);

    // 3. 儲存結果
    const dateStr = now.toISOString().split('T')[0];
    const filePath = path.join(config.dataDir, `summary-${dateStr}.json`);
    fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf-8');
    console.log(`💾 已儲存至 ${filePath}`);

    // 4. 印出摘要到 console
    printSummaryToConsole(result);

    return result;
  } catch (err) {
    console.error('❌ 郵件摘要任務失敗:', err.message);
    throw err;
  }
}

function printSummaryToConsole(result) {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║       📬 每日郵件摘要報告            ║');
  console.log('╚══════════════════════════════════════╝\n');

  console.log(`📊 總覽: 共 ${result.stats.totalCount} 封郵件`);
  console.log(`   英文郵件: ${result.stats.englishCount} 封`);
  console.log(`   未讀: ${result.stats.unreadCount} 封`);
  console.log(`   重要: ${result.stats.importantCount} 封\n`);

  console.log('📋 分類統計:');
  for (const item of result.stats.categoryBreakdown) {
    console.log(`   ${item.category}: ${item.count} 封`);
  }

  console.log('\n💡 AI 總覽:');
  console.log(`   ${result.overview}\n`);

  console.log('─'.repeat(50));

  // 按分類印出每封郵件
  const sortedCategories = Object.values(result.categorized).sort(
    (a, b) => a.priority - b.priority
  );

  for (const cat of sortedCategories) {
    console.log(`\n${cat.label} (${cat.count} 封)`);
    console.log('─'.repeat(40));

    for (const email of cat.emails) {
      console.log(`\n  📩 ${email.subject}`);
      if (email.subjectZh) {
        console.log(`     → ${email.subjectZh}`);
      }
      console.log(`  👤 ${email.from} | 📅 ${new Date(email.receivedAt).toLocaleString('zh-TW')}`);

      if (email.bulletPoints?.length) {
        console.log('  📝 重點:');
        for (const point of email.bulletPoints) {
          console.log(`     • ${point}`);
        }
      }

      if (email.bilingualHighlights?.length) {
        console.log('  🔄 中英對照:');
        for (const hl of email.bilingualHighlights) {
          console.log(`     EN: ${hl.en}`);
          console.log(`     ZH: ${hl.zh}`);
        }
      }

      if (email.actionRequired) {
        console.log(`  ⚡ 行動: ${email.actionRequired}`);
      }
      if (email.deadline) {
        console.log(`  ⏰ 截止: ${email.deadline}`);
      }
    }
  }

  console.log('\n' + '═'.repeat(50));
  console.log(`⏰ 產生時間: ${result.generatedAt}`);
  console.log('═'.repeat(50) + '\n');
}

// ===== 排程: 每天早上 6:00 執行 =====
cron.schedule('0 6 * * *', () => {
  console.log('⏰ 排程觸發: 每日早上 6:00');
  runEmailSummaryJob().catch(console.error);
}, {
  timezone: config.timezone,
});

console.log(`🕐 已設定每日排程: 每天早上 06:00 (${config.timezone}) 自動執行郵件摘要`);

// ===== API 路由 =====

// 手動觸發摘要
app.post('/api/summarize/now', async (req, res) => {
  try {
    const result = await runEmailSummaryJob();
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 自訂時間範圍摘要
app.post('/api/summarize/range', async (req, res) => {
  try {
    const { startTime, endTime } = req.body;
    const emails = await fetcher.fetchEmails(new Date(startTime), new Date(endTime));
    const result = await summarizer.summarizeAll(emails);

    const dateStr = new Date().toISOString().split('T')[0];
    const filePath = path.join(config.dataDir, `summary-custom-${dateStr}-${Date.now()}.json`);
    fs.writeFileSync(filePath, JSON.stringify(result, null, 2), 'utf-8');

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 取得最新摘要
app.get('/api/summary/latest', (req, res) => {
  try {
    const files = fs.readdirSync(config.dataDir)
      .filter((f) => f.startsWith('summary-') && f.endsWith('.json'))
      .sort()
      .reverse();

    if (files.length === 0) {
      return res.json({ success: true, data: null, message: '尚無摘要資料' });
    }

    const latest = JSON.parse(
      fs.readFileSync(path.join(config.dataDir, files[0]), 'utf-8')
    );
    res.json({ success: true, data: latest });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 取得指定日期摘要
app.get('/api/summary/:date', (req, res) => {
  try {
    const filePath = path.join(config.dataDir, `summary-${req.params.date}.json`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: '找不到該日期的摘要' });
    }
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 取得歷史摘要列表
app.get('/api/summaries', (req, res) => {
  try {
    const files = fs.readdirSync(config.dataDir)
      .filter((f) => f.startsWith('summary-') && f.endsWith('.json'))
      .sort()
      .reverse();

    const list = files.map((f) => {
      const date = f.replace('summary-', '').replace('.json', '');
      return { date, filename: f };
    });

    res.json({ success: true, data: list });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 健康檢查
app.get('/api/health', (req, res) => {
  res.json({
    status: 'running',
    nextRun: '每天 06:00',
    timezone: config.timezone,
    configured: !!(config.clientId && config.anthropicApiKey),
  });
});

// ===== 啟動伺服器 =====
app.listen(config.port, () => {
  console.log(`🚀 Outlook 郵件摘要服務已啟動: http://localhost:${config.port}`);
  console.log(`📡 API 端點:`);
  console.log(`   POST /api/summarize/now    - 立即執行摘要`);
  console.log(`   POST /api/summarize/range  - 自訂時間範圍`);
  console.log(`   GET  /api/summary/latest   - 最新摘要`);
  console.log(`   GET  /api/summary/:date    - 指定日期摘要`);
  console.log(`   GET  /api/summaries        - 歷史列表`);
  console.log(`   GET  /api/health           - 健康檢查`);
});
