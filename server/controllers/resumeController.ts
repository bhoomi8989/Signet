import { Request, Response } from 'express';
import path from 'path';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';
import { GoogleGenAI } from '@google/genai';
import { Resume } from '../models/Resume.ts';
import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';
import { logAudit } from '../services/auditService.ts';
import { extractClientIp } from '../middleware/auth.ts';
import {
  readEncryptedDocument,
  saveEncryptedDocument,
} from '../services/encryptionService.ts';

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || env.geminiApiKey || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

// Helper to extract text from PDF or DOCX buffer
async function extractResumeText(fileBuffer: Buffer, mimeType: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    let parser: PDFParse | null = null;
    try {
      parser = new PDFParse({ data: new Uint8Array(fileBuffer) });
      const textResult = await parser.getText();
      return textResult.text || '';
    } finally {
      if (parser) {
        await parser.destroy().catch(() => undefined);
      }
    }
  } else if (ext === '.docx' || mimeType.includes('wordprocessingml')) {
    const result = await mammoth.extractRawText({ buffer: fileBuffer });
    return result.value || '';
  } else {
    // Fallback plain text read
    return fileBuffer.toString('utf8');
  }
}

// Rule-based ATS analysis & scoring
function evaluateAtsScore(text: string): {
  score: number;
  checks: Array<{ label: string; passed: boolean; message: string }>;
  tips: string[];
} {
  const lower = text.toLowerCase();
  const checks: Array<{ label: string; passed: boolean; message: string }> = [];
  const tips: string[] = [];
  let score = 50; // Base score

  // 1. Contact Info check (email & phone/linkedin)
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text);
  const hasPhone = /(\+?\d{10,13})|(\(\d{3}\)\s?\d{3}[-\s]?\d{4})/.test(text) || lower.includes('phone') || lower.includes('mobile');
  if (hasEmail && hasPhone) {
    score += 15;
    checks.push({ label: 'Contact Information', passed: true, message: 'Valid email and phone/contact details detected.' });
  } else {
    checks.push({ label: 'Contact Information', passed: false, message: 'Missing clear email or phone number in text.' });
    tips.push('Ensure your phone number and professional email address are clearly visible at the top.');
  }

  // 2. Standard Headings check
  const hasEducation = /education|university|college|degree|btech|bsc|mca/i.test(text);
  const hasExperience = /experience|employment|work history|internship|professional background/i.test(text);
  const hasSkills = /skills|technologies|proficiencies|tools|languages/i.test(text);
  const hasProjects = /projects|portfolio|key initiatives/i.test(text);

  const headingCount = [hasEducation, hasExperience, hasSkills, hasProjects].filter(Boolean).length;
  if (headingCount >= 3) {
    score += 15;
    checks.push({ label: 'Standard Section Headings', passed: true, message: `Found ${headingCount}/4 standard sections (Education, Experience, Skills, Projects).` });
  } else {
    score -= 10;
    checks.push({ label: 'Standard Section Headings', passed: false, message: 'Missing standard ATS section headings (Experience, Education, Skills).' });
    tips.push('Use standard, recognizable section titles such as Education, Experience, Skills, and Projects.');
  }

  // 3. Keyword Coverage
  const techKeywords = ['javascript', 'typescript', 'react', 'node', 'python', 'java', 'sql', 'mongodb', 'aws', 'docker', 'git', 'rest', 'api'];
  const matchedKeywords = techKeywords.filter((k) => lower.includes(k));
  if (matchedKeywords.length >= 3) {
    score += 10;
    checks.push({ label: 'Keyword Coverage', passed: true, message: `Detected ${matchedKeywords.length} core technical keywords (${matchedKeywords.slice(0, 4).join(', ')}...).` });
  } else {
    score -= 10;
    checks.push({ label: 'Keyword Coverage', passed: false, message: 'Low density of recognized industry skill keywords.' });
    tips.push('Incorporate relevant technical stack keywords (e.g., React, Node.js, Python, SQL) relevant to your target roles.');
  }

  // 4. Readable Text Length & Word Count
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  if (wordCount >= 150 && wordCount <= 1200) {
    score += 10;
    checks.push({ label: 'Optimal Word Count', passed: true, message: `Document length is optimal (${wordCount} words).` });
  } else if (wordCount < 150) {
    score -= 15;
    checks.push({ label: 'Optimal Word Count', passed: false, message: `Resume is too short (${wordCount} words). Expound on your projects and experience.` });
    tips.push('Add more detail about your project achievements and internship responsibilities.');
  } else {
    score -= 10;
    checks.push({ label: 'Optimal Word Count', passed: false, message: `Resume is lengthy (${wordCount} words). Aim for concise 1-2 page formatting.` });
    tips.push('Condense your resume to fit within 1 or 2 pages for optimal ATS parsing.');
  }

  // 5. Bullet points & action verbs
  const hasBullets = text.includes('•') || text.includes('-') || text.includes('*') || lower.includes('developed') || lower.includes('led') || lower.includes('built');
  if (hasBullets) {
    score += 10;
    checks.push({ label: 'Action Verbs & Bullets', passed: true, message: 'Action verbs and bullet formatting detected.' });
  } else {
    checks.push({ label: 'Action Verbs & Bullets', passed: false, message: 'Lack of clear bullet points or impact action verbs.' });
    tips.push('Start achievement bullet points with strong action verbs (Built, Optimized, Architected, Led).');
  }

  // Clamp score between 15 and 99
  score = Math.max(15, Math.min(99, score));

  if (tips.length === 0) {
    tips.push('Your resume structure is robust and ATS-friendly. Keep maintaining clear headings and impactful bullet points.');
  }

  return { score, checks, tips };
}

