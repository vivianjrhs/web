const { ConfidentialClientApplication } = require('@azure/msal-node');
const { Client } = require('@microsoft/microsoft-graph-client');

class OutlookEmailFetcher {
  constructor(config) {
    this.config = config;
    this.msalClient = new ConfidentialClientApplication({
      auth: {
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        authority: `https://login.microsoftonline.com/${config.tenantId}`,
      },
    });
  }

  async getAccessToken() {
    const result = await this.msalClient.acquireTokenByClientCredential({
      scopes: ['https://graph.microsoft.com/.default'],
    });
    return result.accessToken;
  }

  getGraphClient(accessToken) {
    return Client.init({
      authProvider: (done) => done(null, accessToken),
    });
  }

  /**
   * 取得指定時間範圍內的郵件
   * @param {Date} startTime - 開始時間 (預設：前一天 18:00)
   * @param {Date} endTime - 結束時間 (預設：當天 06:00)
   */
  async fetchEmails(startTime, endTime) {
    if (!startTime || !endTime) {
      const now = new Date();
      endTime = new Date(now);
      endTime.setHours(6, 0, 0, 0);

      startTime = new Date(endTime);
      startTime.setDate(startTime.getDate() - 1);
      startTime.setHours(18, 0, 0, 0);
    }

    const startISO = startTime.toISOString();
    const endISO = endTime.toISOString();

    const accessToken = await this.getAccessToken();
    const client = this.getGraphClient(accessToken);

    const userId = this.config.userEmail;
    const filter = `receivedDateTime ge ${startISO} and receivedDateTime le ${endISO}`;

    const messages = await client
      .api(`/users/${userId}/messages`)
      .filter(filter)
      .select('id,subject,from,receivedDateTime,bodyPreview,body,importance,isRead,hasAttachments')
      .orderby('receivedDateTime desc')
      .top(50)
      .get();

    return messages.value.map((msg) => ({
      id: msg.id,
      subject: msg.subject,
      from: msg.from?.emailAddress?.name || msg.from?.emailAddress?.address || 'Unknown',
      fromEmail: msg.from?.emailAddress?.address || '',
      receivedAt: msg.receivedDateTime,
      preview: msg.bodyPreview,
      bodyText: this.stripHtml(msg.body?.content || ''),
      importance: msg.importance,
      isRead: msg.isRead,
      hasAttachments: msg.hasAttachments,
    }));
  }

  stripHtml(html) {
    return html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3000); // 限制長度避免 token 過多
  }
}

module.exports = OutlookEmailFetcher;
