import { useState, useEffect } from 'react';
import { Calendar, MessageSquare, Image, Smile, FileText, Users, ChevronLeft, ChevronRight, RefreshCw, Clock } from 'lucide-react';

const API_BASE = '/api';

const LineArchiverDashboard = () => {
  const [reportDates, setReportDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [report, setReport] = useState(null);
  const [messages, setMessages] = useState([]);
  const [viewMode, setViewMode] = useState('report'); // 'report' | 'messages' | 'images'
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchReportDates();
  }, []);

  useEffect(() => {
    if (selectedDate) {
      fetchReport(selectedDate);
      fetchMessages(selectedDate);
    }
  }, [selectedDate]);

  const fetchReportDates = async () => {
    try {
      const res = await fetch(`${API_BASE}/reports`);
      const data = await res.json();
      setReportDates(data.reports || []);
      if (data.reports && data.reports.length > 0) {
        setSelectedDate(data.reports[0]);
      }
    } catch (e) {
      console.error('無法載入報告列表:', e);
    }
  };

  const fetchReport = async (date) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/reports/${date}`);
      if (res.ok) {
        setReport(await res.json());
      } else {
        setReport(null);
      }
    } catch (e) {
      console.error('無法載入報告:', e);
      setReport(null);
    }
    setLoading(false);
  };

  const fetchMessages = async (date) => {
    try {
      const res = await fetch(`${API_BASE}/messages/${date}`);
      const data = await res.json();
      setMessages(data.messages || []);
    } catch (e) {
      console.error('無法載入訊息:', e);
    }
  };

  const handleGenerateReport = async () => {
    if (!selectedDate) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/reports/${selectedDate}/generate`, { method: 'POST' });
      const data = await res.json();
      if (data.date) {
        setReport(data);
        fetchReportDates();
      }
    } catch (e) {
      console.error('產生報告失敗:', e);
    }
    setLoading(false);
  };

  const navigateDate = (direction) => {
    const idx = reportDates.indexOf(selectedDate);
    const newIdx = idx + direction;
    if (newIdx >= 0 && newIdx < reportDates.length) {
      setSelectedDate(reportDates[newIdx]);
    }
  };

  const imageMessages = messages.filter(m => m.type === 'image');
  const textMessages = messages.filter(m => m.type === 'text');

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-green-600 text-white px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MessageSquare size={28} />
            <div>
              <h1 className="text-xl font-bold">LINE 群組訊息歸檔</h1>
              <p className="text-green-100 text-sm">每日自動整理 · 訊息與圖片留存</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-green-100 text-sm">
            <Clock size={16} />
            <span>每日 09:30 自動整理</span>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-6">
        {/* Date Navigation */}
        <div className="bg-white rounded-lg shadow-sm p-4 mb-6 flex items-center justify-between">
          <button
            onClick={() => navigateDate(1)}
            disabled={reportDates.indexOf(selectedDate) >= reportDates.length - 1}
            className="p-2 rounded hover:bg-gray-100 disabled:opacity-30"
          >
            <ChevronLeft size={20} />
          </button>

          <div className="flex items-center gap-3">
            <Calendar size={20} className="text-green-600" />
            <select
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-lg font-semibold border-none bg-transparent focus:outline-none"
            >
              {reportDates.map(date => (
                <option key={date} value={date}>{date}</option>
              ))}
            </select>
          </div>

          <button
            onClick={() => navigateDate(-1)}
            disabled={reportDates.indexOf(selectedDate) <= 0}
            className="p-2 rounded hover:bg-gray-100 disabled:opacity-30"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Summary Cards */}
        {report && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <StatCard
              icon={<MessageSquare className="text-blue-500" size={24} />}
              label="總訊息數"
              value={report.summary.totalMessages}
              color="blue"
            />
            <StatCard
              icon={<FileText className="text-green-500" size={24} />}
              label="文字訊息"
              value={report.summary.textCount}
              color="green"
            />
            <StatCard
              icon={<Image className="text-purple-500" size={24} />}
              label="圖片"
              value={report.summary.imageCount}
              color="purple"
            />
            <StatCard
              icon={<Smile className="text-yellow-500" size={24} />}
              label="貼圖"
              value={report.summary.stickerCount}
              color="yellow"
            />
          </div>
        )}

        {/* View Mode Tabs */}
        <div className="flex gap-2 mb-4">
          {[
            { key: 'report', label: '報告總覽', icon: <FileText size={16} /> },
            { key: 'messages', label: '文字訊息', icon: <MessageSquare size={16} /> },
            { key: 'images', label: '圖片瀏覽', icon: <Image size={16} /> },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setViewMode(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                viewMode === tab.key
                  ? 'bg-green-600 text-white'
                  : 'bg-white text-gray-600 hover:bg-gray-100'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}

          <button
            onClick={handleGenerateReport}
            disabled={loading}
            className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm bg-white text-gray-600 hover:bg-gray-100"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            重新產生報告
          </button>
        </div>

        {/* Content Area */}
        <div className="bg-white rounded-lg shadow-sm">
          {loading && (
            <div className="p-12 text-center text-gray-400">載入中...</div>
          )}

          {!loading && viewMode === 'report' && report && (
            <div className="p-6">
              <h3 className="font-bold text-lg mb-4 flex items-center gap-2">
                <Users size={20} className="text-green-600" />
                發言統計
              </h3>
              <div className="space-y-3">
                {Object.entries(report.senderStats)
                  .sort((a, b) => b[1] - a[1])
                  .map(([name, count]) => {
                    const maxCount = Math.max(...Object.values(report.senderStats));
                    return (
                      <div key={name} className="flex items-center gap-3">
                        <div className="w-24 text-sm font-medium text-gray-700 truncate">{name}</div>
                        <div className="flex-1 bg-gray-100 rounded-full h-6 overflow-hidden">
                          <div
                            className="bg-green-500 h-full rounded-full flex items-center px-2"
                            style={{ width: `${(count / maxCount) * 100}%`, minWidth: '40px' }}
                          >
                            <span className="text-white text-xs font-bold">{count}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {report.textMessages && report.textMessages.length > 0 && (
                <>
                  <h3 className="font-bold text-lg mt-8 mb-4">最近文字訊息</h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {report.textMessages.slice(0, 20).map((msg, i) => (
                      <div key={i} className="flex gap-3 p-3 bg-gray-50 rounded-lg">
                        <div className="flex-shrink-0">
                          <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center text-white text-sm font-bold">
                            {(msg.sender || '?')[0]}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-semibold text-gray-800">{msg.sender}</span>
                            <span className="text-xs text-gray-400">
                              {new Date(msg.time).toLocaleTimeString('zh-TW')}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600 break-words">{msg.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {!loading && viewMode === 'report' && !report && (
            <div className="p-12 text-center text-gray-400">
              <FileText size={48} className="mx-auto mb-3 opacity-50" />
              <p>此日期尚無報告</p>
              <button
                onClick={handleGenerateReport}
                className="mt-3 text-green-600 underline text-sm"
              >
                立即產生報告
              </button>
            </div>
          )}

          {!loading && viewMode === 'messages' && (
            <div className="p-6">
              {textMessages.length > 0 ? (
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {textMessages.map((msg, i) => (
                    <div key={i} className="flex gap-3 p-3 bg-gray-50 rounded-lg">
                      <div className="flex-shrink-0">
                        <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center text-white text-sm font-bold">
                          {(msg.senderName || '?')[0]}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-semibold">{msg.senderName}</span>
                          <span className="text-xs text-gray-400">
                            {new Date(msg.timestamp).toLocaleTimeString('zh-TW')}
                          </span>
                        </div>
                        <p className="text-sm text-gray-700 break-words">{msg.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center text-gray-400">此日期無文字訊息</div>
              )}
            </div>
          )}

          {!loading && viewMode === 'images' && (
            <div className="p-6">
              {imageMessages.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {imageMessages.map((msg, i) => (
                    <div key={i} className="group relative">
                      <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                        <img
                          src={`/images/${selectedDate}/${msg.messageId}.jpg`}
                          alt={`${msg.senderName} 的圖片`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                        />
                      </div>
                      <div className="mt-1 text-xs text-gray-500 flex justify-between">
                        <span>{msg.senderName}</span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString('zh-TW')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-12 text-center text-gray-400">
                  <Image size={48} className="mx-auto mb-3 opacity-50" />
                  <p>此日期無圖片</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ icon, label, value, color }) => (
  <div className="bg-white rounded-lg shadow-sm p-4 flex items-center gap-3">
    <div className={`p-2 rounded-lg bg-${color}-50`}>{icon}</div>
    <div>
      <div className="text-2xl font-bold text-gray-800">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  </div>
);

export default LineArchiverDashboard;
