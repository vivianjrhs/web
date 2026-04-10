const Anthropic = require('@anthropic-ai/sdk');

const EMAIL_CATEGORIES = {
  DECISION: { key: 'decision', label: '🔴 需要做決定', priority: 1 },
  PREPARATION: { key: 'preparation', label: '🟡 需要準備東西', priority: 2 },
  PAYMENT: { key: 'payment', label: '💰 付款相關', priority: 3 },
  ACTION: { key: 'action', label: '🔵 需要回覆/行動', priority: 4 },
  NOTIFICATION: { key: 'notification', label: '📢 通知類（僅需知悉）', priority: 5 },
  FYI: { key: 'fyi', label: '📄 一般資訊', priority: 6 },
};

class EmailSummarizer {
  constructor(apiKey) {
    this.client = new Anthropic({ apiKey });
  }

  isEnglish(text) {
    const asciiChars = text.replace(/[\s\d\W]/g, '');
    const englishChars = asciiChars.replace(/[^a-zA-Z]/g, '');
    return englishChars.length / (asciiChars.length || 1) > 0.7;
  }

  /**
   * 摘要單封郵件，含分類與中英對照
   */
  async summarizeEmail(email) {
    const isEng = this.isEnglish(email.bodyText || email.preview);

    const categoryList = Object.values(EMAIL_CATEGORIES)
      .map((c) => `- ${c.key}: ${c.label}`)
      .join('\n');

    const prompt = isEng
      ? `你是一位專業的郵件摘要助手。請將以下英文郵件整理成摘要，提供中英文對照，並分類。

郵件主旨: ${email.subject}
寄件人: ${email.from} (${email.fromEmail})
收件時間: ${email.receivedAt}
內容:
${email.bodyText || email.preview}

---

請嚴格依照以下 JSON 格式回覆（不要加任何多餘文字）：

{
  "category": "從以下選一個: decision / preparation / payment / action / notification / fyi",
  "subjectZh": "主旨中文翻譯",
  "bulletPoints": [
    "重點1（中文）",
    "重點2（中文）"
  ],
  "bilingualHighlights": [
    { "en": "重要英文原文段落1", "zh": "對應中文翻譯1" },
    { "en": "重要英文原文段落2", "zh": "對應中文翻譯2" }
  ],
  "actionRequired": "需要採取什麼行動（中文），若無則填 null",
  "deadline": "如果有截止日期則填寫，無則填 null"
}

分類說明：
${categoryList}`
      : `你是一位專業的郵件摘要助手。請將以下郵件整理成摘要並分類。

郵件主旨: ${email.subject}
寄件人: ${email.from} (${email.fromEmail})
收件時間: ${email.receivedAt}
內容:
${email.bodyText || email.preview}

---

請嚴格依照以下 JSON 格式回覆（不要加任何多餘文字）：

{
  "category": "從以下選一個: decision / preparation / payment / action / notification / fyi",
  "bulletPoints": [
    "重點1",
    "重點2"
  ],
  "actionRequired": "需要採取什麼行動，若無則填 null",
  "deadline": "如果有截止日期則填寫，無則填 null"
}

分類說明：
${categoryList}`;

    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    });

    let parsed;
    try {
      const raw = response.content[0].text;
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      parsed = {
        category: 'fyi',
        bulletPoints: [response.content[0].text],
        actionRequired: null,
        deadline: null,
      };
    }

    const categoryInfo = Object.values(EMAIL_CATEGORIES).find(
      (c) => c.key === parsed.category
    ) || EMAIL_CATEGORIES.FYI;

    return {
      emailId: email.id,
      subject: email.subject,
      subjectZh: parsed.subjectZh || null,
      from: email.from,
      fromEmail: email.fromEmail,
      receivedAt: email.receivedAt,
      importance: email.importance,
      isRead: email.isRead,
      hasAttachments: email.hasAttachments,
      isEnglish: isEng,
      category: categoryInfo,
      bulletPoints: parsed.bulletPoints || [],
      bilingualHighlights: parsed.bilingualHighlights || [],
      actionRequired: parsed.actionRequired || null,
      deadline: parsed.deadline || null,
    };
  }

  /**
   * 批次摘要所有郵件，按分類分組
   */
  async summarizeAll(emails) {
    if (!emails || emails.length === 0) {
      return {
        overview: '此時段內沒有收到任何郵件。',
        categorized: {},
        summaries: [],
        generatedAt: new Date().toISOString(),
      };
    }

    const summaries = [];
    for (const email of emails) {
      try {
        const summary = await this.summarizeEmail(email);
        summaries.push(summary);
      } catch (err) {
        console.error(`摘要郵件失敗: ${email.subject}`, err.message);
        summaries.push({
          emailId: email.id,
          subject: email.subject,
          from: email.from,
          receivedAt: email.receivedAt,
          isEnglish: false,
          category: EMAIL_CATEGORIES.FYI,
          bulletPoints: [`⚠️ 摘要產生失敗: ${err.message}`],
          actionRequired: null,
          deadline: null,
        });
      }
    }

    // 按分類分組並排序
    const categorized = {};
    for (const cat of Object.values(EMAIL_CATEGORIES)) {
      const items = summaries.filter((s) => s.category.key === cat.key);
      if (items.length > 0) {
        categorized[cat.key] = {
          label: cat.label,
          priority: cat.priority,
          count: items.length,
          emails: items,
        };
      }
    }

    const overview = await this.generateOverview(summaries, categorized);

    return {
      overview,
      categorized,
      summaries,
      stats: {
        totalCount: emails.length,
        englishCount: summaries.filter((s) => s.isEnglish).length,
        unreadCount: emails.filter((e) => !e.isRead).length,
        importantCount: emails.filter((e) => e.importance === 'high').length,
        categoryBreakdown: Object.entries(categorized).map(([key, val]) => ({
          category: val.label,
          count: val.count,
        })),
      },
      timeRange: {
        from: emails[emails.length - 1]?.receivedAt,
        to: emails[0]?.receivedAt,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  async generateOverview(summaries, categorized) {
    const decisionCount = categorized.decision?.count || 0;
    const prepCount = categorized.preparation?.count || 0;
    const paymentCount = categorized.payment?.count || 0;
    const actionCount = categorized.action?.count || 0;

    const summaryTexts = summaries
      .map((s, i) => `${i + 1}. [${s.category.label}] [${s.from}] ${s.subject}`)
      .join('\n');

    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 512,
      messages: [
        {
          role: 'user',
          content: `你是郵件助手。以下是收到的 ${summaries.length} 封郵件清單：

${summaryTexts}

統計：需要做決定 ${decisionCount} 封、需要準備東西 ${prepCount} 封、付款相關 ${paymentCount} 封、需回覆/行動 ${actionCount} 封。

請用 3-5 句話中文總結今天郵件概況，先說最緊急/重要的事項，再提其他。語氣簡潔專業。`,
        },
      ],
    });

    return response.content[0].text;
  }
}

module.exports = { EmailSummarizer, EMAIL_CATEGORIES };
