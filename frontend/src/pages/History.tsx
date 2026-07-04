import { useState, useEffect } from 'react';
import { ExternalLink, X, Calendar, MapPin, Sparkles, Image, CheckCircle, AlertOctagon } from 'lucide-react';
import { api, ApplicationData } from '../services/api';

export default function HistoryPage() {
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  const [selectedApp, setSelectedApp] = useState<ApplicationData | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    api.getApplications().then(setApplications).catch(console.error);
  }, []);

  // Filter application listings
  const filteredApps = applications.filter((app) => {
    const matchesStatus = statusFilter === 'all' || app.status === statusFilter;
    const matchesSearch =
      app.company.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.role.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const getStatusPill = (status: string) => {
    switch (status) {
      case 'applied':
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            <CheckCircle className="h-3 w-3" />
            Applied
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            <AlertOctagon className="h-3 w-3" />
            Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-650 dark:text-zinc-400 px-2.5 py-0.5 rounded-full text-xs font-semibold">
            Dry-Run / Skipped
          </span>
        );
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 85) return 'bg-emerald-500';
    if (score >= 70) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-12rem)] relative overflow-hidden transition-all duration-300">
      {/* Table Section */}
      <div className={`flex flex-col h-full bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden transition-all duration-300 ${selectedApp ? 'w-2/3' : 'w-full'}`}>
        
        {/* Toolbar */}
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-50/50 dark:bg-zinc-900/30">
          <input
            type="text"
            placeholder="Search company or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 max-w-xs"
          />

          <div className="flex gap-2">
            {['all', 'applied', 'failed', 'skipped'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  statusFilter === status
                    ? 'bg-zinc-900 dark:bg-zinc-800 text-white shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/40'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Table */}
        <div className="flex-1 overflow-auto custom-scrollbar text-left">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-zinc-50 dark:bg-zinc-900/80 backdrop-blur-sm text-zinc-500 dark:text-zinc-400 font-semibold border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-6 py-4">Company</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Platform</th>
                <th className="px-6 py-4">Match Score</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-zinc-500 italic">No job applications submitted yet.</td>
                </tr>
              ) : (
                filteredApps.map((app) => (
                  <tr
                    key={app.id}
                    onClick={() => setSelectedApp(app)}
                    className={`hover:bg-zinc-50 dark:hover:bg-zinc-800/20 cursor-pointer transition-colors ${
                      selectedApp?.id === app.id ? 'bg-zinc-100/70 dark:bg-zinc-800/45' : ''
                    }`}
                  >
                    <td className="px-6 py-4 font-bold text-zinc-900 dark:text-white">{app.company}</td>
                    <td className="px-6 py-4 text-zinc-700 dark:text-zinc-300">{app.role}</td>
                    <td className="px-6 py-4 text-zinc-500 dark:text-zinc-400 font-mono text-xs">{app.platform}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-zinc-200 dark:bg-zinc-800 h-2 rounded-full overflow-hidden">
                          <div className={`h-full ${getScoreColor(app.match_score)}`} style={{ width: `${app.match_score}%` }}></div>
                        </div>
                        <span className="font-semibold text-xs">{app.match_score}%</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-zinc-550 dark:text-zinc-400 text-xs">
                      {new Date(app.date_applied).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                    <td className="px-6 py-4">{getStatusPill(app.status)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Side Panel */}
      {selectedApp && (
        <div className="w-1/3 h-full bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-lg flex flex-col overflow-hidden transition-all duration-300 animate-in slide-in-from-right">
          {/* Header */}
          <div className="p-5 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between bg-zinc-50/50 dark:bg-zinc-900/30">
            <div>
              <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight">{selectedApp.role}</h3>
              <p className="text-sm font-semibold text-emerald-600 mt-0.5">{selectedApp.company}</p>
            </div>
            <button
              onClick={() => setSelectedApp(null)}
              className="p-1 rounded-lg hover:bg-zinc-200 dark:hover:bg-zinc-850 text-zinc-400 dark:text-zinc-500"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Details Content */}
          <div className="flex-1 p-6 space-y-6 overflow-y-auto custom-scrollbar text-left">
            {/* Meta info */}
            <div className="grid grid-cols-2 gap-4 text-xs font-medium text-zinc-500">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 shrink-0 text-zinc-450" />
                <span>Applied: {new Date(selectedApp.date_applied).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-zinc-450" />
                <span className="truncate">{selectedApp.platform}</span>
              </div>
            </div>

            {/* Score detail */}
            <div className="bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-100 dark:border-zinc-800 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-xs text-zinc-500">Match score compatibility</span>
                <h5 className="text-2xl font-black mt-0.5">{selectedApp.match_score}%</h5>
              </div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500 fill-amber-500 animate-pulse" />
              </div>
            </div>

            {/* Tailored Cover Letter */}
            <div>
              <h5 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">Tailored Cover Letter</h5>
              <div className="bg-zinc-950 text-zinc-200 font-mono text-xs p-4 rounded-xl max-h-56 overflow-y-auto whitespace-pre-wrap leading-relaxed select-all">
                {selectedApp.cover_letter_text || 'No cover letter was generated for this role.'}
              </div>
            </div>

            {/* Submission screenshot */}
            {selectedApp.screenshot_path ? (
              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2 flex items-center gap-1.5">
                  <Image className="h-4 w-4" />
                  Submission Screenshot
                </h5>
                <a
                  href={`/data/screenshots/${path.basename(selectedApp.screenshot_path)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm hover:opacity-90 transition-opacity"
                >
                  <img
                    src={`/data/screenshots/${path.basename(selectedApp.screenshot_path)}`}
                    alt="Submission Screenshot"
                    className="w-full object-cover max-h-48"
                  />
                </a>
              </div>
            ) : (
              <div className="text-xs text-zinc-500 italic">No screenshot recorded for this run.</div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30 flex gap-2">
            <a
              href={selectedApp.job_url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-1.5 bg-[#ffffff] dark:bg-[#262626] hover:bg-[#f8fafc] dark:hover:bg-zinc-800 text-[#334155] dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg py-2 text-sm font-semibold transition-colors shadow-sm"
            >
              <ExternalLink className="h-4 w-4" />
              View job listing
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper to get basename in React
const path = {
  basename: (str: string) => {
    const parts = str.split(/[\\/]/);
    return parts[parts.length - 1];
  }
};
