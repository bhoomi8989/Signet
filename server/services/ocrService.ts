import { PDFParse } from 'pdf-parse';
import { createWorker } from 'tesseract.js';
import { logger } from '../utils/logger.ts';

export interface OcrExtractionResult {
  rawText: string;
  company?: string;
  role?: string;
  ctc?: number;
  fixedPay?: number;
  variablePay?: number;
  joiningDate?: string;
  offerIdFound?: string;
  confidence: number;
  engine: 'pdf-parse' | 'tesseract' | 'none';
  metadata: Record<string, unknown>;
}

function parseAmount(raw: string): number | undefined {
  const cleaned = raw.replace(/[,₹$\s]/g, '').toLowerCase();
  const lpaMatch = cleaned.match(/([\d.]+)\s*(lpa|lac|lakh|lakhs)/);
  if (lpaMatch) {
    const val = parseFloat(lpaMatch[1]);
    return Number.isFinite(val) ? Math.round(val * 100000) : undefined;
  }
  const num = parseFloat(cleaned.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return undefined;
  // If value is small like 18 and context mentions LPA, handled above; otherwise raw INR/USD amount
  return Math.round(num);
}

export function extractFieldsFromText(text: string): Omit<
  OcrExtractionResult,
  'rawText' | 'confidence' | 'engine' | 'metadata'
> {
  const normalized = text.replace(/\r/g, '\n');

  const offerIdMatch = normalized.match(/SG-\d{4}-[A-Z0-9]{4,10}/i);

  const companyMatch = normalized.match(
    /(?:Company|Organization|Employer|From|Issued\s+by)\s*[:\-]\s*([^\n]{2,80})/i
  );

  const roleMatch = normalized.match(
    /(?:Role|Position|Designation|Title|Job\s+Title)\s*[:\-]\s*([^\n]{2,80})/i
  );

  const ctcMatch = normalized.match(
    /(?:Total\s+CTC|Annual\s+CTC|CTC|Total\s+Compensation|Package)\s*[:\-]?\s*(?:INR|Rs\.?|₹|\$)?\s*([\d,.]+(?:\s*(?:LPA|Lakhs?|Lac))?)/i
  );

  const fixedMatch = normalized.match(
    /(?:Fixed\s+Pay|Fixed\s+Compensation|Base\s+Salary|Basic\s+Pay|Fixed)\s*[:\-]?\s*(?:INR|Rs\.?|₹|\$)?\s*([\d,.]+(?:\s*(?:LPA|Lakhs?|Lac))?)/i
  );

  const variableMatch = normalized.match(
    /(?:Variable\s+Pay|Performance\s+Bonus|Variable|Annual\s+Bonus)\s*[:\-]?\s*(?:INR|Rs\.?|₹|\$)?\s*([\d,.]+(?:\s*(?:LPA|Lakhs?|Lac))?)/i
  );

  const joiningMatch = normalized.match(
    /(?:Joining\s+Date|Start\s+Date|Date\s+of\s+Joining|DOJ)\s*[:\-]\s*([^\n]{4,40})/i
  );

  return {
    offerIdFound: offerIdMatch ? offerIdMatch[0].toUpperCase() : undefined,
    company: companyMatch ? companyMatch[1].trim() : undefined,
    role: roleMatch ? roleMatch[1].trim() : undefined,
    ctc: ctcMatch ? parseAmount(ctcMatch[1]) : undefined,
    fixedPay: fixedMatch ? parseAmount(fixedMatch[1]) : undefined,
    variablePay: variableMatch ? parseAmount(variableMatch[1]) : undefined,
    joiningDate: joiningMatch ? joiningMatch[1].trim() : undefined,
  };
}

export async function extractDocumentData(
  buffer: Buffer,
  mimeType: string
): Promise<OcrExtractionResult> {
  if (mimeType === 'application/pdf') {
    let parser: PDFParse | null = null;
    try {
      parser = new PDFParse({ data: new Uint8Array(buffer) });
      const textResult = await parser.getText();
      let infoMetadata: Record<string, unknown> = {};
      try {
        const infoResult = await parser.getInfo();
        infoMetadata = {
          totalPages: infoResult.total,
          info: infoResult.info || {},
        };
      } catch {
        infoMetadata = {};
      }

      const rawText = (textResult.text || '').trim();
      const parsed = extractFieldsFromText(rawText);

      return {
        rawText,
        ...parsed,
        confidence: rawText.length > 30 ? 0.92 : 0.35,
        engine: 'pdf-parse',
        metadata: infoMetadata,
      };
    } catch (err) {
      logger.warn('PDF text extraction fallback triggered', {
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        rawText: '',
        confidence: 0,
        engine: 'none',
        metadata: { parseError: err instanceof Error ? err.message : 'PDF parse failed' },
      };
    } finally {
      if (parser) {
        await parser.destroy().catch(() => undefined);
      }
    }
  }

  if (mimeType === 'image/png' || mimeType === 'image/jpeg') {
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker('eng');
      const result = await worker.recognize(buffer);
      const rawText = (result.data?.text || '').trim();
      const confidence =
        typeof result.data?.confidence === 'number'
          ? Math.min(1, Math.max(0, result.data.confidence / 100))
          : 0.5;
      const parsed = extractFieldsFromText(rawText);
      return {
        rawText,
        ...parsed,
        confidence,
        engine: 'tesseract',
        metadata: { ocrConfidence: result.data?.confidence ?? null },
      };
    } catch (err) {
      logger.warn('Tesseract OCR fallback triggered', {
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        rawText: '',
        confidence: 0,
        engine: 'none',
        metadata: { ocrError: err instanceof Error ? err.message : 'OCR failed' },
      };
    } finally {
      if (worker) {
        await worker.terminate().catch(() => undefined);
      }
    }
  }

  return {
    rawText: '',
    confidence: 0,
    engine: 'none',
    metadata: {},
  };
}
