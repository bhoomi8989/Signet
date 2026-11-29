import bcrypt from 'bcryptjs';
import { Appeal } from '../models/Appeal.ts';
import { AuditLog } from '../models/AuditLog.ts';
import { BlacklistEntry } from '../models/BlacklistEntry.ts';
import { Company } from '../models/Company.ts';
import { ConsentGrant } from '../models/ConsentGrant.ts';
import { ConsentRequest } from '../models/ConsentRequest.ts';
import { FraudReport } from '../models/FraudReport.ts';
import { LedgerBlock } from '../models/LedgerBlock.ts';
import { Notification } from '../models/Notification.ts';
import { CandidateOfferStatus, IOffer, Offer, OfferStatus } from '../models/Offer.ts';
import { Resume } from '../models/Resume.ts';
import { User } from '../models/User.ts';
import { logAudit } from '../services/auditService.ts';
import { ensureStorageDir, saveEncryptedDocument } from '../services/encryptionService.ts';
import { appendLedgerBlock } from '../services/ledgerService.ts';
import { generateOfficialOfferPdf } from '../services/pdfGeneratorService.ts';
import { initSignatureKeys, signOfferHash } from '../services/signatureService.ts';
import { clearAnalyticsCache } from '../controllers/analyticsController.ts';
import { logger } from '../utils/logger.ts';

