import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Send,
  UploadCloud,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { VerificationStamp } from '../../components/StatusStamp.tsx';
import { api } from '../../services/api.ts';
import { BulkPreviewResult, OfferRecord } from '../../types/index.ts';
import { formatExactCurrency, getErrorMessage } from '../../utils/format.ts';

const SAMPLE_CSV = [
  'candidateName,candidateEmail,role,department,location,employmentType,ctc,fixedPay,variablePay,joiningBonus,currency,joiningDate,validUntil',
  'Kabir Nair,kabir.nair@campus.edu,Software Engineer,Core Platform,Bengaluru,Full-Time,2200000,1760000,330000,110000,INR,2026-07-01,2026-05-15',
  'Meera Joshi,meera.joshi@campus.edu,Data Analyst,Insights,Mumbai,Full-Time,1500000,1200000,225000,75000,INR,2026-07-15,2026-05-15',
  'Bad Row,not-an-email,Engineer,Eng,Pune,Full-Time,1200000,900000,100000,0,INR,2026-07-01,2026-05-15',
].join('\n');

export function CompanyBulkIssuePage() {
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [preview, setPreview] = useState<BulkPreviewResult | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [issuedResult, setIssuedResult] = useState<{
    createdCount: number;
    skippedCount: number;
    offers: OfferRecord[];
    skipped: Array<{ candidateEmail: string; reason: string }>;
  } | null>(null);

  const runPreview = async (payload: File | string) => {
    setPreviewLoading(true);
    setIssuedResult(null);
    try {
      const res = await api.previewBulkOffersCsv(payload);
      setPreview({
        totalRows: res.totalRows,
        validCount: res.validCount,
        errorCount: res.errorCount,
        validRows: res.validRows || [],
        errors: res.errors || [],
      });
      toast.success(`Parsed ${res.totalRows} CSV rows (${res.validCount} valid)`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'CSV preview failed'));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') && !file.type.includes('csv')) {
      toast.error('Please select a valid .csv file.');
      return;
    }
    setFileName(file.name);
    runPreview(file);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'signet-bulk-offers-sample.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleConfirmBulk = async () => {
    if (!preview || preview.validRows.length === 0) return;
    setConfirming(true);
    try {
      const res = await api.confirmBulkOffersCsv(preview.validRows);
      setIssuedResult({
        createdCount: res.createdCount,
        skippedCount: res.skippedCount,
        offers: res.offers || [],
        skipped: res.skipped || [],
      });
      toast.success(`Bulk issued ${res.createdCount} official offers!`);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Bulk issuance failed'));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <DashboardLayout
      pageTitle="Bulk Issue Offers via CSV"
      pageSubtitle="Upload CSV batches, inspect row-level validation errors, and issue QR-sealed PDFs"
    >
      <div className="space-y-6">
        <div className="notary-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[#7A1F2B] dark:text-[#D4AF63]" />
              <h2 className="font-display text-xl font-bold">Upload or Paste CSV Batch</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV);
                  setFileName('sample-inline.csv');
                  runPreview(SAMPLE_CSV);
                }}
                className="px-3 py-1.5 rounded border border-[#B8913F]/50 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
              >
                Load & Preview Sample CSV
              </button>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#B8913F]/50 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Template
              </button>
            </div>
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center gap-2 p-7 border-2 border-dashed rounded cursor-pointer text-center transition-colors ${
              dragActive
                ? 'border-[#7A1F2B] bg-[#7A1F2B]/5'
                : 'border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C]'
            }`}
          >
            <UploadCloud className="w-8 h-8 text-[#7A1F2B] dark:text-[#D4AF63]" />
            <p className="font-display text-base font-semibold">
              {fileName ? `Selected: ${fileName}` : 'Drop CSV file here or click to browse'}
            </p>
            <p className="text-xs text-[#4B5568] dark:text-[#C7B99E]">
              Columns: candidateName, candidateEmail, role, ctc, fixedPay, variablePay, joiningDate, validUntil
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="sr-only"
            />
          </label>

          <details className="text-xs">
            <summary className="cursor-pointer font-medium text-[#7A1F2B] dark:text-[#D4AF63]">
              Or paste raw CSV rows manually
            </summary>
            <div className="mt-2 space-y-2">
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={SAMPLE_CSV}
                className="w-full p-3 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={previewLoading || !csvText.trim()}
                onClick={() => runPreview(csvText)}
                className="px-4 py-2 rounded bg-[#1B2A41] dark:bg-[#D4AF63] dark:text-[#15100C] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {previewLoading ? 'Validating CSV...' : 'Validate Pasted CSV'}
              </button>
            </div>
          </details>
        </div>

        {/* Preview & Validation Results */}
        {preview && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="notary-card p-4">
                <span className="text-xs text-[#4B5568] dark:text-[#C7B99E] block">Total Rows</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {preview.totalRows}
                </span>
              </div>
              <div className="notary-card p-4">
                <span className="text-xs text-[#4F6F52] dark:text-[#8DC092] block">
                  Valid Ready to Issue
                </span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {preview.validCount}
                </span>
              </div>
              <div className="notary-card p-4">
                <span className="text-xs text-[#7A1F2B] dark:text-[#E26D7B] block">
                  Row Validation Errors
                </span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {preview.errorCount}
                </span>
              </div>
            </div>

            {preview.errors.length > 0 && (
              <div className="notary-card p-5 border-[#7A1F2B]/55 bg-[#7A1F2B]/8 space-y-2">
                <div className="flex items-center gap-2 text-[#7A1F2B] dark:text-[#E26D7B] font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Row-Level Validation Errors (Excluded from batch)
                </div>
                <div className="space-y-1.5 text-xs">
                  {preview.errors.map((err) => (
                    <p key={err.rowNumber}>
                      <span className="font-stamp font-bold">Row {err.rowNumber}:</span>{' '}
                      {err.errors.join('; ')}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {preview.validRows.length > 0 && (
              <div className="notary-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-lg font-bold">
                    Valid Offers Preview ({preview.validRows.length})
                  </h3>
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={handleConfirmBulk}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-xs font-medium cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {confirming
                      ? 'Issuing & Sealing Offers...'
                      : `Confirm & Issue ${preview.validRows.length} Offers`}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#B8913F]/30 font-stamp uppercase text-[#8E6C27] dark:text-[#D4AF63]">
                      <tr>
                        <th className="py-2.5 px-3">Candidate</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Role</th>
                        <th className="py-2.5 px-3">CTC</th>
                        <th className="py-2.5 px-3">Fixed</th>
                        <th className="py-2.5 px-3">Joining Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B8913F]/20 tabular-nums">
                      {preview.validRows.map((row, idx) => (
                        <tr key={`${row.candidateEmail}-${idx}`}>
                          <td className="py-2.5 px-3 font-semibold">{row.candidateName}</td>
                          <td className="py-2.5 px-3">{row.candidateEmail}</td>
                          <td className="py-2.5 px-3">{row.role}</td>
                          <td className="py-2.5 px-3">
                            {formatExactCurrency(row.ctc, row.currency)}
                          </td>
                          <td className="py-2.5 px-3">
                            {formatExactCurrency(row.fixedPay, row.currency)}
                          </td>
                          <td className="py-2.5 px-3">{row.joiningDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Confirmation Result */}
        {issuedResult && (
          <div className="notary-card p-6 border-[#4F6F52]/55 bg-[#4F6F52]/8 space-y-4">
            <div className="flex items-center gap-2 text-[#3B573E] dark:text-[#8DC092]">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="font-display text-xl font-bold">
                Bulk Issuance Complete: {issuedResult.createdCount} Created ·{' '}
                {issuedResult.skippedCount} Skipped
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {issuedResult.offers.map((off) => (
                <div
                  key={off._id}
                  className="p-3.5 rounded border border-[#B8913F]/35 bg-[#FBF7EC] dark:bg-[#15100C] flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-stamp text-[#8E6C27] dark:text-[#D4AF63]">
                      {off.offerId}
                    </span>
                    <p className="font-semibold">{off.candidateName}</p>
                    <p className="text-[#4B5568] dark:text-[#C7B99E]">
                      {off.role} · Block #{off.ledgerBlockIndex ?? '—'}
                    </p>
                  </div>
                  <VerificationStamp status={off.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
