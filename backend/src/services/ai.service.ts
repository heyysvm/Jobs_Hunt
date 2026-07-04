import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import { logToDb } from '../utils/logger';

export class AiService {
  private gemini: any = null;
  private openai: OpenAI | null = null;

  constructor() {
    this.initClients();
  }

  private initClients() {
    // 1. Initialize Gemini
    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey) {
      // @google/generative-ai uses GoogleGenerativeAI constructor
      try {
        this.gemini = new GoogleGenerativeAI(geminiKey);
        logToDb('info', 'AI Service: Gemini client initialized successfully');
      } catch (err) {
        logToDb('error', 'AI Service: Failed to initialize Gemini client', { error: String(err) });
      }
    }

    // 2. Initialize OpenAI
    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey) {
      try {
        this.openai = new OpenAI({ apiKey: openaiKey });
        logToDb('info', 'AI Service: OpenAI client initialized successfully');
      } catch (err) {
        logToDb('error', 'AI Service: Failed to initialize OpenAI client', { error: String(err) });
      }
    }

    if (!geminiKey && !openaiKey) {
      logToDb('warn', 'AI Service: No API keys configured. Set GEMINI_API_KEY or OPENAI_API_KEY in your .env file to enable AI features.');
    }
  }

  /**
   * Helper to execute a chat completion prompt.
   */
  private async askAi(prompt: string, jsonMode = false): Promise<string> {
    // Re-verify client initialization in case keys were added in UI
    if (!this.gemini && !this.openai) {
      this.initClients();
    }

    if (this.gemini) {
      try {
        // Use gemini-1.5-flash by default for fast, cost-effective responses
        const model = this.gemini.getGenerativeModel({
          model: 'gemini-1.5-flash',
          generationConfig: jsonMode ? { responseMimeType: 'application/json' } : undefined
        });
        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (err) {
        logToDb('warn', 'AI Service: Gemini call failed, trying OpenAI fallback...', { error: String(err) });
      }
    }

    if (this.openai) {
      try {
        const response = await this.openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          response_format: jsonMode ? { type: 'json_object' } : undefined
        });
        return response.choices[0].message.content || '';
      } catch (err) {
        logToDb('error', 'AI Service: OpenAI call failed', { error: String(err) });
        throw err;
      }
    }

    throw new Error('AI Service: No active AI provider client configured.');
  }

  /**
   * Scores compatibility between user profile and job description.
   */
  async scoreJob(jobDesc: string, profile: any): Promise<{
    score: number;
    explanation: string;
    missingSkills: string[];
    recommendation: 'apply' | 'skip';
  }> {
    const prompt = `
You are an expert technical recruiter. Score the compatibility between the user's profile and the job description.
Return a JSON object containing:
- "score": integer between 0 and 100.
- "explanation": a short 2-3 sentence overview explaining the compatibility.
- "missingSkills": list of key skills required by the job that the user lacks.
- "recommendation": either "apply" (score >= 70) or "skip" (score < 70).

User Profile:
${JSON.stringify(profile, null, 2)}

Job Description:
${jobDesc}

Respond strictly in JSON format.
    `;

    try {
      const response = await this.askAi(prompt, true);
      return JSON.parse(response);
    } catch (err) {
      logToDb('error', 'AI Service: Failed to score job description', { error: String(err) });
      return {
        score: 50,
        explanation: 'Failed to compute AI compatibility score due to an API error.',
        missingSkills: [],
        recommendation: 'skip'
      };
    }
  }

  /**
   * Rewrites experience / skills to align with the job description and generates a clean HTML resume print template.
   */
  async generateTailoredResume(jobDesc: string, profile: any): Promise<{
    tailoredProfileJson: any;
    resumeHtml: string;
  }> {
    const prompt = `
You are a professional resume writer. Tailor the user's profile to align with the job description.
Emphasize relevant projects and match keywords where appropriate, without inventing fake experience.

User Profile:
${JSON.stringify(profile, null, 2)}

Job Description:
${jobDesc}

Return a JSON object containing:
1. "tailoredProfileJson": A modified profile JSON matching the input schema.
2. "resumeHtml": A single, self-contained HTML document representing the tailored resume. 
- Do NOT include any external images or script files. 
- Use modern inline CSS styling suitable for printing to an A4 PDF page (clean headers, sidebars or clean single column, clear fonts, professional spacing, and margin controls: @page { margin: 1in; }).
- Ensure it contains Name, Email, Phone, LinkedIn, GitHub, Portfolio (from profile) and lists the tailored Experience, Projects, Skills, and Education.

Respond strictly in JSON format.
    `;

    try {
      const response = await this.askAi(prompt, true);
      const data = JSON.parse(response);
      return {
        tailoredProfileJson: data.tailoredProfileJson || profile,
        resumeHtml: data.resumeHtml || `<html><body><h1>${profile.name}</h1></body></html>`
      };
    } catch (err) {
      logToDb('error', 'AI Service: Resume tailoring failed', { error: String(err) });
      // Fallback HTML if API fails
      return {
        tailoredProfileJson: profile,
        resumeHtml: `
          <html>
            <head>
              <style>
                body { font-family: sans-serif; padding: 20px; line-height: 1.5; color: #333; }
                h1 { margin-bottom: 0; color: #111; }
                .contact { color: #666; margin-bottom: 20px; font-size: 0.9em; }
                .section { margin-top: 20px; border-bottom: 1px solid #ccc; padding-bottom: 5px; }
                .section-title { font-weight: bold; text-transform: uppercase; color: #555; }
              </style>
            </head>
            <body>
              <h1>${profile.name || 'Candidate'}</h1>
              <div class="contact">
                ${profile.email || ''} | ${profile.phone || ''} <br>
                LinkedIn: ${profile.linkedin_url || ''} | GitHub: ${profile.github_url || ''}
              </div>
              <div class="section">
                <div class="section-title">Skills</div>
                <p>${profile.skills || ''}</p>
              </div>
              <div class="section">
                <div class="section-title">Experience & Projects</div>
                <p>Tailoring failed. Refer to master resume details.</p>
              </div>
            </body>
          </html>
        `
      };
    }
  }

  /**
   * Generates a personalized cover letter.
   */
  async generateCoverLetter(jobDesc: string, profile: any, companyName: string): Promise<string> {
    const prompt = `
You are a professional cover letter writer. Write a tailored, natural, and compelling cover letter.
Avoid generic boilerplate or robotic phrasing (e.g. "I am writing to express my interest in...").
Reference the user's projects, matching experience, and show alignment with the company name/mission.

Company Name: ${companyName}
User Profile:
${JSON.stringify(profile, null, 2)}

Job Description:
${jobDesc}

Respond with ONLY the text of the cover letter (no introduction, placeholder indicators like [Date], or explanation).
    `;

    try {
      return await this.askAi(prompt);
    } catch (err) {
      logToDb('error', 'AI Service: Cover letter generation failed', { error: String(err) });
      return `Dear Hiring Manager,\n\nI am excited to apply for the position at ${companyName}. Based on my experience in software development and matching skills, I believe I can make a strong contribution to your team.\n\nSincerely,\n${profile.name || 'Candidate'}`;
    }
  }

  /**
   * Dynamically answers custom screening questions on job application forms.
   */
  async answerScreeningQuestion(question: string, profile: any, jobDesc: string): Promise<string> {
    const prompt = `
You are an applicant filling out a job application. Provide a concise, truthful, and professional answer to the following screening question.
Use the applicant's profile for context. If the question asks for a binary choice (like Yes/No) or a selection (like Visa Status), output the matching option.
Keep text responses short (1-3 sentences maximum).

Question: ${question}

Applicant Profile:
${JSON.stringify(profile, null, 2)}

Job Description Context:
${jobDesc}

Respond with ONLY the exact text of the answer. Do not wrap in quotes or add comments.
    `;

    try {
      const response = await this.askAi(prompt);
      return response.trim();
    } catch (err) {
      logToDb('error', `AI Service: Failed to answer question: ${question}`, { error: String(err) });
      return 'Yes'; // standard safe fallback
    }
  }
}

export const aiService = new AiService();
