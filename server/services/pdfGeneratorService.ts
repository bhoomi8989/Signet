import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { env } from '../config/env.ts';

export interface OfficialOfferPdfInput {
  offerId: string;
  companyName: string;
  companyDomain?: string;
  candidateName: string;
  candidateEmail: string;
  role: string;
  department?: string;
  location?: string;
  employmentType: string;
  ctc: number;
  fixedPay: number;
  variablePay: number;
  joiningBonus: number;
  currency: string;
  joiningDate: Date;
  validUntil: Date;
  issuedAt?: Date;
}

function formatMoney(amount: number, currency: string): string {
  return `${currency} ${amount.toLocaleString('en-IN')}`;
}

export async function generateOfficialOfferPdf(
  input: OfficialOfferPdfInput
): Promise<Buffer> {
  const verifyUrl = `${env.appUrl.replace(/\/$/, '')}/verify/${input.offerId}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width: 140,
    margin: 1,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 92).fill('#0F172A');
    doc.fillColor('#10B981').fontSize(10).font('Helvetica-Bold').text('SIGNET OFFERTRUST SEAL', 48, 26);
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text(input.companyName, 48, 42);
    if (input.companyDomain) {
      doc.fillColor('#94A3B8').fontSize(10).font('Helvetica').text(`Verified Domain: ${input.companyDomain}`, 48, 68);
    }

    doc.fillColor('#E2E8F0').fontSize(10).font('Helvetica-Bold').text(`OFFER ID: ${input.offerId}`, 360, 46, {
      align: 'right',
      width: 185,
    });

    // Body
    doc.fillColor('#0F172A').fontSize(16).font('Helvetica-Bold').text('Official Letter of Employment Offer', 48, 120);
    doc.moveTo(48, 144).lineTo(547, 144).strokeColor('#CBD5E1').stroke();

    const issuedDateStr = (input.issuedAt || new Date()).toISOString().slice(0, 10);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#334155')
      .text(`Date Issued: ${issuedDateStr}`, 48, 158)
      .text(`Offer Valid Until: ${input.validUntil.toISOString().slice(0, 10)}`, 320, 158);

    doc
      .fontSize(11)
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .text(`Dear ${input.candidateName} (${input.candidateEmail}),`, 48, 188);

    doc
      .font('Helvetica')
      .fillColor('#1E293B')
      .text(
        `We are pleased to extend an official offer of employment with ${input.companyName} for the position of ${input.role}. This offer is cryptographically registered on the Signet OfferTrust portal for transparent verification.`,
        48,
        210,
        { width: 499, lineGap: 4 }
      );

    // Role & Compensation Table
    let y = 272;
    doc.rect(48, y, 499, 24).fill('#F1F5F9');
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('Role & Compensation Details', 58, y + 7);
    y += 30;

    const rows: Array<[string, string]> = [
      ['Offer Identifier', input.offerId],
      ['Company', input.companyName],
      ['Role / Designation', input.role],
      ['Department', input.department || 'Engineering / Operations'],
      ['Location', input.location || 'India'],
      ['Employment Type', input.employmentType],
      ['Joining Date', input.joiningDate.toISOString().slice(0, 10)],
      ['Total CTC (Annual)', formatMoney(input.ctc, input.currency)],
      ['Fixed Compensation', formatMoney(input.fixedPay, input.currency)],
      ['Variable Pay', formatMoney(input.variablePay, input.currency)],
      ['Joining Bonus', formatMoney(input.joiningBonus, input.currency)],
    ];

    for (const [label, value] of rows) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#475569').text(label, 58, y);
      doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A').text(value, 240, y);
      doc.moveTo(48, y + 17).lineTo(547, y + 17).strokeColor('#E2E8F0').stroke();
      y += 22;
    }

    // QR Code Verification Box
    const qrY = Math.max(y + 18, 560);
    doc.rect(48, qrY, 499, 130).strokeColor('#CBD5E1').stroke();
    doc.image(qrBuffer, 62, qrY + 12, { width: 105, height: 105 });

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#0F172A')
      .text('Cryptographic Verification Seal', 184, qrY + 18);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#334155')
      .text(
        'Scan this QR code or visit the verification URL below to confirm authenticity, issuer verification status, and immutable ledger registration without exposing private compensation data.',
        184,
        qrY + 38,
        { width: 345, lineGap: 3 }
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .fillColor('#059669')
      .text(`Verify URL: ${verifyUrl}`, 184, qrY + 86, { width: 345 });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748B')
      .text(`Signet OfferTrust Portal • Sealed. Verified. Trusted.`, 184, qrY + 106);

    doc.end();
  });
}

export async function generateAnalyticsSummaryPdf(summary: {
  generatedAt: string;
  totalOffers: number;
  verifiedOffers: number;
  verifiedRate: number;
  fraudReportsCount: number;
  blacklistedCount: number;
  pendingReviews: number;
  acceptanceRate: number;
  topRecruiters: Array<{ companyName: string; verifiedCount: number; avgCtc: number }>;
}): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 82).fill('#0F172A');
    doc.fillColor('#10B981').fontSize(10).font('Helvetica-Bold').text('SIGNET OFFERTRUST GOVERNANCE REPORT', 48, 24);
    doc.fillColor('#FFFFFF').fontSize(18).font('Helvetica-Bold').text('Platform Verification & Placement Analytics', 48, 42);

    doc.fillColor('#334155').fontSize(10).font('Helvetica').text(`Generated: ${summary.generatedAt}`, 48, 102);

    let y = 132;
    const metrics: Array<[string, string]> = [
      ['Total Offers Recorded', String(summary.totalOffers)],
      ['Verified Offers', `${summary.verifiedOffers} (${summary.verifiedRate}%)`],
      ['Candidate Acceptance Rate', `${summary.acceptanceRate}%`],
      ['Pending Verification Reviews', String(summary.pendingReviews)],
      ['Total Fraud Reports', String(summary.fraudReportsCount)],
      ['Active Blacklisted Entities', String(summary.blacklistedCount)],
    ];

    for (const [k, v] of metrics) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text(k, 48, y);
      doc.font('Helvetica').fontSize(10).fillColor('#059669').text(v, 300, y);
      doc.moveTo(48, y + 16).lineTo(547, y + 16).strokeColor('#E2E8F0').stroke();
      y += 24;
    }

    y += 18;
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0F172A').text('Top Verified Recruiters', 48, y);
    y += 22;

    for (const rec of summary.topRecruiters) {
      doc.font('Helvetica').fontSize(10).fillColor('#1E293B').text(
        `${rec.companyName} — ${rec.verifiedCount} verified offers (Avg CTC: INR ${Math.round(rec.avgCtc).toLocaleString('en-IN')})`,
        48,
        y
      );
      y += 18;
    }

    doc.end();
  });
}
