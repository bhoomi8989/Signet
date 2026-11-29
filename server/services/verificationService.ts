import crypto from 'crypto';
import { GoogleGenAI, Type } from '@google/genai';
import {
  FRAUD_DETECTION_THRESHOLDS,
  FRAUD_SCORE_WEIGHTS,
  ROLE_CTC_CEILINGS,
} from '../config/constants.ts';
import { env } from '../config/env.ts';
import { ICompany } from '../models/Company.ts';
import { IDuplicateFlag, IFraudReason, IOffer, Offer } from '../models/Offer.ts';
import { logger } from '../utils/logger.ts';
import { OcrExtractionResult } from './ocrService.ts';

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'protonmail.com',
  'mailinator.com',
  'tempmail.com',
  'yopmail.com',
]);

const SUSPICIOUS_CREATOR_TOOLS = [
  'photoshop',
  'canva',
  'illustrator',
  'gimp',
  'ilovepdf',
  'smallpdf',
  'sejda',
  'pdfescape',
  'foxit phantom editor',
];

/**
 * Generates a collision-checked public Offer ID in the format SG-YYYY-XXXXXX.
 */
/**
 * Generates a collision-checked public Offer ID in the format SG-YYYY-XXXXXX.
 */
export async function generateUniqueOfferId(): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 10; attempt++) {
    const token = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `SG-${year}-${token}`;
    const exists = await Offer.exists({ offerId: candidate });
    if (!exists) return candidate;
  }
  const fallback = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `SG-${year}-${fallback}`;
}

export interface DuplicateCheckInput {
  sha256Hash?: string;
  candidateEmail: string;
  companyName: string;
  role: string;
  ctc: number;
  joiningDate: Date;
  requestedOfferId?: string;
}

export interface DuplicateCheckResult {
  blocked: boolean;
  flagged: boolean;
  blockReason?: string;
  flags: IDuplicateFlag[];
}

/**
 * Performs 4-way duplicate offer detection across:
 * (a) exact SHA-256 document hash, (b) candidate + company + role uniqueness,
 * (c) fuzzy company + CTC (±5%) + joining date window (±7 days), and
 * (d) reused public Offer ID across different candidates.
 */
/**
 * Performs 4-way duplicate offer detection across:
 * (a) exact SHA-256 document hash, (b) candidate + company + role uniqueness,
 * (c) fuzzy company + CTC (±5%) + joining date window (±7 days), and
 * (d) reused public Offer ID across different candidates.
 */