// Optional Gemini enhancement suggestions
async function getGeminiResumeSuggestions(text: string, currentScore: number): Promise<string[]> {
  const ai = getAiClient();
  if (!ai) return [];
  try {
    const prompt = `You are an expert ATS resume reviewer and career coach. Review the following resume text (ATS Score: ${currentScore}/100) and provide 3 concise, highly actionable bullet points to improve its ATS friendliness and professional impact. Return plain text bullet points separated by newlines.\n\nResume snippet:\n${text.slice(0, 3000)}`;
    const res = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });
    const reply = res.text?.trim();
    if (!reply) return [];
    return reply.split('\n').map((l) => l.replace(/^[-*•\d.]+\s*/, '').trim()).filter(Boolean).slice(0, 4);
  } catch {
    return [];
  }
}

// --- Controller Actions ---

export async function uploadResume(req: Request, res: Response) {
  const userId = req.user?._id;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  const file = req.file;
  if (!file) {
    return res.status(400).json({ success: false, message: 'No resume file uploaded.' });
  }

  try {
    // Encrypted storage
    const encryptedResult = await saveEncryptedDocument(
      file.buffer,
      `RES-${String(userId).slice(-6).toUpperCase()}`,
      file.originalname
    );
    const textContent = await extractResumeText(file.buffer, file.mimetype, file.originalname);

    const { score, checks, tips } = evaluateAtsScore(textContent);
    const geminiTips = await getGeminiResumeSuggestions(textContent, score);
    const combinedTips = [...tips, ...geminiTips];

    const status = score >= 70 ? 'ATS Ready' : 'Needs Improvement';

    // Upsert resume for candidate
    let resume = await Resume.findOne({ candidateId: userId });
    if (resume) {
      resume.originalName = file.originalname;
      resume.encryptedPath = encryptedResult.encryptedPath;
      resume.iv = encryptedResult.iv;
      resume.authTag = encryptedResult.authTag;
      resume.sha256Hash = encryptedResult.sha256Hash;
      resume.fileSize = file.size;
      resume.mimeType = file.mimetype;
      resume.extractedText = textContent;
      resume.atsScore = score;
      resume.status = status;
      resume.checks = checks;
      resume.tips = combinedTips;
      resume.updatedAt = new Date();
      await resume.save();
    } else {
      resume = await Resume.create({
        candidateId: userId,
        originalName: file.originalname,
        encryptedPath: encryptedResult.encryptedPath,
        iv: encryptedResult.iv,
        authTag: encryptedResult.authTag,
        sha256Hash: encryptedResult.sha256Hash,
        fileSize: file.size,
        mimeType: file.mimetype,
        extractedText: textContent,
        atsScore: score,
        status,
        checks,
        tips: combinedTips,
        isSharedWithHr: false,
      });
    }

    await logAudit({
      action: 'RESUME_UPLOADED',
      actorId: req.user!._id,
      actorEmail: req.user?.email,
      actorRole: req.user?.role || 'candidate',
      targetType: 'Resume',
      targetId: String(resume._id),
      newValue: { originalName: file.originalname, atsScore: score, status },
      details: `Uploaded resume "${file.originalname}" with ATS score ${score}/100 (${status})`,
      ipAddress: extractClientIp(req),
    });

    return res.json({
      success: true,
      message: 'Resume uploaded and evaluated successfully.',
      resume: {
        _id: resume._id,
        originalName: resume.originalName,
        atsScore: resume.atsScore,
        status: resume.status,
        checks: resume.checks,
        tips: resume.tips,
        isSharedWithHr: resume.isSharedWithHr,
        updatedAt: resume.updatedAt,
      },
    });
  } catch (err: any) {
    logger.error('Failed to upload and parse resume', { error: err?.message });
    return res.status(500).json({ success: false, message: err?.message || 'Failed to process resume upload.' });
  }
}

