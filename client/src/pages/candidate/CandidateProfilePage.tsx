import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Save, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { DashboardLayout } from '../../components/DashboardLayout.tsx';
import { FileDropzone } from '../../components/FileDropzone.tsx';
import { DashboardSkeleton } from '../../components/Skeleton.tsx';
import { useAuth } from '../../context/AuthContext.tsx';
import { api } from '../../services/api.ts';
import { UserProfile } from '../../types/index.ts';
import { formatBytes, formatDate, getErrorMessage } from '../../utils/format.ts';

export function CandidateProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [graduationYear, setGraduationYear] = useState('2026');
  const [phone, setPhone] = useState('');
  const [studentId, setStudentId] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getCandidateProfile();
      const p: UserProfile = res.profile;
      setProfile(p);
      setName(p.name || '');
      setCollege(p.college || p.university || '');
      setBranch(p.branch || p.department || '');
      setGraduationYear(p.graduationYear ? String(p.graduationYear) : '2026');
      setPhone(p.phone || '');
      setStudentId(p.studentId || '');
      setSkills(p.skills || []);
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to load candidate profile'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const addSkill = () => {
    const val = skillInput.trim();
    if (!val) return;
    if (!skills.includes(val)) {
      setSkills((prev) => [...prev, val]);
    }
    setSkillInput('');
  };

  const removeSkill = (skill: string) => {
    setSkills((prev) => prev.filter((s) => s !== skill));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Full name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('college', college.trim());
      fd.append('branch', branch.trim());
      if (graduationYear) fd.append('graduationYear', graduationYear);
      fd.append('phone', phone.trim());
      fd.append('studentId', studentId.trim());
      fd.append('skills', skills.join(','));
      if (resumeFile) {
        fd.append('resume', resumeFile);
      }

      const res = await api.updateCandidateProfile(fd);
      setProfile(res.profile);
      setResumeFile(null);
      await refreshUser();
      toast.success('Candidate profile saved');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not update profile'));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadResume = async () => {
    try {
      await api.downloadResume();
      toast.success('Encrypted resume downloaded');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Could not download resume'));
    }
  };

  return (
    <DashboardLayout
      pageTitle="Candidate Dossier & Profile"
      pageSubtitle="Maintain your verified academic details, skills, and AES-256 encrypted resume"
    >
      {loading ? (
        <DashboardSkeleton />
      ) : (
        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 notary-card p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Academic & Contact Information</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="prof-name" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-stuid" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Student / Roll ID
                </label>
                <input
                  id="prof-stuid"
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] font-stamp text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="prof-college" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  College / University
                </label>
                <input
                  id="prof-college"
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-branch" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Branch / Department
                </label>
                <input
                  id="prof-branch"
                  type="text"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="prof-grad" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Graduation Year
                </label>
                <input
                  id="prof-grad"
                  type="number"
                  min={1990}
                  max={2040}
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="prof-phone" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                  Phone Number
                </label>
                <input
                  id="prof-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
              </div>
            </div>

            {/* Skills Tag Manager */}
            <div className="space-y-2 pt-2">
              <label htmlFor="prof-skill" className="block text-xs font-semibold uppercase tracking-wider text-[#4B5568] dark:text-[#C7B99E]">
                Verified Skills
              </label>
              <div className="flex gap-2">
                <input
                  id="prof-skill"
                  type="text"
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                  placeholder="Add skill (e.g. TypeScript)"
                  className="flex-1 px-3.5 py-2 rounded border border-[#B8913F]/50 bg-[#F5EFE0] dark:bg-[#15100C] text-sm"
                />
                <button
                  type="button"
                  onClick={addSkill}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded border border-[#B8913F]/50 text-xs font-medium hover:bg-[#ECE3CE] dark:hover:bg-[#292019] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {skills.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#B8913F]/45 bg-[#F5EFE0] dark:bg-[#15100C] text-xs"
                  >
                    <span>{s}</span>
                    <button
                      type="button"
                      onClick={() => removeSkill(s)}
                      aria-label={`Remove ${s}`}
                      className="text-[#7A1F2B] dark:text-[#E26D7B] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#7A1F2B] hover:bg-[#621822] text-[#F5EFE0] text-sm font-medium cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving Profile...' : 'Save Profile Changes'}
              </button>
            </div>
          </div>

          {/* Right Column: Encrypted Resume Vault */}
          <div className="lg:col-span-5 space-y-5">
            <div className="notary-card p-6 space-y-4">
              <h2 className="font-display text-xl font-bold">Encrypted Resume Vault</h2>
              <p className="text-xs text-[#4B5568] dark:text-[#C7B99E] leading-relaxed">
                Resumes are encrypted with AES-256-GCM and stored outside web roots. Only you, placement administrators, or recruiters granted full-profile consent may download them.
              </p>

              {profile?.resume?.originalName && (
                <div className="p-4 rounded border border-[#4F6F52]/40 bg-[#4F6F52]/10 space-y-2 text-xs">
                  <p className="font-semibold text-[#1B2A41] dark:text-[#F5EFE0]">
                    Current Resume: {profile.resume.originalName}
                  </p>
                  <p className="text-[#4B5568] dark:text-[#C7B99E] tabular-nums">
                    {formatBytes(profile.resume.size)} · Uploaded {formatDate(profile.resume.uploadedAt)}
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadResume}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#4F6F52]/60 text-[#3B573E] dark:text-[#8DC092] font-medium hover:bg-[#4F6F52]/15 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Resume
                  </button>
                </div>
              )}

              <FileDropzone
                file={resumeFile}
                onFileSelect={setResumeFile}
                label="Upload new resume (PDF / PNG / JPG)"
                helperText="Encrypted on save · Max 5 MB"
              />
            </div>
          </div>
        </form>
      )}
    </DashboardLayout>
  );
}