export async function checkDuplicates(
  input: DuplicateCheckInput
): Promise<DuplicateCheckResult> {
  const flags: IDuplicateFlag[] = [];
  let blocked = false;
  let blockReason: string | undefined;

  // (a) Same file hash
  if (input.sha256Hash) {
    const hashMatch = await Offer.findOne({
      'document.sha256Hash': input.sha256Hash,
    }).lean();
    if (hashMatch) {
      blocked = true;
      blockReason = `Duplicate document detected: exact file hash already exists on offer ${hashMatch.offerId}`;
      flags.push({
        type: 'same_file_hash',
        matchedOfferId: hashMatch.offerId,
        matchedObjectId: hashMatch._id,
        similarityScore: 100,
        details: `Exact SHA-256 document hash matches offer ${hashMatch.offerId} (${hashMatch.companyName})`,
      });
    }
  }

  // (b) Same candidate + company + role
  const escapedCompany = input.companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedRole = input.role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactRoleMatch = await Offer.findOne({
    candidateEmail: input.candidateEmail.toLowerCase(),
    companyName: new RegExp(`^${escapedCompany}$`, 'i'),
    role: new RegExp(`^${escapedRole}$`, 'i'),
    status: { $ne: 'Rejected' },
  }).lean();

  if (exactRoleMatch) {
    blocked = true;
    blockReason =
      blockReason ||
      `Duplicate offer: candidate already has an active/pending offer ${exactRoleMatch.offerId} for ${exactRoleMatch.role} at ${exactRoleMatch.companyName}`;
    flags.push({
      type: 'same_candidate_company_role',
      matchedOfferId: exactRoleMatch.offerId,
      matchedObjectId: exactRoleMatch._id,
      similarityScore: 95,
      details: `Same candidate, company, and role found on ${exactRoleMatch.offerId}`,
    });
  }

  // (c) Fuzzy match on company + CTC (±5%) + joining date (±7 days)
  const ctcLow = input.ctc * (1 - FRAUD_DETECTION_THRESHOLDS.FUZZY_CTC_TOLERANCE);
  const ctcHigh = input.ctc * (1 + FRAUD_DETECTION_THRESHOLDS.FUZZY_CTC_TOLERANCE);
  const windowMs = FRAUD_DETECTION_THRESHOLDS.FUZZY_JOINING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const dateLow = new Date(input.joiningDate.getTime() - windowMs);
  const dateHigh = new Date(input.joiningDate.getTime() + windowMs);

  const fuzzyMatches = await Offer.find({
    companyName: new RegExp(escapedCompany, 'i'),
    ctc: { $gte: ctcLow, $lte: ctcHigh },
    joiningDate: { $gte: dateLow, $lte: dateHigh },
    status: { $ne: 'Rejected' },
  })
    .limit(FRAUD_DETECTION_THRESHOLDS.FUZZY_MATCH_LIMIT)
    .lean();

  for (const m of fuzzyMatches) {
    if (flags.some((f) => String(f.matchedObjectId) === String(m._id))) continue;
    flags.push({
      type: 'fuzzy_company_ctc_date',
      matchedOfferId: m.offerId,
      matchedObjectId: m._id,
      similarityScore: 82,
      details: `Fuzzy match with ${m.offerId}: similar company (${m.companyName}), CTC (${m.ctc}), and joining window`,
    });
  }

  // (d) Same offer ID reused by different candidates (from document OCR or input)
  if (input.requestedOfferId) {
    const idReuse = await Offer.findOne({
      offerId: input.requestedOfferId.toUpperCase(),
    }).lean();
    if (idReuse && idReuse.candidateEmail.toLowerCase() !== input.candidateEmail.toLowerCase()) {
      blocked = true;
      blockReason =
        blockReason ||
        `Offer ID ${idReuse.offerId} is already registered to a different candidate`;
      flags.push({
        type: 'reused_offer_id',
        matchedOfferId: idReuse.offerId,
        matchedObjectId: idReuse._id,
        similarityScore: 100,
        details: `Offer ID ${idReuse.offerId} already issued to another candidate`,
      });
    }
  }

  return {
    blocked,
    flagged: flags.length > 0,
    blockReason,
    flags,
  };
}

export interface RiskEvaluationInput {
  company?: ICompany | null;
  companyName: string;
  role: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningBonus: number;
  senderEmail?: string;
  source: 'hr_issued' | 'candidate_uploaded';
  ocr?: OcrExtractionResult;
  duplicateFlags: IDuplicateFlag[];
  expectedSha256?: string;
  actualSha256?: string;
}

export interface RiskEvaluationOutput {
  authenticityChecks: IOffer['authenticityChecks'];
  fraudRiskScore: number;
  fraudReasons: IFraudReason[];
  aiAnalysis: NonNullable<IOffer['aiAnalysis']>;
}

/**
 * Returns the statistical CTC outlier threshold for a given job role title.
 */
export function getRoleCtcCeiling(role: string): number {
  const r = role.toLowerCase();
  if (r.includes('intern')) return ROLE_CTC_CEILINGS.INTERN;
  if (r.includes('principal') || r.includes('staff') || r.includes('director')) {
    return ROLE_CTC_CEILINGS.EXECUTIVE;
  }
  if (r.includes('senior') || r.includes('lead') || r.includes('manager')) {
    return ROLE_CTC_CEILINGS.SENIOR;
  }
  return ROLE_CTC_CEILINGS.DEFAULT;
}

