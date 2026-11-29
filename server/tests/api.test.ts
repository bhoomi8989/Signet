import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createApp } from '../app.ts';
import { connectDatabase, disconnectDatabase } from '../config/db.ts';
import { Offer } from '../models/Offer.ts';
import { seedDatabase } from '../seeds/seedData.ts';
import { ensureStorageDir } from '../services/encryptionService.ts';
import { initSignatureKeys } from '../services/signatureService.ts';

function buildMinimalPdf(textContent: string): Buffer {
  const escaped = textContent.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const lines = escaped.split('\n');
  const textOps = lines
    .map((line, idx) => `${idx === 0 ? '' : '0 -16 Td '}(${line}) Tj`)
    .join('\n');
  const streamContent = `BT\n/F1 12 Tf\n50 750 Td\n${textOps}\nET\n`;

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n'
  );
  objects.push(
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}endstream\nendobj\n`
  );
  objects.push(
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

async function reqJson(
  baseUrl: string,
  endpoint: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; data: Record<string, any> }> {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as Record<string, any>;
  return { status: res.status, data };
}

async function reqMultipart(
  baseUrl: string,
  endpoint: string,
  fields: Record<string, string>,
  file: { fieldName?: string; name: string; mimeType: string; buffer: Buffer },
  token: string,
  method = 'POST'
): Promise<{ status: number; data: Record<string, any> }> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimeType });
  form.append(file.fieldName || 'document', blob, file.name);

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: form,
  });
  const data = (await res.json()) as Record<string, any>;
  return { status: res.status, data };
}

async function runTests() {
  let server: http.Server | null = null;
  let passed = 0;

  const check = (name: string, fn: () => Promise<void> | void) =>
    Promise.resolve()
      .then(fn)
      .then(() => {
        passed++;
        console.log(`  [PASS] ${name}`);
      });

  try {
    await ensureStorageDir();
    await initSignatureKeys();
    await connectDatabase();

    const app = createApp();
    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral port');
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    console.log(`\nRunning Signet Phase 1 + Phase 2 API Integration Tests on ${baseUrl}\n`);

    let platformAdminToken = '';
    let companyAdminToken = '';
    let companyId = '';
    let hrToken = '';
    let hrUserId = '';
    let candidateToken = '';
    let candidateId = '';
    let otherCompanyAdminToken = '';
    let otherHrToken = '';
    let otherHrId = '';
    let verifiedOfferId = '';
    let verifiedOfferCode = '';
    let candidateOfferCode = '';
    let generatedPdfOfferCode = '';
    let consentRequestId = '';
    let consentGrantId = '';
    let blacklistEntryId = '';
    let appealId = '';
    let fraudReportId = '';

    const samplePdf = buildMinimalPdf(
      'Company: Acme Technologies\nRole: Software Engineer\nTotal CTC: 1800000\nFixed Pay: 1500000\nVariable Pay: 300000\nJoining Date: 2026-07-01'
    );
    const samplePdfSha256 = crypto.createHash('sha256').update(samplePdf).digest('hex');

    await check('1. GET /api/health returns healthy status and RSA keyId', async () => {
      const res = await reqJson(baseUrl, '/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.data.success, true);
      assert.equal(res.data.dbConnected, true);
      assert.ok(res.data.rsaKeyId.startsWith('sg-rsa-'));
    });

    await check('2. Register Platform Admin, Company Admin, Candidate, and Pending HR', async () => {
      const pa = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Platform Coordinator',
          email: 'admin@signet.edu',
          password: 'Password123!',
          role: 'platform_admin',
        },
      });
      assert.equal(pa.status, 201);
      platformAdminToken = pa.data.token;

      const ca = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Acme Admin',
          email: 'ca@acmetech.com',
          password: 'Password123!',
          role: 'company_admin',
          companyName: 'Acme Technologies',
          companyDomain: 'acmetech.com',
        },
      });
      assert.equal(ca.status, 201);
      companyAdminToken = ca.data.token;
      companyId = ca.data.user.companyId;
      assert.ok(companyId);

      const cand = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Aarav Sharma',
          email: 'aarav@student.edu',
          password: 'Password123!',
          role: 'candidate',
          studentId: 'CS2026-042',
          university: 'IIT Delhi',
          graduationYear: 2026,
        },
      });
      assert.equal(cand.status, 201);
      candidateToken = cand.data.token;
      candidateId = cand.data.user.id;

      const hr = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Priya HR',
          email: 'priya.hr@acmetech.com',
          password: 'Password123!',
          role: 'hr',
          companyId,
        },
      });
      assert.equal(hr.status, 201);
      assert.equal(hr.data.user.hrVerificationStatus, 'pending');
      hrToken = hr.data.token;
      hrUserId = hr.data.user.id;
    });

    await check('3. NoSQL operator injection payload is blocked cleanly', async () => {
      const res = await reqJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: { $gt: '' }, password: 'Password123!' },
      });
      assert.equal(res.status, 400);
      assert.equal(res.data.code, 'VALIDATION_ERROR');
    });

    await check('4. Pending HR is blocked from issuing offers until approved', async () => {
      const res = await reqMultipart(
        baseUrl,
        '/api/offers',
        {
          candidateEmail: 'aarav@student.edu',
          candidateName: 'Aarav Sharma',
          role: 'Software Engineer',
          ctc: '1800000',
          fixedPay: '1500000',
          variablePay: '300000',
          joiningDate: '2026-07-01',
          validUntil: '2027-07-01',
        },
        { name: 'offer.pdf', mimeType: 'application/pdf', buffer: samplePdf },
        hrToken
      );
      assert.equal(res.status, 403);
      assert.equal(res.data.code, 'HR_VERIFICATION_PENDING');
    });

    await check('5. Platform Admin verifies company & Company Admin updates GST/CIN and approves HR', async () => {
      const compUpdate = await reqJson(baseUrl, `/api/companies/${companyId}`, {
        method: 'PUT',
        token: companyAdminToken,
        body: {
          gstNumber: '29AABCA1234F1Z5',
          cinNumber: 'U72900KA2019PTC124567',
          registrationNumber: 'REG-2026-01',
        },
      });
      assert.equal(compUpdate.status, 200);
      assert.equal(compUpdate.data.company.gstNumber, '29AABCA1234F1Z5');

      const compRes = await reqJson(baseUrl, `/api/companies/${companyId}/verify`, {
        method: 'PATCH',
        token: platformAdminToken,
        body: { verificationStatus: 'verified' },
      });
      assert.equal(compRes.status, 200);
      assert.equal(compRes.data.company.isVerified, true);

      const hrRes = await reqJson(baseUrl, `/api/auth/hr/${hrUserId}/verify`, {
        method: 'PATCH',
        token: companyAdminToken,
        body: { status: 'approved' },
      });
      assert.equal(hrRes.status, 200);
      assert.equal(hrRes.data.user.hrVerificationStatus, 'approved');
    });

    await check('6. Spoofed PDF magic bytes are rejected by upload security', async () => {
      const fakePdf = Buffer.from('NOT_A_REAL_PDF_FILE');
      const res = await reqMultipart(
        baseUrl,
        '/api/offers',
        {
          candidateEmail: 'aarav@student.edu',
          candidateName: 'Aarav Sharma',
          role: 'Software Engineer',
          ctc: '1800000',
          fixedPay: '1500000',
          variablePay: '300000',
          joiningDate: '2026-07-01',
          validUntil: '2027-07-01',
        },
        { name: 'fake.pdf', mimeType: 'application/pdf', buffer: fakePdf },
        hrToken
      );
      assert.equal(res.status, 400);
      assert.equal(res.data.code, 'FILE_SIGNATURE_MISMATCH');
    });

    await check('7. Approved HR issues offer -> OCR, AES-256 storage, RSA signature, Ledger block', async () => {
      const res = await reqMultipart(
        baseUrl,
        '/api/offers',
        {
          candidateEmail: 'aarav@student.edu',
          candidateName: 'Aarav Sharma',
          role: 'Software Engineer',
          ctc: '1800000',
          fixedPay: '1500000',
          variablePay: '300000',
          joiningDate: '2026-07-01',
          validUntil: '2027-07-01',
        },
        { name: 'acme_offer.pdf', mimeType: 'application/pdf', buffer: samplePdf },
        hrToken
      );
      assert.equal(res.status, 201);
      const offer = res.data.offer;
      verifiedOfferId = offer._id;
      verifiedOfferCode = offer.offerId;
      assert.match(offer.offerId, /^SG-\d{4}-[A-F0-9]{6}$/);
      assert.equal(offer.status, 'Verified');
      assert.equal(offer.document.sha256Hash, samplePdfSha256);
      assert.ok(offer.digitalSignature.signature);
      assert.equal(offer.ledgerBlockIndex, 0);

      const encBytes = await fs.readFile(offer.document.encryptedPath);
      assert.equal(encBytes.subarray(0, 4).toString('ascii') === '%PDF', false);
      assert.equal(offer.document.encryptedPath.includes('public'), false);
    });

    await check('8. Duplicate file hash submission is blocked with matching record', async () => {
      const res = await reqMultipart(
        baseUrl,
        '/api/offers',
        {
          candidateEmail: 'other@student.edu',
          candidateName: 'Other Student',
          role: 'Analyst',
          ctc: '1200000',
          fixedPay: '1000000',
          variablePay: '200000',
          joiningDate: '2026-08-01',
          validUntil: '2027-08-01',
        },
        { name: 'reused.pdf', mimeType: 'application/pdf', buffer: samplePdf },
        hrToken
      );
      assert.equal(res.status, 409);
      assert.equal(res.data.code, 'DUPLICATE_OFFER');
      assert.equal(res.data.details.matchingRecords[0].type, 'same_file_hash');
      assert.equal(res.data.details.matchingRecords[0].matchedOfferId, verifiedOfferCode);
    });

    await check('9. Candidate OCR pre-fill + anomalous offer submission triggers Fraud Risk Score', async () => {
      const weirdPdf = buildMinimalPdf(
        'Company: Unverified Startup\nRole: Junior Developer\nTotal CTC: 9500000\nFixed Pay: 4000000'
      );
      const prefillRes = await reqMultipart(
        baseUrl,
        '/api/offers/ocr-prefill',
        {},
        { name: 'prefill.pdf', mimeType: 'application/pdf', buffer: weirdPdf },
        candidateToken
      );
      assert.equal(prefillRes.status, 200);
      assert.equal(prefillRes.data.prefill.ctc, 9500000);
      assert.equal(prefillRes.data.prefill.role, 'Junior Developer');

      const res = await reqMultipart(
        baseUrl,
        '/api/offers',
        {
          candidateEmail: 'aarav@student.edu',
          candidateName: 'Aarav Sharma',
          companyName: 'Unverified Startup LLC',
          role: 'Junior Developer',
          ctc: '9500000',
          fixedPay: '4000000',
          variablePay: '500000',
          senderEmail: 'offer.desk@gmail.com',
          joiningDate: '2026-09-01',
          validUntil: '2027-09-01',
        },
        { name: 'startup_offer.pdf', mimeType: 'application/pdf', buffer: weirdPdf },
        candidateToken
      );
      assert.equal(res.status, 201);
      candidateOfferCode = res.data.offer.offerId;
      assert.equal(res.data.offer.status, 'Pending Verification');
      assert.ok(res.data.offer.fraudRiskScore >= 60);
    });

    await check('10. Platform Admin approves pending offer -> signs & appends Ledger block', async () => {
      const res = await reqJson(baseUrl, `/api/offers/${candidateOfferCode}/status`, {
        method: 'PATCH',
        token: platformAdminToken,
        body: { status: 'Verified' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.data.offer.status, 'Verified');
      assert.equal(res.data.offer.ledgerBlockIndex, 1);
    });

    await check('11. Candidate profile, resume upload/download, and lifecycle status tracking', async () => {
      const resumePdf = buildMinimalPdf('Aarav Sharma Resume - IIT Delhi CSE');
      const profRes = await reqMultipart(
        baseUrl,
        '/api/candidate/profile',
        {
          college: 'IIT Delhi',
          branch: 'Computer Science',
          skills: 'TypeScript,React,Node.js',
          phone: '+91-9999900000',
        },
        { fieldName: 'resume', name: 'resume.pdf', mimeType: 'application/pdf', buffer: resumePdf },
        candidateToken,
        'PUT'
      );
      assert.equal(profRes.status, 200);
      assert.equal(profRes.data.profile.college, 'IIT Delhi');
      assert.deepEqual(profRes.data.profile.skills, ['TypeScript', 'React', 'Node.js']);

      const dlResume = await fetch(`${baseUrl}/api/candidate/resume`, {
        headers: { Authorization: `Bearer ${candidateToken}` },
      });
      assert.equal(dlResume.status, 200);
      assert.equal(Buffer.from(await dlResume.arrayBuffer()).length, resumePdf.length);

      // Update candidate lifecycle status
      const statusRes = await reqJson(
        baseUrl,
        `/api/offers/${verifiedOfferCode}/candidate-status`,
        {
          method: 'PATCH',
          token: candidateToken,
          body: { candidateStatus: 'Accepted', note: 'Excited to join!' },
        }
      );
      assert.equal(statusRes.status, 200);
      assert.equal(statusRes.data.offer.candidateStatus, 'Accepted');
      assert.ok(statusRes.data.offer.statusHistory.length >= 2);
    });

    await check('12. HR Official PDFKit+QR generation, verification queue, check candidate other offers, bulk CSV & records export', async () => {
      // Issue offer WITHOUT file -> server generates official PDFKit PDF with QR code
      const issuedRes = await reqJson(baseUrl, '/api/offers', {
        method: 'POST',
        token: hrToken,
        body: {
          candidateEmail: 'aarav@student.edu',
          candidateName: 'Aarav Sharma',
          role: 'Platform Engineer',
          location: 'Bengaluru',
          ctc: 2100000,
          fixedPay: 1700000,
          variablePay: 300000,
          joiningBonus: 100000,
          joiningDate: '2026-08-15',
          validUntil: '2027-08-15',
        },
      });
      assert.equal(issuedRes.status, 201);
      generatedPdfOfferCode = issuedRes.data.offer.offerId;
      assert.equal(issuedRes.data.offer.status, 'Verified');
      assert.ok(issuedRes.data.offer.document.sha256Hash);

      const dlOfficial = await fetch(`${baseUrl}/api/offers/${generatedPdfOfferCode}/document`, {
        headers: { Authorization: `Bearer ${candidateToken}` },
      });
      assert.equal(dlOfficial.status, 200);
      const pdfBytes = Buffer.from(await dlOfficial.arrayBuffer());
      assert.equal(pdfBytes.subarray(0, 4).toString('ascii'), '%PDF');

      // Setup Beta Corp + Beta HR
      const ca2 = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Beta Admin',
          email: 'ca@betacorp.io',
          password: 'Password123!',
          role: 'company_admin',
          companyName: 'Beta Corp',
          companyDomain: 'betacorp.io',
        },
      });
      otherCompanyAdminToken = ca2.data.token;
      const hr2 = await reqJson(baseUrl, '/api/auth/register', {
        method: 'POST',
        body: {
          name: 'Beta HR',
          email: 'hr@betacorp.io',
          password: 'Password123!',
          role: 'hr',
          companyId: ca2.data.user.companyId,
        },
      });
      otherHrToken = hr2.data.token;
      otherHrId = hr2.data.user.id;
      await reqJson(baseUrl, `/api/auth/hr/${otherHrId}/verify`, {
        method: 'PATCH',
        token: otherCompanyAdminToken,
        body: { status: 'approved' },
      });

      // Check candidate other offers -> private by default ("Candidate has not shared this")
      const checkPrivate = await reqJson(
        baseUrl,
        '/api/hr/candidate-offers?query=aarav@student.edu',
        { token: otherHrToken }
      );
      assert.equal(checkPrivate.status, 200);
      assert.ok(
        checkPrivate.data.offers.every((o: { hasConsent: boolean }) => o.hasConsent === false)
      );
      assert.equal(checkPrivate.data.offers[0].message, 'Candidate has not shared this');

      // Candidate updates per-offer consent settings to all_verified_hr with CTC breakdown
      const settingsRes = await reqJson(
        baseUrl,
        `/api/consent/offers/${generatedPdfOfferCode}/settings`,
        {
          method: 'PUT',
          token: candidateToken,
          body: {
            mode: 'all_verified_hr',
            allowedCompanyIds: [],
            visibility: {
              existence: true,
              company: true,
              role: true,
              ctcBreakdown: true,
              documentDownload: false,
            },
          },
        }
      );
      assert.equal(settingsRes.status, 200);

      const checkShared = await reqJson(
        baseUrl,
        '/api/hr/candidate-offers?query=aarav@student.edu',
        { token: otherHrToken }
      );
      assert.equal(checkShared.status, 200);
      const sharedEntry = checkShared.data.offers.find(
        (o: { offerId: string }) => o.offerId === generatedPdfOfferCode
      );
      assert.equal(sharedEntry.hasConsent, true);
      assert.equal(sharedEntry.ctc, 2100000);

      // Candidate role cannot access HR check-candidate endpoint
      const deniedCand = await reqJson(
        baseUrl,
        '/api/hr/candidate-offers?query=aarav@student.edu',
        { token: candidateToken }
      );
      assert.equal(deniedCand.status, 403);

      // Bulk CSV preview (1 valid, 1 invalid) + confirm
      const csvSample = [
        'candidateName,candidateEmail,role,ctc,fixedPay,variablePay,joiningDate,validUntil',
        'Rohan Verma,rohan.v@student.edu,Backend Engineer,1900000,1600000,300000,2026-08-01,2027-08-01',
        'Bad Row,not-an-email,Analyst,1000,1000,0,2026-08-01,2027-08-01',
      ].join('\n');

      const previewRes = await reqJson(baseUrl, '/api/hr/offers/bulk/preview', {
        method: 'POST',
        token: hrToken,
        body: { csvText: csvSample },
      });
      assert.equal(previewRes.status, 200);
      assert.equal(previewRes.data.validCount, 1);
      assert.equal(previewRes.data.errorCount, 1);

      const confirmRes = await reqJson(baseUrl, '/api/hr/offers/bulk/confirm', {
        method: 'POST',
        token: hrToken,
        body: { rows: previewRes.data.validRows },
      });
      assert.equal(confirmRes.status, 201);
      assert.equal(confirmRes.data.createdCount, 1);

      // Company records + CSV export
      const recRes = await reqJson(baseUrl, '/api/hr/records?page=1&limit=10', {
        token: hrToken,
      });
      assert.equal(recRes.status, 200);
      assert.ok(recRes.data.total >= 3);

      const exportRes = await fetch(`${baseUrl}/api/hr/records/export`, {
        headers: { Authorization: `Bearer ${hrToken}` },
      });
      assert.equal(exportRes.status, 200);
      const csvOut = await exportRes.text();
      assert.ok(csvOut.includes('Offer ID'));
    });

    await check('13. Consent Request/Grant/Revoke & Notifications unread count', async () => {
      const reqRes = await reqJson(baseUrl, '/api/consent/requests', {
        method: 'POST',
        token: otherHrToken,
        body: {
          offerId: verifiedOfferCode,
          requestedScope: ['basic_verification', 'compensation_details', 'document_download'],
          reason: 'Verify competing offer for compensation match',
        },
      });
      assert.equal(reqRes.status, 201);
      consentRequestId = reqRes.data.consentRequest._id;

      // Candidate checks unread notification count
      const notifCount = await reqJson(baseUrl, '/api/notifications/unread-count', {
        token: candidateToken,
      });
      assert.equal(notifCount.status, 200);
      assert.ok(notifCount.data.unreadCount >= 1);

      await reqJson(baseUrl, '/api/notifications/read-all', {
        method: 'PATCH',
        token: candidateToken,
      });

      const approveFull = await reqJson(
        baseUrl,
        `/api/consent/requests/${consentRequestId}/respond`,
        {
          method: 'PATCH',
          token: candidateToken,
          body: {
            decision: 'approved',
            grantedScope: ['basic_verification', 'compensation_details', 'document_download'],
          },
        }
      );
      assert.equal(approveFull.status, 200);
      consentGrantId = approveFull.data.grant._id;

      const dlRes = await fetch(`${baseUrl}/api/offers/${verifiedOfferCode}/document`, {
        headers: { Authorization: `Bearer ${otherHrToken}` },
      });
      assert.equal(dlRes.status, 200);
      const downloadedSha = crypto
        .createHash('sha256')
        .update(Buffer.from(await dlRes.arrayBuffer()))
        .digest('hex');
      assert.equal(downloadedSha, samplePdfSha256);

      await reqJson(baseUrl, `/api/consent/grants/${consentGrantId}/revoke`, {
        method: 'PATCH',
        token: candidateToken,
      });

      const dlAfterRevoke = await fetch(`${baseUrl}/api/offers/${verifiedOfferCode}/document`, {
        headers: { Authorization: `Bearer ${otherHrToken}` },
      });
      assert.equal(dlAfterRevoke.status, 403);
    });

    await check('14. Analytics overview, offer comparison, k-anonymity benchmarks & exports', async () => {
      const overview = await reqJson(baseUrl, '/api/analytics/overview', {
        token: platformAdminToken,
      });
      assert.equal(overview.status, 200);
      assert.ok(overview.data.overview.totalOffers >= 4);

      const compare = await reqJson(
        baseUrl,
        `/api/analytics/compare?offerIds=${verifiedOfferCode},${generatedPdfOfferCode}`,
        { token: candidateToken }
      );
      assert.equal(compare.status, 200);
      assert.equal(compare.data.offers.length, 2);
      assert.equal(compare.data.bestValueOfferId, generatedPdfOfferCode);

      // HR cannot compare candidate's offers
      const compareDenied = await reqJson(
        baseUrl,
        `/api/analytics/compare?offerIds=${verifiedOfferCode},${generatedPdfOfferCode}`,
        { token: otherHrToken }
      );
      assert.equal(compareDenied.status, 403);

      const benchmarks = await reqJson(baseUrl, '/api/analytics/benchmarks', {
        token: candidateToken,
      });
      assert.equal(benchmarks.status, 200);
      assert.equal(benchmarks.data.kAnonymityMinimum, 3);

      const adminSummary = await reqJson(baseUrl, '/api/analytics/admin-summary', {
        token: platformAdminToken,
      });
      assert.equal(adminSummary.status, 200);
      assert.ok(adminSummary.data.summary.totalOffers >= 4);

      const pdfExport = await fetch(`${baseUrl}/api/analytics/export?format=pdf`, {
        headers: { Authorization: `Bearer ${platformAdminToken}` },
      });
      assert.equal(pdfExport.status, 200);
      const pdfHeader = Buffer.from(await pdfExport.arrayBuffer()).subarray(0, 4).toString('ascii');
      assert.equal(pdfHeader, '%PDF');
    });

    await check('15. Public verification, Digital signature & Public Ledger explorer', async () => {
      const sigRes = await reqJson(
        baseUrl,
        `/api/offers/${verifiedOfferId}/verify-signature`,
        { method: 'POST' }
      );
      assert.equal(sigRes.status, 200);
      assert.equal(sigRes.data.valid, true);

      const pubRes = await reqJson(baseUrl, `/api/offers/public/verify/${verifiedOfferCode}`);
      assert.equal(pubRes.status, 200);
      assert.equal(pubRes.data.valid, true);
      assert.equal(pubRes.data.verification.ctc, undefined);
      assert.equal(pubRes.data.verification.candidateEmail, undefined);

      const ledgerList = await reqJson(baseUrl, '/api/ledger');
      assert.equal(ledgerList.status, 200);
      assert.equal(ledgerList.data.blocks[0].candidateEmail, undefined);

      const ledgerCheck = await reqJson(baseUrl, '/api/ledger/verify');
      assert.equal(ledgerCheck.status, 200);
      assert.equal(ledgerCheck.data.integrity.valid, true);
    });

    await check('16. Offer auto-expiration job expires outdated offers', async () => {
      await Offer.updateOne(
        { offerId: candidateOfferCode },
        { $set: { validUntil: new Date(Date.now() - 86400000) } }
      );
      const expRes = await reqJson(baseUrl, '/api/admin/expire-offers', {
        method: 'POST',
        token: platformAdminToken,
      });
      assert.equal(expRes.status, 200);
      assert.equal(expRes.data.expiredCount, 1);
    });

    await check('17. Fraud evidence workflow, Verified-Fraud-gated Blacklist, Public Registry, Decisions Log & Appeal', async () => {
      const evidPdf = buildMinimalPdf('Suspicious Email Header Evidence');
      const repRes = await reqMultipart(
        baseUrl,
        '/api/fraud-reports',
        {
          offerId: candidateOfferCode,
          targetType: 'offer',
          category: 'inflated_ctc',
          reason: 'Suspicious sender email domain and inflated package',
          evidence: 'Attached email header PDF',
        },
        { fieldName: 'evidenceFiles', name: 'evidence.pdf', mimeType: 'application/pdf', buffer: evidPdf },
        candidateToken
      );
      assert.equal(repRes.status, 201);
      assert.equal(repRes.data.report.status, 'Submitted');
      fraudReportId = repRes.data.report._id;

      // Attempting to blacklist BEFORE Verified Fraud fails
      const earlyBlacklist = await reqJson(baseUrl, '/api/blacklist', {
        method: 'POST',
        token: platformAdminToken,
        body: {
          targetType: 'user',
          userId: candidateId,
          fraudReportId,
          reason: 'Premature blacklist attempt',
        },
      });
      assert.equal(earlyBlacklist.status, 400);
      assert.equal(earlyBlacklist.data.code, 'VERIFIED_FRAUD_REQUIRED');

      // Admin marks Evidence Requested -> Reporter supplements -> Admin marks Verified Fraud
      await reqJson(baseUrl, `/api/fraud-reports/${fraudReportId}`, {
        method: 'PATCH',
        token: platformAdminToken,
        body: {
          status: 'Evidence Requested',
          requestedInfoMessage: 'Provide additional confirmation',
          internalNote: 'Initial review started',
        },
      });

      const suppRes = await reqJson(
        baseUrl,
        `/api/fraud-reports/${fraudReportId}/provide-evidence`,
        {
          method: 'POST',
          token: candidateToken,
          body: { additionalEvidence: 'Confirmed spoofed domain header' },
        }
      );
      assert.equal(suppRes.status, 200);
      assert.equal(suppRes.data.report.status, 'Under Review');

      await reqJson(baseUrl, `/api/fraud-reports/${fraudReportId}`, {
        method: 'PATCH',
        token: platformAdminToken,
        body: { status: 'Verified Fraud', resolutionNotes: 'Confirmed' },
      });

      // Now blacklist succeeds
      const blRes = await reqJson(baseUrl, '/api/blacklist', {
        method: 'POST',
        token: platformAdminToken,
        body: {
          targetType: 'user',
          userId: candidateId,
          fraudReportId,
          durationType: 'temporary',
          durationDays: 30,
          reason: 'Verified fraud test blacklist',
        },
      });
      assert.equal(blRes.status, 201);
      blacklistEntryId = blRes.data.entry._id;

      // Verified HR can read public-safe registry; candidate cannot
      const regHr = await reqJson(baseUrl, '/api/blacklist/registry', { token: hrToken });
      assert.equal(regHr.status, 200);
      assert.equal(regHr.data.registry.length, 1);

      const regCand = await reqJson(baseUrl, '/api/blacklist/registry', {
        token: candidateToken,
      });
      assert.equal(regCand.status, 403);

      // Blocked login + Appeal + Approval
      const blockedLogin = await reqJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'aarav@student.edu', password: 'Password123!' },
      });
      assert.equal(blockedLogin.status, 403);
      assert.equal(blockedLogin.data.code, 'BLACKLISTED');

      const appealRes = await reqJson(baseUrl, '/api/appeals', {
        method: 'POST',
        body: {
          blacklistEntryId,
          email: 'aarav@student.edu',
          reason: 'False positive during verification',
        },
      });
      assert.equal(appealRes.status, 201);
      appealId = appealRes.data.appeal._id;

      await reqJson(baseUrl, `/api/appeals/${appealId}`, {
        method: 'PATCH',
        token: platformAdminToken,
        body: { decision: 'approved', reviewNotes: 'Cleared upon verification' },
      });

      const okLogin = await reqJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'aarav@student.edu', password: 'Password123!' },
      });
      assert.equal(okLogin.status, 200);

      // Decisions log + Audit integrity
      const decisions = await reqJson(baseUrl, '/api/admin/decisions-log', {
        token: platformAdminToken,
      });
      assert.equal(decisions.status, 200);
      assert.ok(decisions.data.decisions.length >= 3);

      const auditCheck = await reqJson(baseUrl, '/api/audit/verify', {
        token: platformAdminToken,
      });
      assert.equal(auditCheck.status, 200);
      assert.equal(auditCheck.data.statusText, 'Audit integrity: OK');
      assert.equal(auditCheck.data.integrity.valid, true);
    });

    await check('18. Seed dataset (3 companies, 5 HRs, 15 candidates, 42 offers) + Demo logins + Benchmarks + Integrity', async () => {
      const summary = await seedDatabase({ forceReset: true, silent: true });
      assert.equal(summary.companies, 3);
      assert.equal(summary.hrUsers, 5);
      assert.equal(summary.candidates, 15);
      assert.ok(summary.offers >= 40);
      assert.equal(summary.fraudReports, 3);
      assert.equal(summary.blacklistEntries, 1);
      assert.equal(summary.appeals, 1);

      for (const email of [
        'candidate@demo.com',
        'hr@demo.com',
        'company@demo.com',
        'admin@demo.com',
      ]) {
        const loginRes = await reqJson(baseUrl, '/api/auth/login', {
          method: 'POST',
          body: { email, password: 'Demo@123' },
        });
        assert.equal(loginRes.status, 200, `Demo login failed for ${email}`);
      }

      const adminLogin = await reqJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@demo.com', password: 'Demo@123' },
      });
      const adminTok = adminLogin.data.token;

      const benchmarks = await reqJson(baseUrl, '/api/analytics/benchmarks', {
        token: adminTok,
      });
      assert.equal(benchmarks.status, 200);
      assert.ok(benchmarks.data.benchmarks.length >= 4);
      assert.ok(
        benchmarks.data.benchmarks.every((b: { sampleSize: number }) => b.sampleSize >= 3)
      );

      const [auditCheck, ledgerCheck] = await Promise.all([
        reqJson(baseUrl, '/api/audit/verify', { token: adminTok }),
        reqJson(baseUrl, '/api/ledger/verify'),
      ]);
      assert.equal(auditCheck.data.integrity.valid, true);
      assert.equal(ledgerCheck.data.integrity.valid, true);
    });

    console.log(`\nAll ${passed} Phase 1 + Phase 2 integration test suites PASSED!\n`);
  } finally {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await disconnectDatabase();
    const storageDir = process.env.STORAGE_DIR
      ? path.resolve(process.env.STORAGE_DIR)
      : path.resolve(process.cwd(), 'server', 'storage', 'encrypted_docs');
    const files = await fs.readdir(storageDir).catch(() => []);
    for (const f of files) {
      if (f.endsWith('.enc')) {
        await fs.unlink(path.join(storageDir, f)).catch(() => undefined);
      }
    }
  }
}

runTests().catch((err) => {
  console.error('\nTEST FAILURE:', err);
  process.exit(1);
});
