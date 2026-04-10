/**
 * 手動執行郵件摘要 - 可直接用 node scripts/fetch-now.js 執行
 * 不需要啟動 server
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const OutlookEmailFetcher = require('../emailFetcher');
const { EmailSummarizer } = require('../summarizer');

async function main() {
  const config = {
    clientId: process.env.AZURE_CLIENT_ID,
    clientSecret: process.env.AZURE_CLIENT_SECRET,
    tenantId: process.env.AZURE_TENANT_ID,
    userEmail: process.env.OUTLOOK_USER_EMAIL,
  };

  const fetcher = new OutlookEmailFetcher(config);
  const summarizer = new EmailSummarizer(process.env.ANTHROPIC_API_KEY);

  // 預設抓取過去 12 小時
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - 12 * 60 * 60 * 1000);

  console.log(`📧 手動執行郵件摘要`);
  console.log(`📅 時間範圍: ${startTime.toLocaleString('zh-TW')} ~ ${endTime.toLocaleString('zh-TW')}\n`);

  const emails = await fetcher.fetchEmails(startTime, endTime);
  console.log(`✅ 抓取到 ${emails.length} 封郵件\n`);

  const result = await summarizer.summarizeAll(emails);

  // 儲存
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  const filename = `summary-manual-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(path.join(dataDir, filename), JSON.stringify(result, null, 2), 'utf-8');

  console.log(`💾 已儲存: data/${filename}\n`);
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('❌ 執行失敗:', err);
  process.exit(1);
});
