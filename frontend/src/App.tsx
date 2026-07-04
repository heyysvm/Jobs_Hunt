import { useState, useEffect } from 'react';
import { LayoutDashboard, User, History, BarChart3, Settings, Sun, Moon, PlaneTakeoff } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import HistoryPage from './pages/History';
import Analytics from './pages/Analytics';
import SettingsPage from './pages/Settings';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'profile' | 'history' | 'analytics' | 'settings'>('dashboard');
  const [darkMode, setDarkMode] = useState(() => {
    // Check local storage or document class
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'User Profile', icon: User },
    { id: 'history', label: 'Applications History', icon: History },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ] as const;

  return (
    <div className="flex h-screen bg-zinc-50 dark:bg-[#09090b] text-zinc-900 dark:text-zinc-50 overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white dark:bg-[#0c0c0f] border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-between">
        <div>
          {/* Logo / Header */}
          <div className="p-6 flex items-center gap-3 border-b border-zinc-100 dark:border-zinc-800">
            <div className="bg-emerald-600 text-white p-2 rounded-xl">
              <PlaneTakeoff className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-extrabold text-xl tracking-tight text-zinc-950 dark:text-white">ApplyPilot</h1>
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Local-First Agent</span>
            </div>
          </div>

          {/* Navigation */}
          <nav className="p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 hover:text-zinc-850 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'text-emerald-600' : 'text-zinc-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer info & theme toggle */}
        <div className="p-6 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="text-xs text-zinc-400 dark:text-zinc-500">
            Status: <span className="text-emerald-500 font-semibold">Online</span>
          </div>
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 transition-colors"
            title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-[#0c0c0f]/50 backdrop-blur-md px-8 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50 tracking-tight">
            {navItems.find(item => item.id === activeTab)?.label}
          </h2>
          <div className="flex items-center gap-4 text-xs font-mono text-zinc-500 bg-zinc-100 dark:bg-zinc-800 rounded px-2.5 py-1">
            Local Server: http://localhost:3000
          </div>
        </header>

        {/* Dynamic Page Rendering */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <div className="max-w-[1400px] mx-auto">
            {activeTab === 'dashboard' && <Dashboard />}
            {activeTab === 'profile' && <Profile />}
            {activeTab === 'history' && <HistoryPage />}
            {activeTab === 'analytics' && <Analytics />}
            {activeTab === 'settings' && <SettingsPage />}
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
