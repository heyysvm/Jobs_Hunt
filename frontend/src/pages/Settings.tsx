import React, { useState, useEffect } from 'react';
import { Save, CheckCircle } from 'lucide-react';
import { api, SettingsData } from '../services/api';

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData>({
    auto_submit: 'false',
    max_applications_per_day: '10',
    minimum_match_score: '70',
    preferred_roles: '',
    blacklisted_companies: '',
    preferred_companies: '',
    preferred_locations: '',
    remote_only: 'false',
    internship_only: 'false',
  });

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    api.getSettings().then(data => {
      if (data) {
        setSettings(prev => ({ ...prev, ...data }));
      }
    }).catch(console.error);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setSettings(prev => ({
        ...prev,
        [name]: checked ? 'true' : 'false'
      }));
    } else {
      setSettings(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    try {
      await api.updateSettings(settings);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSave} className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden text-left">
        {/* Header */}
        <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight">Automation Controls & Thresholds</h3>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm">Configure how the browser and AI filters work during execution runs.</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 bg-[#059669] hover:bg-[#047857] text-black disabled:opacity-50 rounded-lg px-5 py-2.5 font-semibold transition-colors shadow-sm"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="p-8 space-y-6">
          {saveSuccess && (
            <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400 rounded-lg p-4 flex gap-3">
              <CheckCircle className="h-5 w-5 shrink-0" />
              <div>Settings successfully saved and loaded into memory.</div>
            </div>
          )}

          {/* Form Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Auto Submit */}
            <div className="flex items-center justify-between p-4 bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-100 dark:border-zinc-800 rounded-xl">
              <div>
                <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">Auto Submit Applications</label>
                <span className="text-xs text-zinc-500">If disabled, the browser will stop on the final step for manual verification.</span>
              </div>
              <input
                type="checkbox"
                name="auto_submit"
                checked={settings.auto_submit === 'true'}
                onChange={handleChange}
                className="h-5 w-5 accent-emerald-600 rounded cursor-pointer"
              />
            </div>

            {/* Max applications per day */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Max Applications Per Day</label>
              <input
                type="number"
                name="max_applications_per_day"
                value={settings.max_applications_per_day}
                onChange={handleChange}
                className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                min="1"
                max="100"
                required
              />
            </div>

            {/* Minimum Match Score */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                Minimum Match Score: <span className="font-bold text-zinc-900 dark:text-zinc-100">{settings.minimum_match_score}%</span>
              </label>
              <input
                type="range"
                name="minimum_match_score"
                value={settings.minimum_match_score}
                onChange={handleChange}
                className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                min="0"
                max="100"
              />
            </div>

            {/* Preferred Locations */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">Preferred Locations</label>
              <input
                type="text"
                name="preferred_locations"
                value={settings.preferred_locations}
                onChange={handleChange}
                placeholder="United States, San Francisco, Remote"
                className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>

            {/* Preferred roles */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                Preferred Roles / Job Keywords (comma-separated)
              </label>
              <textarea
                name="preferred_roles"
                value={settings.preferred_roles}
                onChange={handleChange}
                placeholder="Software Engineer, React Developer, Full Stack Engineer, Node.js Developer"
                className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 h-20"
                required
              />
            </div>

            {/* Blacklisted companies */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                Blacklisted Companies (comma-separated - skips matches instantly)
              </label>
              <textarea
                name="blacklisted_companies"
                value={settings.blacklisted_companies}
                onChange={handleChange}
                placeholder="Unethical Corp, Spammy Agencies, Competitor Inc"
                className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 h-20"
              />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