async function runOptionalAiAnalysis(context: {
  companyName: string;
  role: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  senderEmail?: string;
  ocrSnippet: string;
  ruleReasons: IFraudReason[];
  ruleScore: number;
}): Promise<NonNullable<IOffer['aiAnalysis']>> {
  const prompt = `Analyze this recruitment offer for fraud indicators.
Company: ${context.companyName}
Role: ${context.role}
CTC: ${context.ctc}
Fixed Pay: ${context.fixedPay}
Variable Pay: ${context.variablePay}
Sender Email: ${context.senderEmail || 'N/A'}
Rule-Based Signals: ${JSON.stringify(context.ruleReasons.map((r) => r.label))}
OCR Snippet: ${context.ocrSnippet.slice(0, 700)}

Return JSON with summary (1-2 sentences), aiRiskAdjustment (integer -10 to +20), and flaggedIndicators (string array).`;

  if (env.geminiApiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey: env.geminiApiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              aiRiskAdjustment: { type: Type.INTEGER },
              flaggedIndicators: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim());
      return {
        provider: 'gemini',
        summary: parsed.summary || 'Gemini verification completed.',
        aiRiskAdjustment: Math.max(-10, Math.min(20, Number(parsed.aiRiskAdjustment || 0))),
        flaggedIndicators: Array.isArray(parsed.flaggedIndicators)
          ? parsed.flaggedIndicators
          : [],
      };
    } catch (err) {
      logger.warn('Gemini AI fraud analysis failed, using rule-based analysis', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (env.anthropicApiKey) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': env.anthropicApiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-5-haiku-latest',
          max_tokens: 300,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { content?: Array<{ text?: string }> };
        const text = data.content?.[0]?.text || '';
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            provider: 'anthropic',
            summary: parsed.summary || 'Anthropic verification completed.',
            aiRiskAdjustment: Math.max(-10, Math.min(20, Number(parsed.aiRiskAdjustment || 0))),
            flaggedIndicators: Array.isArray(parsed.flaggedIndicators)
              ? parsed.flaggedIndicators
              : [],
          };
        }
      }
    } catch (err) {
      logger.warn('Anthropic AI fraud analysis failed, using rule-based analysis', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    provider: 'rule-based',
    summary:
      context.ruleScore >= FRAUD_DETECTION_THRESHOLDS.HIGH_RISK_CUTOFF
        ? 'High-risk anomalies detected by deterministic fraud scoring engine.'
        : context.ruleScore >= FRAUD_DETECTION_THRESHOLDS.MEDIUM_RISK_CUTOFF
          ? 'Moderate verification warnings flagged for reviewer inspection.'
          : 'Offer parameters and document signals fall within verified baseline thresholds.',
    aiRiskAdjustment: 0,
    flaggedIndicators: context.ruleReasons.map((r) => r.label),
  };
}

/**
 * Evaluates a recruitment offer across 8 deterministic fraud signals (hash integrity,
 * company verification, duplicate flags, compensation breakdown, role CTC outliers,
 * sender domain, OCR consistency, PDF metadata tools) plus optional AI risk adjustment.
 */
