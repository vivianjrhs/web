import { useState, useEffect } from 'react';

const API_BASE = 'http://localhost:3001/api';

const CATEGORY_STYLES = {
  decision: { bg: 'bg-red-50', border: 'border-red-300', badge: 'bg-red-500', icon: '🔴' },
  preparation: { bg: 'bg-yellow-50', border: 'border-yellow-300', badge: 'bg-yellow-500', icon: '🟡' },
  payment: { bg: 'bg-green-50', border: 'border-green-300', badge: 'bg-green-600', icon: '💰' },
  action: { bg: 'bg-blue-50', border: 'border-blue-300', badge: 'bg-blue-500', icon: '🔵' },
  notification: { bg: 'bg-purple-50', border: 'border-purple-300', badge: 'bg-purple-500', icon: '📢' },
  fyi: { bg: 'bg-gray-50', border: 'border-gray-300', badge: 'bg-gray-500', icon: '📄' },
};

function EmailCard({ email }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white rounded-lg shadow-sm border p-4 mb-3 hover:shadow-md transition-shadow">
      <div
        className="flex items-start justify-between cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            {email.isEnglish && (
              <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
                EN→中
              </span>
            )}
            {email.hasAttachments && (
              <span className="text-xs text-gray-500">📎</span>
            )}
            {email.importance === 'high' && (
              <span className="text-xs text-red-500 font-bold">❗重要</span>
            )}
            {!email.isRead && (
              <span className="w-2 h-2 bg-blue-500 rounded-full inline-block" />
            )}
          </div>
          <h4 className="font-semibold text-gray-800 truncate">{email.subject}</h4>
          {email.subjectZh && (
            <p className="text-sm text-gray-500 mt-0.5">→ {email.subjectZh}</p>
          )}
          <p className="text-sm text-gray-500 mt-1">
            👤 {email.from} · {new Date(email.receivedAt).toLocaleString('zh-TW')}
          </p>
        </div>
        <button className="ml-2 text-gray-400 hover:text-gray-600 text-lg">
          {expanded ? '▲' : '▼'}
        </button>
      </div>

      {/* 重點摘要（永遠顯示） */}
      {email.bulletPoints?.length > 0 && (
        <div className="mt-3 pl-2 border-l-2 border-gray-200">
          {email.bulletPoints.map((point, i) => (
            <p key={i} className="text-sm text-gray-700 mb-1">• {point}</p>
          ))}
        </div>
      )}

      {/* 行動事項 */}
      {email.actionRequired && (
        <div className="mt-2 bg-amber-50 border border-amber-200 rounded px-3 py-2">
          <p className="text-sm font-medium text-amber-800">
            ⚡ {email.actionRequired}
          </p>
          {email.deadline && (
            <p className="text-xs text-amber-600 mt-1">⏰ 截止: {email.deadline}</p>
          )}
        </div>
      )}

      {/* 展開：中英對照 */}
      {expanded && email.bilingualHighlights?.length > 0 && (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
            中英對照
          </p>
          {email.bilingualHighlights.map((hl, i) => (
            <div key={i} className="bg-gray-50 rounded p-3 text-sm space-y-1">
              <p className="text-blue-700 font-mono">{hl.en}</p>
              <p className="text-gray-800">{hl.zh}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CategorySection({ category }) {
  const style = CATEGORY_STYLES[category.emails[0]?.category?.key] || CATEGORY_STYLES.fyi;

  return (
    <div className={`mb-6 rounded-xl ${style.bg} border ${style.border} p-4`}>
      <div className="flex items-center gap-2 mb-3">
        <span className={`${style.badge} text-white text-xs font-bold px-2.5 py-1 rounded-full`}>
          {category.count}
        </span>
        <h3 className="text-lg font-bold text-gray-800">{category.label}</h3>
      </div>
      {category.emails.map((email) => (
        <EmailCard key={email.emailId} email={email} />
      ))}
    </div>
  );
}

export default function OutlookEmailSummary() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/summary/latest`);
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      } else {
        setError(json.error || '載入失敗');
      }
    } catch (err) {
      setError('無法連線到摘要服務，請確認服務是否啟動');
    } finally {
      setLoading(false);
    }
  };

  const triggerRefresh = async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`${API_BASE}/summarize/now`, { method: 'POST' });
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      } else {
        setError(json.error);
      }
    } catch (err) {
      setError('觸發摘要失敗');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-3" />
          <p className="text-gray-500">正在載入郵件摘要...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <p className="text-red-600 font-medium mb-2">⚠️ {error}</p>
        <button
          onClick={fetchSummary}
          className="text-sm text-red-500 underline hover:text-red-700"
        >
          重試
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-gray-50 rounded-lg p-8 text-center">
        <p className="text-gray-500 text-lg mb-3">📭 尚無摘要資料</p>
        <button
          onClick={triggerRefresh}
          disabled={refreshing}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {refreshing ? '摘要中...' : '立即產生摘要'}
        </button>
      </div>
    );
  }

  const sortedCategories = Object.values(data.categorized || {}).sort(
    (a, b) => a.priority - b.priority
  );

  return (
    <div className="max-w-4xl mx-auto p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">📬 每日郵件摘要</h1>
          <p className="text-sm text-gray-500 mt-1">
            {data.timeRange?.from &&
              `${new Date(data.timeRange.from).toLocaleString('zh-TW')} ~ ${new Date(data.timeRange.to).toLocaleString('zh-TW')}`}
          </p>
        </div>
        <button
          onClick={triggerRefresh}
          disabled={refreshing}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 text-sm"
        >
          {refreshing ? '⏳ 重新摘要中...' : '🔄 重新摘要'}
        </button>
      </div>

      {/* 統計 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard label="總郵件數" value={data.stats?.totalCount || 0} color="blue" />
        <StatCard label="英文郵件" value={data.stats?.englishCount || 0} color="indigo" />
        <StatCard label="未讀" value={data.stats?.unreadCount || 0} color="orange" />
        <StatCard label="重要" value={data.stats?.importantCount || 0} color="red" />
      </div>

      {/* AI 總覽 */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-5 mb-6">
        <h2 className="text-sm font-semibold text-blue-700 mb-2">🤖 AI 總覽</h2>
        <p className="text-gray-800 leading-relaxed">{data.overview}</p>
      </div>

      {/* 分類郵件 */}
      {sortedCategories.length > 0 ? (
        sortedCategories.map((cat) => (
          <CategorySection key={cat.label} category={cat} />
        ))
      ) : (
        <p className="text-center text-gray-500 py-8">此時段內沒有郵件</p>
      )}

      {/* Footer */}
      <p className="text-center text-xs text-gray-400 mt-6">
        產生時間: {new Date(data.generatedAt).toLocaleString('zh-TW')}
      </p>
    </div>
  );
}

function StatCard({ label, value, color }) {
  const colors = {
    blue: 'bg-blue-100 text-blue-700',
    indigo: 'bg-indigo-100 text-indigo-700',
    orange: 'bg-orange-100 text-orange-700',
    red: 'bg-red-100 text-red-700',
  };

  return (
    <div className={`rounded-lg p-3 text-center ${colors[color] || colors.blue}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs font-medium mt-1">{label}</p>
    </div>
  );
}
