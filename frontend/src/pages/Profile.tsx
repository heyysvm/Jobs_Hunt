import React, { useState, useEffect } from 'react';
import { Upload, Save, CheckCircle } from 'lucide-react';
import { api, ProfileData } from '../services/api';

export default function Profile() {
  const [profile, setProfile] = useState<ProfileData>({
    name: '',
    email: '',
    phone: '',
    address: '',
    country: '',
    linkedin_url: '',
    github_url: '',
    portfolio_url: '',
    skills: '',
    preferred_roles: '',
    preferred_locations: '',
    salary_preference: '',
    visa_status: 'US Citizen',
    work_authorization: 'Authorized to work without restriction',
    years_of_experience: 0,
    education: '',
    graduation_year: '',
  });

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [resumeName, setResumeName] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState(false);

  useEffect(() => {
    api.getProfile().then(data => {
      if (data) {
        setProfile(prev => ({
          ...prev,
          ...data,
          years_of_experience: Number(data.years_of_experience || 0)
        }));
        if (data.resume_path) {
          const parts = data.resume_path.split(/[\\/]/);
          setResumeName(parts[parts.length - 1]);
        }
      }
    }).catch(console.error);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setProfile(prev => ({
      ...prev,
      [name]: name === 'years_of_experience' ? parseInt(value, 10) || 0 : value
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveSuccess(false);
    try {
      await api.updateProfile(profile);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadSuccess(false);
    setResumeName(file.name);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      try {
        await api.uploadResume(file.name, base64);
        setUploadSuccess(true);
        setTimeout(() => setUploadSuccess(false), 3000);
      } catch (err) {
        console.error(err);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-8">
      {/* Resume Uploader Container */}
      <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
        <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight mb-2">Master Resume</h3>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mb-6">
          Upload your standard master resume. ApplyPilot will use this as reference to auto-generate tailored resumes for each job.
        </p>

        <div className="flex flex-col md:flex-row items-center gap-4">
          <label className="flex items-center gap-2 bg-[#ffffff] dark:bg-[#262626] hover:bg-[#f8fafc] dark:hover:bg-zinc-800 text-[#334155] dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg px-4 py-2.5 font-medium transition-colors shadow-sm cursor-pointer">
            <Upload className="h-4 w-4" />
            Upload PDF / TXT
            <input
              type="file"
              accept=".pdf,.txt"
              className="hidden"
              onChange={handleResumeUpload}
            />
          </label>
          
          {resumeName && (
            <div className="text-sm text-zinc-600 dark:text-zinc-400">
              Active Resume: <span className="font-mono font-medium text-emerald-600">{resumeName}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="flex items-center gap-1.5 text-sm text-emerald-600 font-medium">
              <CheckCircle className="h-4 w-4" />
              Uploaded successfully!
            </div>
          )}
        </div>
      </div>

      {/* Main Profile Form */}
      <form onSubmit={handleSave} className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight">Structured Professional Profile</h3>
            <p className="text-zinc-500 dark:text-zinc-400 text-sm">Fill in your information; the system uses this data to fill application forms and generate cover letters.</p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 bg-[#059669] hover:bg-[#047857] text-black disabled:opacity-50 rounded-lg px-5 py-2.5 font-semibold transition-colors shadow-sm"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>

        <div className="p-8 space-y-6">
          {saveSuccess && (
            <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-400 rounded-lg p-4 flex gap-3">
              <CheckCircle className="h-5 w-5 shrink-0" />
              <div>Profile changes successfully saved to SQLite database.</div>
            </div>
          )}

          {/* Contact Details Section */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 mb-4">Contact Info</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Full Name</label>
                <input
                  type="text"
                  name="name"
                  value={profile.name}
                  onChange={handleChange}
                  placeholder="John Doe"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={profile.email}
                  onChange={handleChange}
                  placeholder="john.doe@example.com"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Phone Number</label>
                <input
                  type="text"
                  name="phone"
                  value={profile.phone}
                  onChange={handleChange}
                  placeholder="+1 (555) 000-0000"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Street Address</label>
                <input
                  type="text"
                  name="address"
                  value={profile.address}
                  onChange={handleChange}
                  placeholder="123 Coding Lane, Apt 4B"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Country</label>
                <input
                  type="text"
                  name="country"
                  value={profile.country}
                  onChange={handleChange}
                  placeholder="United States"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-100 dark:border-zinc-800" />

          {/* Social Links */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 mb-4">Professional Profiles & Links</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">LinkedIn Profile URL</label>
                <input
                  type="text"
                  name="linkedin_url"
                  value={profile.linkedin_url}
                  onChange={handleChange}
                  placeholder="https://linkedin.com/in/johndoe"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">GitHub Profile URL</label>
                <input
                  type="text"
                  name="github_url"
                  value={profile.github_url}
                  onChange={handleChange}
                  placeholder="https://github.com/johndoe"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Portfolio / Personal Website</label>
                <input
                  type="text"
                  name="portfolio_url"
                  value={profile.portfolio_url}
                  onChange={handleChange}
                  placeholder="https://johndoe.dev"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-100 dark:border-zinc-800" />

          {/* Job Target Details */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 mb-4">Job Preferences & Settings</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Salary Preference</label>
                <input
                  type="text"
                  name="salary_preference"
                  value={profile.salary_preference}
                  onChange={handleChange}
                  placeholder="$120,000 / year"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Work Authorization Status</label>
                <input
                  type="text"
                  name="work_authorization"
                  value={profile.work_authorization}
                  onChange={handleChange}
                  placeholder="Authorized to work in US"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Visa Sponsorship Need</label>
                <select
                  name="visa_status"
                  value={profile.visa_status}
                  onChange={handleChange}
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                >
                  <option value="US Citizen">US Citizen</option>
                  <option value="Authorized (No Visa Needed)">Authorized (No Visa Needed)</option>
                  <option value="Requires Sponsorship">Requires Sponsorship</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Years of Experience</label>
                <input
                  type="number"
                  name="years_of_experience"
                  value={profile.years_of_experience}
                  onChange={handleChange}
                  placeholder="3"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Education (Highest Degree)</label>
                <input
                  type="text"
                  name="education"
                  value={profile.education}
                  onChange={handleChange}
                  placeholder="B.S. in Computer Science"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Graduation Year</label>
                <input
                  type="text"
                  name="graduation_year"
                  value={profile.graduation_year}
                  onChange={handleChange}
                  placeholder="2022"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
              </div>
            </div>
          </div>

          <hr className="border-zinc-100 dark:border-zinc-800" />

          {/* Experience and Skills Text */}
          <div>
            <h4 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 mb-4">Skills & Summary Details</h4>
            <div className="space-y-6">
              <div>
                <label className="block text-xs font-medium text-zinc-500 mb-1.5">Skills List (Comma-separated list of keywords)</label>
                <textarea
                  name="skills"
                  value={profile.skills}
                  onChange={handleChange}
                  placeholder="React, TypeScript, Node.js, Express, SQLite, Playwright, Python, C++, Docker, AWS"
                  className="w-full bg-white dark:bg-[#09090b] border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 h-24"
                />
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