export async function evaluateOfferRisk(
  input: RiskEvaluationInput
): Promise<RiskEvaluationOutput> {
  const reasons: IFraudReason[] = [];
  const notes: string[] = [];

  // 1. Hash match check
  const hashMatch =
    !input.expectedSha256 ||
    !input.actualSha256 ||
    input.expectedSha256 === input.actualSha256;
  if (!hashMatch) {
    reasons.push({
      code: 'HASH_MISMATCH',
      label: 'File hash mismatch',
      weight: FRAUD_SCORE_WEIGHTS.HASH_MISMATCH,
      severity: 'critical',
      detail: 'Computed SHA-256 hash does not match the provided verification hash',
    });
    notes.push('SHA-256 hash mismatch detected');
  }

  // 2. Company verified check
  const companyRecordMatch = Boolean(input.company && input.company.isVerified);
  if (!input.company) {
    reasons.push({
      code: 'COMPANY_UNREGISTERED',
      label: 'Company not registered on Signet',
      weight: FRAUD_SCORE_WEIGHTS.COMPANY_UNREGISTERED,
      severity: 'medium',
      detail: `Company "${input.companyName}" has no verified employer record`,
    });
    notes.push('No verified company profile matched');
  } else if (!input.company.isVerified) {
    reasons.push({
      code: 'COMPANY_NOT_VERIFIED',
      label: 'Company not verified',
      weight: FRAUD_SCORE_WEIGHTS.COMPANY_NOT_VERIFIED,
      severity: 'medium',
      detail: `Company "${input.company.name}" verification status is ${input.company.verificationStatus}`,
    });
    notes.push('Issuing company is pending verification');
  }

  // 3. Duplicate flags scoring
  for (const flag of input.duplicateFlags) {
    if (flag.type === 'same_file_hash') {
      reasons.push({
        code: 'HASH_ALREADY_USED',
        label: 'Hash already used',
        weight: FRAUD_SCORE_WEIGHTS.HASH_ALREADY_USED,
        severity: 'critical',
        detail: flag.details,
      });
    } else if (flag.type === 'reused_offer_id') {
      reasons.push({
        code: 'REUSED_OFFER_ID',
        label: 'Offer ID reused across candidates',
        weight: FRAUD_SCORE_WEIGHTS.REUSED_OFFER_ID,
        severity: 'critical',
        detail: flag.details,
      });
    } else if (flag.type === 'fuzzy_company_ctc_date') {
      reasons.push({
        code: 'FUZZY_DUPLICATE',
        label: 'Similar offer signature detected',
        weight: FRAUD_SCORE_WEIGHTS.FUZZY_DUPLICATE,
        severity: 'medium',
        detail: flag.details,
      });
    }
  }

  // 4. Fixed + Variable + Joining Bonus vs CTC consistency
  const componentSum = input.fixedPay + input.variablePay + input.joiningBonus;
  if (
    input.ctc > 0 &&
    Math.abs(componentSum - input.ctc) / input.ctc > FRAUD_DETECTION_THRESHOLDS.CTC_BREAKDOWN_TOLERANCE
  ) {
    reasons.push({
      code: 'CTC_BREAKDOWN_MISMATCH',
      label: 'Inconsistent fixed+variable vs CTC',
      weight: FRAUD_SCORE_WEIGHTS.CTC_BREAKDOWN_MISMATCH,
      severity: 'medium',
      detail: `Fixed (${input.fixedPay}) + Variable (${input.variablePay}) + Bonus (${input.joiningBonus}) = ${componentSum}, which differs from declared CTC (${input.ctc})`,
    });
    notes.push('Compensation breakdown deviates >15% from total CTC');
  }

  // 5. CTC unusually high for role
  const ceiling = getRoleCtcCeiling(input.role);
  if (input.ctc > ceiling) {
    reasons.push({
      code: 'CTC_OUTLIER',
      label: 'CTC unusually high for role',
      weight: FRAUD_SCORE_WEIGHTS.CTC_OUTLIER,
      severity: 'high',
      detail: `Declared CTC ${input.ctc} exceeds expected benchmark ceiling (${ceiling}) for "${input.role}"`,
    });
    notes.push('Compensation flagged as statistical outlier for role');
  }

  // 6. Suspicious sender domain
  if (input.senderEmail) {
    const domain = input.senderEmail.split('@')[1]?.toLowerCase() || '';
    if (FREE_EMAIL_DOMAINS.has(domain)) {
      reasons.push({
        code: 'SUSPICIOUS_SENDER_DOMAIN',
        label: 'Suspicious sender domain',
        weight: FRAUD_SCORE_WEIGHTS.SUSPICIOUS_SENDER_DOMAIN,
        severity: 'high',
        detail: `Offer sender email uses free public domain "${domain}" instead of corporate domain`,
      });
      notes.push(`Sender domain "${domain}" is a free email provider`);
    } else if (
      input.company &&
      input.company.domain &&
      domain &&
      domain !== input.company.domain.toLowerCase() &&
      !input.company.officialEmailDomains.includes(domain)
    ) {
      reasons.push({
        code: 'DOMAIN_MISMATCH',
        label: 'Sender domain does not match company domain',
        weight: FRAUD_SCORE_WEIGHTS.DOMAIN_MISMATCH,
        severity: 'high',
        detail: `Sender domain "${domain}" does not match registered domain "${input.company.domain}"`,
      });
      notes.push('Sender email domain mismatch with company record');
    }
  }

  // 7. OCR vs entered data consistency
  let ocrConsistency = true;
  if (input.ocr && input.ocr.rawText.length > 20) {
    if (
      input.ocr.ctc &&
      input.ctc > 0 &&
      Math.abs(input.ocr.ctc - input.ctc) / input.ctc > FRAUD_DETECTION_THRESHOLDS.OCR_CTC_TOLERANCE
    ) {
      ocrConsistency = false;
      reasons.push({
        code: 'OCR_CTC_MISMATCH',
        label: 'OCR CTC differs from entered CTC',
        weight: FRAUD_SCORE_WEIGHTS.OCR_CTC_MISMATCH,
        severity: 'high',
        detail: `Document text extracted CTC ${input.ocr.ctc} vs entered CTC ${input.ctc}`,
      });
      notes.push('OCR compensation mismatch');
    }
    if (
      input.ocr.company &&
      !input.ocr.company.toLowerCase().includes(input.companyName.toLowerCase().slice(0, 4)) &&
      !input.companyName.toLowerCase().includes(input.ocr.company.toLowerCase().slice(0, 4))
    ) {
      ocrConsistency = false;
      reasons.push({
        code: 'OCR_COMPANY_MISMATCH',
        label: 'OCR company differs from entered company',
        weight: FRAUD_SCORE_WEIGHTS.OCR_COMPANY_MISMATCH,
        severity: 'high',
        detail: `Document states "${input.ocr.company}" vs entered "${input.companyName}"`,
      });
      notes.push('OCR company name mismatch');
    }
  }

  // 8. PDF Metadata tampering check
  let metadataCheck = true;
  if (input.ocr?.metadata && typeof input.ocr.metadata === 'object') {
    const infoStr = JSON.stringify(input.ocr.metadata).toLowerCase();
    const matchedTool = SUSPICIOUS_CREATOR_TOOLS.find((tool) => infoStr.includes(tool));
    if (matchedTool) {
      metadataCheck = false;
      reasons.push({
        code: 'METADATA_EDIT_TOOL',
        label: 'Suspicious PDF editing metadata detected',
        weight: FRAUD_SCORE_WEIGHTS.METADATA_EDIT_TOOL,
        severity: 'high',
        detail: `Document metadata indicates modification with "${matchedTool}"`,
      });
      notes.push(`Document metadata references editing tool: ${matchedTool}`);
    }
  }

  const baseScore = Math.min(
    FRAUD_DETECTION_THRESHOLDS.MAX_SCORE,
    reasons.reduce((sum, r) => sum + r.weight, 0)
  );

  const aiAnalysis = await runOptionalAiAnalysis({
    companyName: input.companyName,
    role: input.role,
    ctc: input.ctc,
    fixedPay: input.fixedPay,
    variablePay: input.variablePay,
    senderEmail: input.senderEmail,
    ocrSnippet: input.ocr?.rawText || '',
    ruleReasons: reasons,
    ruleScore: baseScore,
  });

  const finalScore = Math.max(
    FRAUD_DETECTION_THRESHOLDS.MIN_SCORE,
    Math.min(FRAUD_DETECTION_THRESHOLDS.MAX_SCORE, baseScore + (aiAnalysis.aiRiskAdjustment || 0))
  );

  return {
    authenticityChecks: {
      hashMatch,
      ocrConsistency,
      metadataCheck,
      companyRecordMatch,
      notes,
    },
    fraudRiskScore: finalScore,
    fraudReasons: reasons,
    aiAnalysis,
  };
}
