import axios from 'axios';

// Calls are proxied via Vite config to http://localhost:3000
const API_BASE = '/api';

export interface ProfileData {
  name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  resume_path?: string;
  skills: string;
  preferred_roles: string;
  preferred_locations: string;
  salary_preference: string;
  visa_status: string;
  work_authorization: string;
  years_of_experience: number;
  education: string;
  graduation_year: string;
}

export interface SettingsData {
  auto_submit: string;
  max_applications_per_day: string;
  minimum_match_score: string;
  preferred_roles: string;
  blacklisted_companies: string;
  preferred_companies: string;
  preferred_locations: string;
  remote_only: string;
  internship_only: string;
}

export interface JobData {
  id: number;
  job_key: string;
  platform: string;
  company: string;
  title: string;
  location: string;
  description: string;
  url: string;
  match_score: number;
  match_explanation: string;
  status: string;
  missing_skills: string;
  recommendation: string;
  date_discovered: string;
}

export interface ApplicationData {
  id: number;
  job_id: number;
  company: string;
  role: string;
  platform: string;
  resume_used_path: string;
  cover_letter_text: string;
  date_applied: string;
  status: string;
  match_score: number;
  job_url: string;
  screenshot_path: string;
  response_received: string;
}

export const api = {
  getProfile: () => axios.get<ProfileData>(`${API_BASE}/profile`).then(res => res.data),
  updateProfile: (profile: ProfileData) => axios.post(`${API_BASE}/profile`, profile).then(res => res.data),
  uploadResume: (filename: string, base64: string) => axios.post(`${API_BASE}/profile/resume`, { filename, base64 }).then(res => res.data),
  
  getSettings: () => axios.get<SettingsData>(`${API_BASE}/settings`).then(res => res.data),
  updateSettings: (settings: Partial<SettingsData>) => axios.post(`${API_BASE}/settings`, settings).then(res => res.data),
  
  getJobs: () => axios.get<JobData[]>(`${API_BASE}/jobs`).then(res => res.data),
  getApplications: () => axios.get<ApplicationData[]>(`${API_BASE}/applications`).then(res => res.data),
  getLogs: () => axios.get<any[]>(`${API_BASE}/logs`).then(res => res.data),
  
  getAutomationStatus: () => axios.get<{ active: boolean }>(`${API_BASE}/automation/status`).then(res => res.data),
  startAutomation: () => axios.post(`${API_BASE}/automation/start`).then(res => res.data),
  stopAutomation: () => axios.post(`${API_BASE}/automation/stop`).then(res => res.data),
  loginSetup: () => axios.post(`${API_BASE}/automation/login-setup`).then(res => res.data),
};