export async function getMyResume(req: Request, res: Response) {
  const userId = req.user?._id;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  try {
    const resume = await Resume.findOne({ candidateId: userId });
    return res.json({
      success: true,
      resume: resume
        ? {
            _id: resume._id,
            originalName: resume.originalName,
            atsScore: resume.atsScore,
            status: resume.status,
            checks: resume.checks,
            tips: resume.tips,
            isSharedWithHr: resume.isSharedWithHr,
            updatedAt: resume.updatedAt,
            fileSize: resume.fileSize,
          }
        : null,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to fetch resume.' });
  }
}

export async function updateResumeConsent(req: Request, res: Response) {
  const userId = req.user?._id;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  const { isSharedWithHr } = req.body;
  if (typeof isSharedWithHr !== 'boolean') {
    return res.status(400).json({ success: false, message: 'isSharedWithHr boolean value is required.' });
  }

  try {
    const resume = await Resume.findOne({ candidateId: userId });
    if (!resume) {
      return res.status(404).json({ success: false, message: 'No resume found to update consent.' });
    }

    const previousShared = resume.isSharedWithHr;
    resume.isSharedWithHr = isSharedWithHr;
    await resume.save();

    await logAudit({
      action: 'RESUME_CONSENT_UPDATED',
      actorId: req.user!._id,
      actorEmail: req.user?.email,
      actorRole: req.user?.role || 'candidate',
      targetType: 'Resume',
      targetId: String(resume._id),
      previousValue: { isSharedWithHr: previousShared },
      newValue: { isSharedWithHr },
      details: `Updated resume HR sharing consent to: ${isSharedWithHr}`,
      ipAddress: extractClientIp(req),
    });

    return res.json({
      success: true,
      message: isSharedWithHr ? 'Resume sharing consent granted.' : 'Resume sharing consent revoked.',
      isSharedWithHr: resume.isSharedWithHr,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err?.message || 'Failed to update consent.' });
  }
}

// HR Side: List candidates with ATS Ready resume AND consented
export async function listHrReadyResumes(req: Request, res: Response) {
  const hrUser = req.user;
  if (!hrUser || (hrUser.role !== 'hr' && hrUser.role !== 'company_admin' && hrUser.role !== 'platform_admin')) {
    return res.status(403).json({ success: false, message: 'Unauthorized access.' });
  }

  const { skill, minScore, page = '1', limit = '10' } = req.query;
  const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(String(limit), 10) || 10));
  const minScoreNum = Math.max(70, parseInt(String(minScore), 10) || 70);

  try {
    // ENFORCE STRICT BACKEND RULE: ONLY ATS Ready (score >= 70) AND consented (isSharedWithHr: true)
    const query: any = {
      status: 'ATS Ready',
      isSharedWithHr: true,
      atsScore: { $gte: minScoreNum },
    };

    if (skill && typeof skill === 'string' && skill.trim()) {
      const escaped = skill.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.extractedText = { $regex: new RegExp(escaped, 'i') };
    }

    const total = await Resume.countDocuments(query);
    const resumes = await Resume.find(query)
      .populate('candidateId', 'name email college branch skills phone')
      .sort({ atsScore: -1, updatedAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);

    // Filter out if candidateId population failed
    const validResumes = resumes.filter((r: any) => r.candidateId);

    return res.json({
      success: true,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      resumes: validResumes.map((r: any) => ({
        _id: r._id,
        candidate: {
          _id: r.candidateId._id,
          name: r.candidateId.name,
          email: r.candidateId.email,
          college: r.candidateId.college || 'Not Specified',
          branch: r.candidateId.branch || 'Not Specified',
          skills: r.candidateId.skills || [],
          phone: r.candidateId.phone || 'N/A',
        },
        originalName: r.originalName,
        atsScore: r.atsScore,
        status: r.status,
        updatedAt: r.updatedAt,
      })),
    });
  } catch (err: any) {
    logger.error('Failed to list HR ready resumes', { error: err?.message });
    return res.status(500).json({ success: false, message: err?.message || 'Failed to list resumes.' });
  }
}

// HR Side: Download candidate resume (Enforcing strict verification + audit logging)
export async function downloadCandidateResume(req: Request, res: Response) {
  const hrUser = req.user;
  if (!hrUser || (hrUser.role !== 'hr' && hrUser.role !== 'company_admin' && hrUser.role !== 'platform_admin')) {
    return res.status(403).json({ success: false, message: 'Unauthorized access.' });
  }

  const { id } = req.params;
  try {
    const resume = await Resume.findById(id).populate('candidateId', 'name email');
    if (!resume) {
      return res.status(404).json({ success: false, message: 'Resume not found.' });
    }

    // STRICT BACKEND ENFORCEMENT
    if (!resume.isSharedWithHr || resume.status !== 'ATS Ready') {
      return res.status(403).json({
        success: false,
        code: 'RESUME_NOT_SHARED_OR_READY',
        message: 'Candidate has not consented to share this resume or it is not ATS Ready.',
      });
    }

    const fileBuffer = await readEncryptedDocument(resume.encryptedPath, resume.iv, resume.authTag);

    await logAudit({
      action: 'RESUME_DOWNLOADED',
      actorId: hrUser._id,
      actorEmail: hrUser.email,
      actorRole: hrUser.role,
      targetType: 'Resume',
      targetId: String(resume._id),
      details: `HR downloaded candidate resume "${resume.originalName}" (ID: ${resume._id})`,
      ipAddress: extractClientIp(req),
    });

    res.setHeader('Content-Type', resume.mimeType || 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(resume.originalName)}"`);
    return res.send(fileBuffer);
  } catch (err: any) {
    logger.error('Failed to download resume', { error: err?.message });
    return res.status(500).json({ success: false, message: err?.message || 'Failed to download resume.' });
  }
}