function buildQuickPdf(lines: string[]): Buffer {
  const ops = lines
    .map((l, idx) => `${idx === 0 ? '' : '0 -16 Td '}(${l.replace(/[()\\]/g, '')}) Tj`)
    .join('\n');
  const stream = `BT\n/F1 11 Tf\n48 750 Td\n${ops}\nET\n`;
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}endstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export async function seedDatabase(options: {
  forceReset?: boolean;
  silent?: boolean;
} = {}): Promise<{
  companies: number;
  hrUsers: number;
  candidates: number;
  offers: number;
  fraudReports: number;
  blacklistEntries: number;
  appeals: number;
  ledgerBlocks: number;
  auditLogs: number;
  notifications: number;
}> {
  await ensureStorageDir();
  await initSignatureKeys();

  if (!options.forceReset) {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      if (!options.silent) {
        logger.info('Database already seeded; skipping auto-seed');
      }
      return {
        companies: await Company.countDocuments(),
        hrUsers: await User.countDocuments({ role: 'hr' }),
        candidates: await User.countDocuments({ role: 'candidate' }),
        offers: await Offer.countDocuments(),
        fraudReports: await FraudReport.countDocuments(),
        blacklistEntries: await BlacklistEntry.countDocuments(),
        appeals: await Appeal.countDocuments(),
        ledgerBlocks: await LedgerBlock.countDocuments(),
        auditLogs: await AuditLog.countDocuments(),
        notifications: await Notification.countDocuments(),
      };
    }
  } else {
    await Promise.all([
      User.deleteMany({}),
      Company.deleteMany({}),
      Offer.deleteMany({}),
      ConsentGrant.deleteMany({}),
      ConsentRequest.deleteMany({}),
      Notification.deleteMany({}),
      FraudReport.deleteMany({}),
      BlacklistEntry.deleteMany({}),
      Appeal.deleteMany({}),
      AuditLog.deleteMany({}),
      LedgerBlock.deleteMany({}),
      Resume.deleteMany({}),
    ]);
  }

  const passwordHash = await bcrypt.hash('Demo@123', 10);

  // 1. Platform Admin
  const platformAdmin = await User.create({
    name: 'Dr. Kavita Rao',
    email: 'admin@demo.com',
    passwordHash,
    role: 'platform_admin',
    designation: 'Chief Placement Coordinator',
  });

  // 2. 3 Companies (verified, pending, blacklisted)
  const apexCompany = await Company.create({
    name: 'Apex Cloud Systems',
    slug: 'apex-cloud-systems',
    domain: 'apexcloud.io',
    officialEmailDomains: ['apexcloud.io', 'demo.com'],
    industry: 'Cloud Infrastructure & AI',
    website: 'https://apexcloud.io',
    registrationNumber: 'REG-KA-2019-88412',
    gstNumber: '29AABCA1234F1Z5',
    cinNumber: 'U72900KA2019PTC124567',
    domainVerified: true,
    isVerified: true,
    verificationStatus: 'verified',
    verifiedBy: platformAdmin._id,
    verifiedAt: new Date(),
    headquarters: 'Bengaluru, India',
  });

  const novafinCompany = await Company.create({
    name: 'NovaFin Labs',
    slug: 'novafin-labs',
    domain: 'novafin.in',
    officialEmailDomains: ['novafin.in'],
    industry: 'FinTech & Payments',
    website: 'https://novafin.in',
    registrationNumber: 'REG-MH-2023-44210',
    gstNumber: '27AAACN9876K1Z2',
    cinNumber: 'U65990MH2023PTC398765',
    domainVerified: true,
    isVerified: false,
    verificationStatus: 'pending',
    headquarters: 'Mumbai, India',
  });

  const phantomCompany = await Company.create({
    name: 'Phantom Tech Staffing',
    slug: 'phantom-tech-staffing',
    domain: 'phantomstaffing.biz',
    officialEmailDomains: ['phantomstaffing.biz'],
    industry: 'IT Staffing',
    website: 'https://phantomstaffing.biz',
    registrationNumber: 'REG-DL-2025-00192',
    domainVerified: false,
    isVerified: false,
    verificationStatus: 'rejected',
    isBlacklisted: true,
    blacklistReason: 'Verified fraudulent offer letters using spoofed corporate letterheads',
    headquarters: 'New Delhi, India',
  });

  // 3. Company Admins
  const companyAdmin = await User.create({
    name: 'Rohan Malhotra',
    email: 'company@demo.com',
    passwordHash,
    role: 'company_admin',
    companyId: apexCompany._id,
    hrVerificationStatus: 'approved',
    designation: 'VP Talent Acquisition',
  });

  await User.create({
    name: 'Sneha Kulkarni',
    email: 'company2@demo.com',
    passwordHash,
    role: 'company_admin',
    companyId: novafinCompany._id,
    hrVerificationStatus: 'approved',
    designation: 'Head of People',
  });

  // 4. 5 HR Users
  const hrDemo = await User.create({
    name: 'Ananya Verma',
    email: 'hr@demo.com',
    passwordHash,
    role: 'hr',
    companyId: apexCompany._id,
    hrVerificationStatus: 'approved',
    hrVerifiedBy: companyAdmin._id,
    hrVerifiedAt: new Date(),
    designation: 'Senior Technical Recruiter',
  });

  const hrApex2 = await User.create({
    name: 'Vikram Singh',
    email: 'hr.apex2@apexcloud.io',
    passwordHash,
    role: 'hr',
    companyId: apexCompany._id,
    hrVerificationStatus: 'approved',
    hrVerifiedBy: companyAdmin._id,
    hrVerifiedAt: new Date(),
    designation: 'University Relations Lead',
  });

  const hrNovafin = await User.create({
    name: 'Meera Nair',
    email: 'hr.novafin@novafin.in',
    passwordHash,
    role: 'hr',
    companyId: novafinCompany._id,
    hrVerificationStatus: 'approved',
    hrVerifiedBy: platformAdmin._id,
    hrVerifiedAt: new Date(),
    designation: 'Talent Partner',
  });

  await User.create({
    name: 'Kabir Joshi',
    email: 'hr.pending@apexcloud.io',
    passwordHash,
    role: 'hr',
    companyId: apexCompany._id,
    hrVerificationStatus: 'pending',
    designation: 'Recruiting Coordinator',
  });

  const hrPhantom = await User.create({
    name: 'Rajesh Gupta',
    email: 'hr.phantom@phantomstaffing.biz',
    passwordHash,
    role: 'hr',
    companyId: phantomCompany._id,
    hrVerificationStatus: 'approved',
    designation: 'Placement Consultant',
  });

  // 5. 15 Candidates
  const candidateNames = [
    { name: 'Aarav Mehta', email: 'candidate@demo.com', college: 'IIT Bombay', branch: 'Computer Science', skills: ['TypeScript', 'React', 'Distributed Systems', 'Node.js'] },
    { name: 'Diya Krishnan', email: 'diya.k@campus.edu', college: 'IIT Madras', branch: 'Data Science', skills: ['Python', 'SQL', 'PyTorch', 'Airflow'] },
    { name: 'Siddharth Rao', email: 'siddharth.r@campus.edu', college: 'NIT Surathkal', branch: 'Information Technology', skills: ['Go', 'Kubernetes', 'AWS', 'Terraform'] },
    { name: 'Ishita Banerjee', email: 'ishita.b@campus.edu', college: 'BITS Pilani', branch: 'Computer Science', skills: ['Java', 'Spring Boot', 'Kafka', 'PostgreSQL'] },
    { name: 'Rohan Deshmukh', email: 'rohan.d@campus.edu', college: 'IIT Delhi', branch: 'Electrical Engineering', skills: ['C++', 'Rust', 'Embedded Systems', 'Linux'] },
    { name: 'Neha Agarwal', email: 'neha.a@campus.edu', college: 'IIIT Hyderabad', branch: 'Computer Science', skills: ['React', 'Next.js', 'GraphQL', 'Python'] },
    { name: 'Arjun Kapoor', email: 'arjun.k@campus.edu', college: 'NIT Trichy', branch: 'Electronics', skills: ['Product Strategy', 'SQL', 'Figma', 'Analytics'] },
    { name: 'Pooja Iyer', email: 'pooja.i@campus.edu', college: 'VIT Vellore', branch: 'Computer Science', skills: ['Python', 'TensorFlow', 'Pandas', 'Tableau'] },
    { name: 'Karan Malhotra', email: 'karan.m@campus.edu', college: 'DTU Delhi', branch: 'Software Engineering', skills: ['Docker', 'AWS', 'CI/CD', 'Python'] },
    { name: 'Anjali Menon', email: 'anjali.m@campus.edu', college: 'NIT Calicut', branch: 'Computer Science', skills: ['TypeScript', 'MongoDB', 'Express', 'Redis'] },
    { name: 'Devansh Patel', email: 'devansh.p@campus.edu', college: 'IIT Gandhinagar', branch: 'Computer Science', skills: ['Product Management', 'A/B Testing', 'SQL'] },
    { name: 'Riya Sen', email: 'riya.s@campus.edu', college: 'Jadavpur University', branch: 'Information Technology', skills: ['React', 'Tailwind', 'Node.js', 'Jest'] },
    { name: 'Harshvardhan Tiwari', email: 'harsh.t@campus.edu', college: 'IIT Kanpur', branch: 'Mathematics & Computing', skills: ['C++', 'Quant Modeling', 'Python'] },
    { name: 'Tanvi Kulkarni', email: 'tanvi.k@campus.edu', college: 'COEP Pune', branch: 'Computer Engineering', skills: ['Java', 'Microservices', 'AWS'] },
    { name: 'Manav Choudhary', email: 'manav.c@campus.edu', college: 'NSUT Delhi', branch: 'Computer Science', skills: ['Go', 'gRPC', 'Kubernetes'] },
  ];

  const candidates = [];
  for (let i = 0; i < candidateNames.length; i++) {
    const c = candidateNames[i];
    const u = await User.create({
      name: c.name,
      email: c.email,
      passwordHash,
      role: 'candidate',
      studentId: `SG-STU-2026-${String(i + 1).padStart(3, '0')}`,
      college: c.college,
      university: c.college,
      branch: c.branch,
      department: c.branch,
      graduationYear: 2026,
      skills: c.skills,
      phone: `+91-98100${String(10000 + i).slice(-5)}`,
    });
    candidates.push(u);
  }

  // Seed sample resumes for the first 6 candidates (various ATS scores & consent)
  const sampleResumesData = [
    {
      idx: 0, // Aarav Mehta (candidate@demo.com) - ATS Ready, Consented
      score: 92,
      status: 'ATS Ready' as const,
      isSharedWithHr: true,
      text: 'Aarav Mehta\naarav@demo.com | +91-9810010000 | Bengaluru\nEDUCATION\nIIT Bombay - B.Tech Computer Science (GPA: 9.2)\nEXPERIENCE\nSoftware Engineer Intern at Apex Cloud\n- Built scalable REST APIs in TypeScript and Node.js.\n- Optimized MongoDB queries reducing latency by 40%.\nSKILLS\nTypeScript, React, Node.js, MongoDB, AWS, Git\nPROJECTS\nSignet OfferTrust Portal - Secure cryptographic verification system.',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Valid email and phone detected.' },
        { label: 'Standard Section Headings', passed: true, message: 'Found Education, Experience, Skills, Projects.' },
        { label: 'Keyword Coverage', passed: true, message: 'High density of core technical keywords.' },
        { label: 'Optimal Word Count', passed: true, message: 'Document length is optimal.' },
      ],
      tips: ['Your resume is fully ATS optimized.'],
    },
    {
      idx: 1, // Diya Krishnan - ATS Ready, Consented
      score: 85,
      status: 'ATS Ready' as const,
      isSharedWithHr: true,
      text: 'Diya Krishnan\ndiya@campus.edu | +91-9810010001 | Chennai\nEducation\nIIT Madras - Data Science\nExperience\nData Science Intern at NovaFin\n- Developed ML models using Python, PyTorch, and SQL.\nSkills\nPython, SQL, PyTorch, Airflow, Pandas\nProjects\nFraud detection pipeline using transformer models.',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Valid email and phone detected.' },
        { label: 'Standard Section Headings', passed: true, message: 'Found Education, Experience, Skills, Projects.' },
        { label: 'Keyword Coverage', passed: true, message: 'Good keyword coverage.' },
        { label: 'Optimal Word Count', passed: true, message: 'Optimal word count.' },
      ],
      tips: ['Great structure.'],
    },
    {
      idx: 2, // Siddharth Rao - ATS Ready, NOT consented
      score: 78,
      status: 'ATS Ready' as const,
      isSharedWithHr: false,
      text: 'Siddharth Rao\nsiddharth@campus.edu | +91-9810010002\nEducation\nNIT Surathkal - IT\nExperience\nCloud Engineer\n- Managed Kubernetes clusters and Terraform scripts.\nSkills\nGo, Kubernetes, AWS, Terraform\nProjects\nCloud infrastructure automation CLI.',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Valid email and phone detected.' },
        { label: 'Standard Section Headings', passed: true, message: 'Found standard sections.' },
        { label: 'Keyword Coverage', passed: true, message: 'Good keyword density.' },
        { label: 'Optimal Word Count', passed: true, message: 'Optimal length.' },
      ],
      tips: ['Enable sharing in your resume vault to let verified HR view your profile.'],
    },
    {
      idx: 3, // Ishita Banerjee - ATS Ready, Consented
      score: 88,
      status: 'ATS Ready' as const,
      isSharedWithHr: true,
      text: 'Ishita Banerjee\nishita@campus.edu | +91-9810010003\nEducation\nBITS Pilani - CS\nExperience\nBackend Developer Intern\n- Built microservices using Java and Spring Boot.\nSkills\nJava, Spring Boot, Kafka, PostgreSQL\nProjects\nReal-time event streaming processor.',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Valid email and phone detected.' },
        { label: 'Standard Section Headings', passed: true, message: 'All headings present.' },
        { label: 'Keyword Coverage', passed: true, message: 'Strong keywords.' },
        { label: 'Optimal Word Count', passed: true, message: 'Optimal length.' },
      ],
      tips: ['Excellent ATS profile.'],
    },
    {
      idx: 4, // Rohan Deshmukh - Needs Improvement (Score < 70)
      score: 55,
      status: 'Needs Improvement' as const,
      isSharedWithHr: true,
      text: 'Rohan Deshmukh\nrohan@campus.edu\nSkills: C++, Linux\nProjects: Embedded OS.',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Email present.' },
        { label: 'Standard Section Headings', passed: false, message: 'Missing standard headings.' },
        { label: 'Keyword Coverage', passed: false, message: 'Low word count and keywords.' },
        { label: 'Optimal Word Count', passed: false, message: 'Resume is too brief.' },
      ],
      tips: ['Expand resume with Education and Experience sections to reach ATS Ready status.'],
    },
    {
      idx: 5, // Neha Agarwal - Needs Improvement (Score < 70)
      score: 62,
      status: 'Needs Improvement' as const,
      isSharedWithHr: false,
      text: 'Neha Agarwal\nneha@campus.edu | +91-9810010005\nEducation: IIIT Hyderabad\nSkills: React, Python',
      checks: [
        { label: 'Contact Information', passed: true, message: 'Valid email and phone.' },
        { label: 'Standard Section Headings', passed: false, message: 'Incomplete headings.' },
        { label: 'Keyword Coverage', passed: false, message: 'Needs more project details.' },
        { label: 'Optimal Word Count', passed: false, message: 'Brief text length.' },
      ],
      tips: ['Add detailed project descriptions and internship experience.'],
    },
  ];

  for (const item of sampleResumesData) {
    const cand = candidates[item.idx];
    const dummyPdf = buildQuickPdf(item.text.split('\n'));
    const fileName = `${cand.name.replace(/\s+/g, '_')}_Resume.pdf`;
    const encrypted = await saveEncryptedDocument(
      dummyPdf,
      `RES-${String(cand._id).slice(-6).toUpperCase()}`,
      fileName
    );

    await Resume.create({
      candidateId: cand._id,
      originalName: fileName,
      encryptedPath: encrypted.encryptedPath,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      sha256Hash: encrypted.sha256Hash,
      fileSize: dummyPdf.length,
      mimeType: 'application/pdf',
      extractedText: item.text,
      atsScore: item.score,
      status: item.status,
      checks: item.checks,
      tips: item.tips,
      isSharedWithHr: item.isSharedWithHr,
    });
  }

  // 6. 42 Offers across all statuses + 2 duplicates
  const roles = [
    { role: 'Software Engineer', baseCtc: 2200000, dept: 'Core Platform' },
    { role: 'Data Analyst', baseCtc: 1450000, dept: 'Data & Insights' },
    { role: 'Product Manager', baseCtc: 2600000, dept: 'Product' },
    { role: 'Cloud DevOps Engineer', baseCtc: 1950000, dept: 'Infrastructure' },
  ];
  const locations = ['Bengaluru', 'Hyderabad', 'Mumbai', 'Pune', 'Gurugram'];

  const createdOffers: IOffer[] = [];
  const now = Date.now();

  for (let i = 0; i < 42; i++) {
    const cand = candidates[i % candidates.length];
    const roleMeta = roles[i % roles.length];
    const isApex = i % 3 !== 2;
    const comp = isApex ? apexCompany : novafinCompany;
    const issuer = isApex ? (i % 2 === 0 ? hrDemo : hrApex2) : hrNovafin;
    const formattedOfferId = `SG-2026-${(1000 + i).toString(16).toUpperCase().padStart(6, '0')}`;

    let status: OfferStatus = 'Verified';
    let candStatus: CandidateOfferStatus = 'Offered';
    let riskScore = 8 + (i % 12);
    let source: 'hr_issued' | 'candidate_uploaded' = i % 4 === 3 ? 'candidate_uploaded' : 'hr_issued';

    if (i >= 28 && i < 34) {
      status = 'Pending Verification';
      riskScore = 38 + (i % 25);
      source = 'candidate_uploaded';
    } else if (i >= 34 && i < 38) {
      status = 'Rejected';
      candStatus = 'Declined';
      riskScore = 76;
      source = 'candidate_uploaded';
    } else if (i >= 38) {
      status = 'Expired';
      riskScore = 15;
    } else {
      // Verified distribution across candidate lifecycle statuses
      const cycle: CandidateOfferStatus[] = ['Offered', 'Accepted', 'Joined', 'Declined', 'Withdrawn'];
      candStatus = cycle[i % cycle.length];
    }

    // Ensure demo candidate has 4 strong Verified offers for comparison & consent demo
    if (i < 4) {
      status = 'Verified';
      candStatus = i === 0 ? 'Accepted' : 'Offered';
      source = 'hr_issued';
      riskScore = 6;
    }

    const ctc = roleMeta.baseCtc + (i % 5) * 150000;
    const fixedPay = Math.round(ctc * 0.8);
    const variablePay = Math.round(ctc * 0.15);
    const joiningBonus = ctc - fixedPay - variablePay;
    const createdAt = new Date(now - (42 - i) * 3 * 24 * 60 * 60 * 1000);
    const joiningDate = new Date(now + (60 + i * 2) * 24 * 60 * 60 * 1000);
    const validUntil =
      status === 'Expired'
        ? new Date(now - 5 * 24 * 60 * 60 * 1000)
        : new Date(now + 90 * 24 * 60 * 60 * 1000);

    // Generate full PDFKit QR PDF for the first 4 demo offers, quick valid PDF for remaining 38
    const pdfBuf =
      i < 4
        ? await generateOfficialOfferPdf({
            offerId: formattedOfferId,
            companyName: comp.name,
            companyDomain: comp.domain,
            candidateName: cand.name,
            candidateEmail: cand.email,
            role: roleMeta.role,
            department: roleMeta.dept,
            location: locations[i % locations.length],
            employmentType: 'Full-Time',
            ctc,
            fixedPay,
            variablePay,
            joiningBonus,
            currency: 'INR',
            joiningDate,
            validUntil,
            issuedAt: createdAt,
          })
        : buildQuickPdf([
            `Offer ID: ${formattedOfferId}`,
            `Company: ${comp.name}`,
            `Candidate: ${cand.name}`,
            `Role: ${roleMeta.role}`,
            `Total CTC: INR ${ctc}`,
          ]);

    const savedDoc = await saveEncryptedDocument(pdfBuf, formattedOfferId, `${formattedOfferId}.pdf`);

    let digitalSignature;
    if (status === 'Verified') {
      digitalSignature = await signOfferHash({
        offerId: formattedOfferId,
        documentHash: savedDoc.sha256Hash,
        candidateEmail: cand.email,
        companyName: comp.name,
        role: roleMeta.role,
        ctc,
      });
    }

    const duplicateFlags = [];
    if (i === 30 || i === 35) {
      duplicateFlags.push({
        type: 'fuzzy_company_ctc_date' as const,
        matchedOfferId: createdOffers[0]?.offerId || 'SG-2026-0003E8',
        matchedObjectId: createdOffers[0]?._id,
        similarityScore: 86,
        details: `Flagged duplicate signature: similar CTC & joining window with ${createdOffers[0]?.offerId || 'existing offer'}`,
      });
    }

    const offer: IOffer = await Offer.create({
      offerId: formattedOfferId,
      candidateId: cand._id,
      candidateEmail: cand.email,
      candidateName: cand.name,
      companyId: comp._id,
      companyName: comp.name,
      issuedBy: source === 'hr_issued' ? issuer._id : undefined,
      uploadedBy: source === 'hr_issued' ? issuer._id : cand._id,
      source,
      role: roleMeta.role,
      department: roleMeta.dept,
      location: locations[i % locations.length],
      employmentType: i % 9 === 0 ? 'PPO' : 'Full-Time',
      ctc,
      fixedPay,
      variablePay,
      joiningBonus,
      currency: 'INR',
      joiningDate,
      validUntil,
      status,
      candidateStatus: candStatus,
      statusHistory: [
        {
          status: 'Offered',
          changedBy: issuer._id,
          changedByRole: 'hr',
          note: 'Initial offer recorded',
          timestamp: createdAt,
        },
        ...(candStatus !== 'Offered'
          ? [
              {
                status: candStatus,
                changedBy: cand._id,
                changedByRole: 'candidate',
                note: `Candidate marked as ${candStatus}`,
                timestamp: new Date(createdAt.getTime() + 86400000),
              },
            ]
          : []),
      ],
      consentSettings: {
        mode: i === 0 ? 'all_verified_hr' : i === 1 ? 'specific_company' : 'private',
        allowedCompanyIds: i === 1 ? [novafinCompany._id] : [],
        visibility: {
          existence: true,
          company: true,
          role: true,
          ctcBreakdown: i === 0,
          documentDownload: false,
        },
      },
      senderEmail: source === 'hr_issued' ? issuer.email : 'offers-noreply@gmail.com',
      document: {
        originalName: `${formattedOfferId}.pdf`,
        mimeType: 'application/pdf',
        size: savedDoc.size,
        encryptedPath: savedDoc.encryptedPath,
        iv: savedDoc.iv,
        authTag: savedDoc.authTag,
        sha256Hash: savedDoc.sha256Hash,
      },
      authenticityChecks: {
        hashMatch: true,
        ocrConsistency: status !== 'Rejected',
        metadataCheck: status !== 'Rejected',
        companyRecordMatch: comp.isVerified,
        notes: status === 'Rejected' ? ['OCR CTC mismatch & suspicious metadata'] : [],
      },
      duplicateFlags,
      fraudRiskScore: riskScore,
      fraudReasons:
        riskScore >= 40
          ? [
              {
                code: 'SUSPICIOUS_SENDER_DOMAIN',
                label: 'Suspicious sender domain',
                weight: 25,
                severity: 'high',
                detail: 'Sender domain uses free email provider',
              },
              ...(duplicateFlags.length > 0
                ? [
                    {
                      code: 'FUZZY_DUPLICATE',
                      label: 'Similar offer signature detected',
                      weight: 20,
                      severity: 'medium' as const,
                      detail: duplicateFlags[0].details,
                    },
                  ]
                : []),
            ]
          : [],
      aiAnalysis: {
        provider: 'rule-based',
        summary:
          riskScore >= 40
            ? 'Elevated risk indicators detected for manual verification.'
            : 'Verified within company benchmark and cryptographic norms.',
        aiRiskAdjustment: 0,
        flaggedIndicators: riskScore >= 40 ? ['Suspicious sender domain'] : [],
      },
      digitalSignature,
      verifiedBy: status === 'Verified' ? platformAdmin._id : undefined,
      verifiedAt: status === 'Verified' ? createdAt : undefined,
      rejectionReason:
        status === 'Rejected' ? 'Failed OCR consistency and document metadata inspection' : undefined,
      expiredAt: status === 'Expired' ? new Date(now - 2 * 24 * 60 * 60 * 1000) : undefined,
      createdAt,
      updatedAt: createdAt,
    });

    if (status === 'Verified' && digitalSignature) {
      const block = await appendLedgerBlock({
        offerObjectId: offer._id,
        offerId: offer.offerId,
        documentHash: savedDoc.sha256Hash,
        digitalSignature: digitalSignature.signature,
        keyId: digitalSignature.keyId,
        issuerId: issuer._id,
        candidateEmail: offer.candidateEmail,
        companyName: offer.companyName,
        role: offer.role,
        status: 'Verified',
      });
      offer.ledgerBlockIndex = block.index;
      offer.ledgerBlockHash = block.hash;
      await offer.save();
    }

    createdOffers.push(offer);
  }

  // Ensure demo candidate (candidates[0]) owns the first 4 Verified offers directly for comparison demo
  for (let k = 0; k < 4; k++) {
    const off = createdOffers[k];
    off.candidateId = candidates[0]._id;
    off.candidateEmail = candidates[0].email;
    off.candidateName = candidates[0].name;
    await off.save();
  }

  // 7. Consent Grant & Consent Request for demo
  await ConsentGrant.create({
    offerId: createdOffers[0]._id,
    candidateId: candidates[0]._id,
    grantedToUserId: hrNovafin._id,
    grantedToCompanyId: novafinCompany._id,
    scope: ['basic_verification', 'compensation_details'],
    status: 'active',
    purpose: 'Competing offer verification for FinTech graduate role',
    expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000),
  });

  await ConsentRequest.create({
    offerId: createdOffers[1]._id,
    candidateId: candidates[0]._id,
    requesterId: hrNovafin._id,
    requesterCompanyId: novafinCompany._id,
    requestedScope: ['basic_verification', 'compensation_details', 'document_download'],
    reason: 'Verify Data Analyst offer details prior to final compensation revision',
    status: 'pending',
  });

  // 8. 3 Fraud Reports in different stages
  await FraudReport.create({
    offerId: createdOffers[30]._id,
    reportedBy: hrDemo._id,
    reporterRole: 'hr',
    targetType: 'offer',
    targetUserId: candidates[30 % candidates.length]._id,
    category: 'duplicate_offer',
    reason: 'Suspected duplicate candidate-submitted offer letter matching prior CTC and date.',
    evidence: 'Internal ATS log shows duplicate submission hash pattern.',
    status: 'Submitted',
  });

  await FraudReport.create({
    offerId: createdOffers[34]._id,
    reportedBy: candidates[1]._id,
    reporterRole: 'candidate',
    targetType: 'offer',
    targetCompanyId: novafinCompany._id,
    category: 'forged_document',
    reason: 'Recruiter sent PDF with edited font layers from a non-corporate domain.',
    evidence: 'Email header trace attached in case summary.',
    status: 'Evidence Requested',
    requestedInfoMessage: 'Please upload the original .eml or PDF attachment received.',
    internalNotes: [
      {
        note: 'Initial metadata check confirms Canva PDF export signature.',
        addedBy: platformAdmin._id,
        addedByEmail: platformAdmin.email,
        createdAt: new Date(),
      },
    ],
  });

  const fr3 = await FraudReport.create({
    offerId: createdOffers[35]._id,
    reportedBy: companyAdmin._id,
    reporterRole: 'company_admin',
    targetType: 'company',
    targetCompanyId: phantomCompany._id,
    targetUserId: hrPhantom._id,
    category: 'impersonation',
    reason: 'Phantom Tech Staffing issued fraudulent offer letters claiming Apex Cloud Systems affiliation.',
    evidence: 'Verified forged letterhead PDFs + spoofed domain correspondence.',
    status: 'Verified Fraud',
    resolutionNotes: 'Confirmed letterhead forgery and unauthorized brand impersonation.',
    resolvedBy: platformAdmin._id,
    resolvedAt: new Date(),
  });

  // 9. 1 Blacklist Entry + 1 Pending Appeal
  const blacklistEntry = await BlacklistEntry.create({
    targetType: 'company',
    companyId: phantomCompany._id,
    targetName: phantomCompany.name,
    fraudReportId: fr3._id,
    reasonCategory: 'impersonation',
    reason: 'Verified Fraud: Unauthorized impersonation and forged recruitment offers.',
    evidence: fr3.evidence,
    evidenceLinks: ['/api/fraud-reports/' + String(fr3._id)],
    blacklistedBy: platformAdmin._id,
    durationType: 'permanent',
    decidedAt: new Date(),
    status: 'active',
    appealUrl: '/api/appeals',
  });

  phantomCompany.blacklistEntryId = blacklistEntry._id;
  await phantomCompany.save();

  const appeal = await Appeal.create({
    blacklistEntryId: blacklistEntry._id,
    appellantCompanyId: phantomCompany._id,
    appellantUserId: hrPhantom._id,
    appellantEmail: 'legal@phantomstaffing.biz',
    reason: 'Third-party rogue contractor issued unauthorized letters without management approval.',
    supportingDetails: 'Terminated contractor account and submitted internal audit affidavit.',
    status: 'pending',
  });

  // 10. Notifications
  await Notification.insertMany([
    {
      userId: candidates[0]._id,
      type: 'OFFER_VERIFIED',
      title: `Offer ${createdOffers[0].offerId} Verified`,
      message: `${createdOffers[0].companyName} offer for ${createdOffers[0].role} is cryptographically verified and anchored on the ledger.`,
      relatedOfferId: createdOffers[0]._id,
      isRead: false,
    },
    {
      userId: candidates[0]._id,
      type: 'CONSENT_REQUESTED',
      title: 'New Consent Request from NovaFin Labs',
      message: 'Meera Nair requested compensation verification access for your Data Analyst offer.',
      relatedOfferId: createdOffers[1]._id,
      isRead: false,
    },
    {
      userId: hrDemo._id,
      type: 'OFFER_ISSUED',
      title: 'Candidate Accepted Offer',
      message: `Aarav Mehta accepted offer ${createdOffers[0].offerId}.`,
      relatedOfferId: createdOffers[0]._id,
      isRead: false,
    },
    {
      userId: companyAdmin._id,
      type: 'HR_APPROVED',
      title: 'New HR Verification Pending',
      message: 'Kabir Joshi (hr.pending@apexcloud.io) is awaiting HR verification approval.',
      isRead: false,
    },
    {
      userId: platformAdmin._id,
      type: 'APPEAL_UPDATE',
      title: 'Pending Blacklist Appeal',
      message: 'Phantom Tech Staffing submitted an appeal requiring coordinator review.',
      relatedEntityId: appeal._id,
      isRead: false,
    },
  ]);

  // 11. Hash-Chained Audit Trail entries
  await logAudit({
    action: 'COMPANY_VERIFICATION_UPDATED',
    actorId: platformAdmin._id,
    actorRole: 'platform_admin',
    actorEmail: platformAdmin.email,
    ipAddress: '127.0.0.1',
    targetType: 'Company',
    targetId: String(apexCompany._id),
    previousValue: { verificationStatus: 'pending' },
    newValue: { verificationStatus: 'verified', isVerified: true },
  });

  await logAudit({
    action: 'OFFER_VERIFIED',
    actorId: hrDemo._id,
    actorRole: 'hr',
    actorEmail: hrDemo.email,
    ipAddress: '127.0.0.1',
    targetType: 'Offer',
    targetId: createdOffers[0].offerId,
    newValue: { status: 'Verified', ledgerBlockIndex: 0 },
  });

  await logAudit({
    action: 'CONSENT_GRANTED',
    actorId: candidates[0]._id,
    actorRole: 'candidate',
    actorEmail: candidates[0].email,
    ipAddress: '127.0.0.1',
    targetType: 'Offer',
    targetId: createdOffers[0].offerId,
    newValue: { grantedTo: hrNovafin.email, scope: ['basic_verification', 'compensation_details'] },
  });

  await logAudit({
    action: 'FRAUD_REPORT_UPDATED',
    actorId: platformAdmin._id,
    actorRole: 'platform_admin',
    actorEmail: platformAdmin.email,
    ipAddress: '127.0.0.1',
    targetType: 'FraudReport',
    targetId: String(fr3._id),
    previousValue: { status: 'Under Review' },
    newValue: { status: 'Verified Fraud' },
  });

  await logAudit({
    action: 'BLACKLIST_DECISION',
    actorId: platformAdmin._id,
    actorRole: 'platform_admin',
    actorEmail: platformAdmin.email,
    ipAddress: '127.0.0.1',
    targetType: 'Company',
    targetId: String(phantomCompany._id),
    previousValue: { isBlacklisted: false },
    newValue: { isBlacklisted: true, blacklistEntryId: blacklistEntry._id },
  });

  const summary = {
    companies: await Company.countDocuments(),
    hrUsers: await User.countDocuments({ role: 'hr' }),
    candidates: await User.countDocuments({ role: 'candidate' }),
    offers: await Offer.countDocuments(),
    fraudReports: await FraudReport.countDocuments(),
    blacklistEntries: await BlacklistEntry.countDocuments(),
    appeals: await Appeal.countDocuments(),
    ledgerBlocks: await LedgerBlock.countDocuments(),
    auditLogs: await AuditLog.countDocuments(),
    notifications: await Notification.countDocuments(),
  };

  if (!options.silent) {
    logger.info('Signet seed completed', summary);
  }
  clearAnalyticsCache();
  return summary;
}
