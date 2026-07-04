import { useState, useEffect, useRef } from 'react';
import { Play, Square, Terminal, CheckCircle2, AlertTriangle, Search, Activity, FileCheck } from 'lucide-react';
import { api, JobData, ApplicationData } from '../services/api';

interface LogEntry {
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
  meta?: any;
}

export default function Dashboard() {
  const [isRunning, setIsRunning] = useState(false);
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [jobs, setJobs] = useState<JobData[]>([]);
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetchStats();
    checkRunnerStatus();

    // Fetch past DB logs for initial terminal view
    api.getLogs().then(data => {
      const formatted = data.map(item => ({
        level: item.level,
        message: item.message,
        timestamp: item.timestamp,
        meta: item.metadata ? JSON.parse(item.metadata) : undefined
      }));
      setLogs(formatted.reverse()); // Show chronological order
    }).catch(() => {});

    // Set up SSE listener for live logging
    const sse = new EventSource('/api/automation/logs/stream');
    eventSourceRef.current = sse;

    sse.onmessage = (event) => {
      const newLog = JSON.parse(event.data);
      setLogs(prev => [...prev, newLog]);
      // If we see execution complete, refresh stats
      if (newLog.message.includes('completed') || newLog.message.includes('crashed') || newLog.message.includes('Stopped')) {
        fetchStats();
        checkRunnerStatus();
      }
    };

    return () => {
      sse.close();
    };
  }, []);

  useEffect(() => {
    // Auto-scroll terminal
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Poll runner status occasionally in case it completes
  useEffect(() => {
    const timer = setInterval(() => {
      checkRunnerStatus();
      fetchStats();
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const fetchStats = () => {
    api.getJobs().then(setJobs).catch(() => {});
    api.getApplications().then(setApplications).catch(() => {});
  };

  const checkRunnerStatus = () => {
    api.getAutomationStatus().then(res => {
      setIsRunning(res.active);
    }).catch(() => {});
  };

  const startAutomation = async () => {
    try {
      setLogs([]); // Clear logs for new run
      await api.startAutomation();
      setIsRunning(true);
    } catch (e) {
      console.error(e);
    }
  };

  const stopAutomation = async () => {
    try {
      await api.stopAutomation();
    } catch (e) {
      console.error(e);
    }
  };

  const handleLoginSetup = async () => {
    setIsSettingUp(true);
    try {
      setLogs([{ level: 'info', message: 'Login Setup: Opening browser window...', timestamp: new Date().toISOString() }]);
      await api.loginSetup();
    } catch (e) {
      console.error(e);
    } finally {
      setIsSettingUp(false);
    }
  };

  // Compute KPI Statistics
  const totalFound = jobs.length;
  const appliedList = applications.filter(a => a.status === 'applied');
  const totalApplied = appliedList.length;
  const totalFailed = applications.filter(a => a.status === 'failed').length;
  const totalSkipped = jobs.filter(j => j.status === 'skipped').length;
  
  const successRate = totalApplied + totalFailed > 0
    ? Math.round((totalApplied / (totalApplied + totalFailed)) * 100)
    : 0;

  const validScores = jobs.filter(j => j.match_score > 0).map(j => j.match_score);
  const averageMatchScore = validScores.length > 0
    ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length)
    : 0;

  const getLogColor = (level: string) => {
    switch (level) {
      case 'error': return 'text-rose-500';
      case 'warn': return 'text-amber-500 font-medium';
      default: return 'text-emerald-400';
    }
  };

  return (
    <div className="space-y-8">
      {/* Run Controller Panel */}
      <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-sm">
        <div className="flex items-center gap-4">
          <div className={`p-4 rounded-full ${isRunning ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 animate-pulse' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'}`}>
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight">Automation Engine Control</h3>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm">
              {isRunning
                ? 'Applying to jobs... Browser is active in headed mode.'
                : 'Engine is idle. Press Start to begin discovery and application run.'}
            </p>
          </div>
        </div>
        
        <div className="flex gap-3">
          {isRunning ? (
            <button
              onClick={stopAutomation}
              className="flex items-center gap-2 bg-[#e11d48] hover:bg-[#be123c] text-white rounded-lg px-6 py-3 font-semibold transition-colors shadow-sm"
            >
              <Square className="h-4 w-4 fill-white" />
              Stop Run
            </button>
          ) : (
            <>
              <button
                onClick={handleLoginSetup}
                disabled={isSettingUp}
                className="flex items-center gap-2 bg-[#ffffff] dark:bg-[#262626] hover:bg-[#f8fafc] dark:hover:bg-zinc-800 text-[#334155] dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg px-6 py-3 font-semibold transition-colors shadow-sm disabled:opacity-50"
              >
                {isSettingUp ? 'Setup Mode Active...' : 'Connect Accounts (One-Time)'}
              </button>
              
              <button
                onClick={startAutomation}
                disabled={isSettingUp}
                className="flex items-center gap-2 bg-[#059669] hover:bg-[#047857] text-black rounded-lg px-6 py-3 font-semibold transition-colors shadow-sm disabled:opacity-50"
              >
                <Play className="h-4 w-4 fill-black" />
                Start Run
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium">Jobs Discovered</p>
            <h4 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-1">{totalFound}</h4>
          </div>
          <div className="p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-xl">
            <Search className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium">Jobs Applied</p>
            <h4 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-1">{totalApplied}</h4>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 rounded-xl">
            <FileCheck className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium">Jobs Skipped</p>
            <h4 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-1">{totalSkipped}</h4>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-650 rounded-xl">
            <Square className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium">Success Rate</p>
            <div className="flex items-baseline gap-2">
              <h4 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-1">{successRate}%</h4>
              <span className="text-xs text-zinc-400">({totalFailed} failed)</span>
            </div>
          </div>
          <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 rounded-xl">
            <CheckCircle2 className="h-6 w-6" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium">Avg Match Score</p>
            <h4 className="text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 mt-1">{averageMatchScore}%</h4>
          </div>
          <div className="p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 rounded-xl">
            <AlertTriangle className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Logs Terminal */}
      <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2 font-semibold">
            <Terminal className="h-5 w-5 text-zinc-500" />
            Execution logs terminal
          </div>
          <button
            onClick={() => setLogs([])}
            className="text-xs text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 font-medium"
          >
            Clear Screen
          </button>
        </div>

        <div className="bg-black/95 p-6 font-mono text-sm leading-relaxed h-[450px] overflow-y-auto custom-scrollbar flex flex-col gap-1 text-left">
          {logs.length === 0 ? (
            <div className="text-zinc-500 italic">No execution logs. Click Start Run to view output.</div>
          ) : (
            logs.map((log, index) => (
              <div key={index} className="flex gap-2">
                <span className="text-zinc-600 select-none">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                <span className={`${getLogColor(log.level)}`}>
                  {log.level.toUpperCase()}: {log.message}
                </span>
              </div>
            ))
          )}
          <div ref={terminalEndRef} />
        </div>
      </div>
    </div>
  );
}
