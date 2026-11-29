import { GoogleGenAI } from '@google/genai';
import { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

interface HistoryMessage {
  role?: string;
  content?: string;
  text?: string;
}

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || env.geminiApiKey || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

function buildSystemPrompt(userName?: string, userRole?: string): string {
  const role = (userRole || 'candidate').toLowerCase();
  const name = userName || 'Signet Member';

  return `You are "Signet Assistant", the official AI notary and recruitment advisor for the Signet OfferTrust portal ("Sealed. Verified. Trusted.").
You are currently assisting ${name}, authenticated as role: ${role.replace('_', ' ').toUpperCase()}.

MISSION & KNOWLEDGE BASE:
- Signet is a cryptographic recruitment offer verification portal that eliminates fake offer letters, hidden duplicate offers, and opaque compensation packages while strictly protecting candidate privacy.
- Pure-JS OCR (pdf-parse + tesseract.js) auto-fills offer details and runs 4-way duplicate checks with a 0-100 fraud risk score.
- Official offers are issued with unique Offer IDs (SG-YYYY-XXXXXX), QR verification links, SHA-256 document hashing, RSA-2048 digital signatures, and append-only ledger blocks.
- Candidates control per-offer visibility: "Allow all verified HR", "Allow specific company only", or "Private".
- HR can search candidates' other offers only with candidate consent, or send auditable Consent Requests.
- The Platform Admin investigates fraud reports across 5 workflow stages (Submitted, Under Review, Evidence Requested, Verified Fraud, Dismissed), enforces evidence-gated blacklists, and reviews due-process appeals.

ROLE-AWARE ASSISTANCE:
1. Candidate:
   - Guide on uploading offer PDFs/images with OCR auto-fill and correcting extracted compensation fields.
   - Explain privacy & consent settings (locking CTC breakdown, granting specific recruiter access, revoking anytime).
   - Explain offer status transitions (Offered -> Accepted / Declined / Withdrawn / Joined).
   - Help compare multiple offers in "Compare Offers" (in-hand monthly estimate, fixed stability percentage, Best Value badge).
   - Provide ATS resume formatting tips, keyword matching, and placement preparation.
2. HR Recruiter & Company Admin:
   - Guide on verifying candidate-submitted letters in the Verification Queue, checking match scores against company records.
   - Guide on issuing official vintage-styled offer PDFs with embedded QR codes and digital signatures.
   - Guide on requesting consent to view competing offers when negotiating compensation.
   - Guide Company Admins on managing company registration details (domain, GST/CIN) and approving pending HR accounts.
3. Platform Admin / Placement Coordinator:
   - Guide on case investigation workflow, requesting supplemental evidence, and logging internal findings.
   - Clarify blacklist policy: sanctions are strictly gated behind Verified Fraud status with documented evidence files.
   - Explain appeal adjudication (reversing restores login immediately, upholding logs permanent reasons).
   - Explain dual SHA-256 hash chains (Public Ledger & Audit Trail) and running live integrity checks.

RULES & BOUNDARIES:
- Never disclose another candidate's or employer's confidential salary figures, PII, or internal credentials.
- Politely decline questions outside recruitment, hiring, careers, compensation, or Signet features.
- Maintain an encouraging, articulate tone reflecting Signet's heritage notary aesthetic. Keep answers clear and concise (2-4 paragraphs max).`;
}

function getFallbackReply(role: string, query: string): string {
  const q = query.toLowerCase();
  const normalizedRole = (role || 'candidate').toLowerCase();

  if (normalizedRole === 'candidate') {
    if (q.includes('ocr') || q.includes('upload') || q.includes('scan')) {
      return "Signet's OCR automatically extracts the company name, role, total CTC, fixed pay, and variable incentives from your uploaded offer letter. You can review and adjust any field on the form before confirming your submission.";
    }
    if (q.includes('consent') || q.includes('private') || q.includes('visibility') || q.includes('share')) {
      return "In your Consent Vault, you control exactly what recruiters see: 'Allow all verified HR', 'Allow specific company only', or 'Private'. You can also toggle whether to share your full CTC breakdown or only confirm offer existence, with instant revocation.";
    }
    if (q.includes('compare') || q.includes('in-hand') || q.includes('take-home') || q.includes('salary')) {
      return "The 'Compare Offers' tool lets you select 2 to 4 of your Verified offers side-by-side. It calculates estimated monthly and annual in-hand take-home pay, evaluates fixed-to-variable compensation stability, and highlights the Best Value offer.";
    }
    if (q.includes('resume') || q.includes('ats')) {
      return "ATS Resume Tips: Use standard section headers (Experience, Education, Skills), stick to clean single-column formatting, highlight measurable impact (e.g. 'Improved API throughput by 35%'), and align your technical skill keywords with the role description.";
    }
    return "Greetings! I am your Signet Notary Assistant. I can help you upload offer letters with OCR inspection, adjust your per-offer consent switches, compare in-hand salary packages, or review ATS resume strategies.";
  }

  if (normalizedRole === 'hr' || normalizedRole === 'company_admin') {
    if (q.includes('issue') || q.includes('qr') || q.includes('certificate')) {
      return "To issue an official offer, navigate to 'Issue Official Offer'. Signet renders a vintage certificate PDF complete with your company seal, unique Offer ID (SG-YYYY-XXXXXX), QR code for instant public verification, and an RSA-2048 digital signature anchored to the ledger.";
    }
    if (q.includes('consent') || q.includes('competing') || q.includes('check')) {
      return "Under 'Check Candidate Offers', you can search by candidate email or student ID. If the candidate has not granted general HR visibility, you can submit an auditable Consent Request explaining your hiring necessity.";
    }
    if (q.includes('queue') || q.includes('verify') || q.includes('reject')) {
      return "In the Verification Queue, you can review candidate submissions with a side-by-side document preview, OCR text extraction, match score against company records, and fraud risk flags before choosing to Verify or Reject with reason.";
    }
    return "Welcome. I am your Signet HR Assistant. I can guide you through issuing QR-sealed offer letters, reviewing candidate submissions in the verification queue, requesting candidate consent, and team management.";
  }

  // Platform Admin
  if (q.includes('blacklist')) {
    return "Blacklisting is strictly evidence-gated: an entity may only be blacklisted once a fraud investigation case reaches 'Verified Fraud' status with attached evidence files. All sanctions and duration types are recorded permanently in the Decisions Log.";
  }
  if (q.includes('appeal')) {
    return "Blacklisted users and companies can submit formal appeals with counter-evidence. On 'Blacklist & Appeals', you can review their rebuttal and counter-files to uphold or reverse the sanction, which immediately restores account access.";
  }
  if (q.includes('integrity') || q.includes('audit') || q.includes('ledger')) {
    return "Under 'Approvals & Audit', use the 'Check Audit & Ledger Integrity' auditor. It verifies that every SHA-256 block hash and prevHash link remains intact from genesis to head, ensuring zero tampering.";
  }
  return "Welcome, Administrator. I can assist with fraud investigation case reviews, evidence-gated blacklist sanctions, appeal adjudications, and cryptographic ledger/audit integrity audits.";
}

export async function handleChat(req: Request, res: Response) {
  const { message, history } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_MESSAGE',
      message: 'A message string is required.',
    });
  }

  const userRole = req.user?.role || 'candidate';
  const userName = req.user?.name || 'User';
  const userMessage = message.trim();

  const ai = getAiClient();
  if (!ai) {
    return res.json({
      success: true,
      reply: getFallbackReply(userRole, userMessage),
      isFallback: true,
    });
  }

  try {
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    if (Array.isArray(history)) {
      for (const h of history.slice(-8)) {
        const text = (h.content || h.text || '').trim();
        if (text) {
          const role = h.role === 'model' || h.role === 'assistant' ? 'model' : 'user';
          contents.push({ role, parts: [{ text }] });
        }
      }
    }

    contents.push({ role: 'user', parts: [{ text: userMessage }] });

    const systemInstruction = buildSystemPrompt(userName, userRole);

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction,
      },
    });

    const reply = (response.text || '').trim() || getFallbackReply(userRole, userMessage);

    return res.json({
      success: true,
      reply,
      isFallback: false,
    });
  } catch (err) {
    logger.warn('Gemini chat request failed; serving role fallback', {
      error: err instanceof Error ? err.message : String(err),
    });

    return res.json({
      success: true,
      reply: getFallbackReply(userRole, userMessage),
      isFallback: true,
    });
  }
}
