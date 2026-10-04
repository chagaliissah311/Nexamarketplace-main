'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { createCampaignAction } from '@/app/actions/fundraising';
import { useFundraisingPreferences } from './FundraisingPreferences';
import { canOptimizeFundraisingImage } from '@/lib/fundraisingImages';
import BeneficiaryPhotoUpload from './BeneficiaryPhotoUpload';

const defaultDraft = {
  title: '',
  summary: '',
  story: '',
  categoryId: '',
  goalAmount: '',
  deadline: '',
  coverImageUrl: '',
  beneficiaryUserId: '',
  beneficiaryPhotoUrl: '',
  beneficiaryPhotoFileId: '',
};

function toInputDateTimeValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatMoneyInput(value) {
  if (value === '' || Number.isNaN(Number(value))) return '';
  return Number(value).toLocaleString('en-KE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export default function CampaignWizard({ categories = [] }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { t } = useFundraisingPreferences();
  const [draft, setDraft] = useState(defaultDraft);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const feedbackRef = useRef(null);

  const stepLabels = [t('campaignWizardBasics'), t('campaignWizardStory'), t('campaignWizardReview')];
  const draftStorageKey = userId ? `fundraising-campaign-draft:${userId}` : null;

  useEffect(() => {
    if (!isLoaded) return;
    if (!draftStorageKey) {
      setDraftLoaded(true);
      return;
    }

    try {
      const savedDraft = window.localStorage.getItem(draftStorageKey);
      if (savedDraft) {
        const saved = JSON.parse(savedDraft);
        const fields = saved.version === 1 ? saved.draft : saved;
        setDraft(Object.fromEntries(Object.entries(defaultDraft).map(([key, fallback]) => [key, typeof fields?.[key] === 'string' ? fields[key] : fallback])));
        if (saved.version === 1) {
          setStep(Number.isInteger(saved.step) ? Math.max(0, Math.min(2, saved.step)) : 0);
          if (saved.success?.id && saved.success?.status) setSuccess(saved.success);
        }
      }
    } catch {
      // Storage can be blocked or full; keep the form usable in memory.
    }
    setDraftLoaded(true);
  }, [draftStorageKey, isLoaded]);

  useEffect(() => {
    if (!draftLoaded || !draftStorageKey) return;
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify({ version: 1, draft, step, success }));
    } catch {
      // A draft persistence failure must never interrupt campaign submission.
    }
  }, [draft, draftLoaded, draftStorageKey, step, success]);

  useEffect(() => {
    if (success || error) {
      feedbackRef.current?.focus();
      feedbackRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    }
  }, [success, error]);

  const totalGoalCents = useMemo(() => {
    const value = Number(draft.goalAmount);
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.round(value * 100);
  }, [draft.goalAmount]);

  const stepErrors = useMemo(() => {
    const next = {};

    if (step === 0) {
      if (draft.title.trim().length < 5) next.title = t('campaignTitleError');
      if (draft.summary.trim().length < 10) next.summary = t('campaignSummaryError');
      if (!draft.categoryId) next.categoryId = t('campaignCategoryError');
      if (!draft.goalAmount || Number(draft.goalAmount) <= 0) next.goalAmount = t('campaignGoalError');
      if (!draft.deadline || Number.isNaN(new Date(draft.deadline).getTime())) next.deadline = t('campaignDeadlineError');
      else if (new Date(draft.deadline) <= new Date()) next.deadline = t('campaignDeadlineFutureError');
    }

    if (step === 1) {
      if (draft.story.trim().length < 50) next.story = t('campaignStoryError');
      if (draft.coverImageUrl && !canOptimizeFundraisingImage(draft.coverImageUrl)) next.coverImageUrl = t('campaignImageError');
    }

    return next;
  }, [draft, step, t]);

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError('');
  }

  function canMoveNext() {
    return !photoUploading && Object.keys(stepErrors).length === 0;
  }

  function nextStep() {
    if (!canMoveNext()) {
      setError(t('campaignCompleteStepError'));
      return;
    }
    setStep((current) => Math.min(current + 1, stepLabels.length - 1));
    setError('');
  }

  async function submitCampaign() {
    if (isSubmitting) return;
    if (!canMoveNext()) {
      setError(t('campaignReviewError'));
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      const payload = {
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        story: draft.story.trim(),
        categoryId: draft.categoryId,
        goalAmountCents: Number(totalGoalCents),
        deadline: new Date(draft.deadline).toISOString(),
        coverImageUrl: draft.coverImageUrl.trim() || undefined,
        beneficiaryUserId: draft.beneficiaryUserId.trim() || undefined,
        beneficiaryPhotoFileId: draft.beneficiaryPhotoFileId || undefined,
      };

      const result = await createCampaignAction(payload);
      if (!result.ok) {
        setError(result.error);
        if (result.savedCampaign) setSuccess({ ...result.savedCampaign, submissionError: result.error });
        return;
      }
      setSuccess(result.campaign);
      setStep(stepLabels.length - 1);
    } catch {
      setError('We could not confirm your submission. Check Manage campaigns before trying again. Your entered details have been kept.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isLoaded || !draftLoaded) {
    return <div className="mx-auto max-w-4xl px-4 py-12" role="status" aria-busy="true"><p className="sr-only">{t('loading')}</p><div className="h-9 w-2/3 animate-pulse rounded bg-slate-200" /><div className="mt-6 h-72 animate-pulse rounded border border-slate-200 bg-white" /></div>;
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-slate-900">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-600">{t('fundraising')}</p>
            <h1 className="mt-4 text-3xl font-bold">{t('createCampaign')}</h1>
          <p className="mt-3 text-slate-600">
            Sign in to draft a fundraiser, set your goal, and share your story with supporters.
          </p>
          <Link href="/sign-in?redirect_url=%2Ffundraising%2Fcreate" className="mt-5 inline-flex min-h-11 items-center rounded bg-slate-900 px-4 text-sm font-semibold text-white">{t('signInToCreate')}</Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-slate-900">
        <div ref={feedbackRef} tabIndex={-1} role="status" className="rounded-3xl border border-emerald-200 bg-emerald-50 p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">{t('campaignSaved')}</p>
          <h1 className="mt-4 text-3xl font-bold text-slate-900">{success.title}</h1>
          <p className="mt-3 text-slate-700">{success.submissionError || (success.status === 'pending_review' ? 'Your fundraiser was submitted for review. You can follow its progress in Manage campaigns.' : t('campaignCreatedDraft'))}</p>
          <Link href="/fundraising/manage" className="mt-5 inline-flex rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white">Manage campaigns</Link>
          <div className="mt-6 grid gap-3 rounded-2xl bg-white p-4 text-sm text-slate-700">
            <div className="flex items-center justify-between gap-4"><span>Status</span><strong className="font-semibold text-slate-900">{success.status}</strong></div>
            <div className="flex items-center justify-between gap-4"><span>Goal</span><strong className="font-semibold text-slate-900">KES {formatMoneyInput((Number(success.goalAmountCents) / 100).toString())}</strong></div>
            <div className="flex items-center justify-between gap-4"><span>Campaign ID</span><strong className="font-semibold text-slate-900">{success.id}</strong></div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSuccess(null);
              setDraft(defaultDraft);
              setStep(0);
              setError('');
              try { if (draftStorageKey) window.localStorage.removeItem(draftStorageKey); } catch {}
            }}
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Create another campaign
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 text-slate-900">
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-600">{t('fundraising')}</p>
        <h1 className="mt-2 text-3xl font-bold md:text-4xl">{t('createCampaign')}</h1>
        <p className="mt-2 text-sm text-slate-500">{t('campaignDraftSaved')}</p>
      </div>

        <ol className="mb-8 grid grid-cols-3 gap-3" aria-label={t('campaignWizardReview')}>
          {stepLabels.map((label, index) => (
            <li
              key={`${index}-${label}`}
              aria-current={index === step ? 'step' : undefined}
              className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
                index === step ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : index < step ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        {error ? (
          <div ref={feedbackRef} tabIndex={-1} className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error} <Link href="/fundraising/manage" className="underline">Manage campaigns</Link></div>
        ) : null}

        {step === 0 ? (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="campaign-title" className="mb-2 block text-sm font-medium text-slate-700">{t('campaignTitleLabel')}</label>
              <input
                id="campaign-title"
                value={draft.title}
                onChange={(event) => updateField('title', event.target.value)}
                aria-invalid={Boolean(stepErrors.title)}
                aria-describedby={stepErrors.title ? 'campaign-title-error' : undefined}
                required
                minLength={5}
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="Help pay for school fees for 12 students"
              />
              {stepErrors.title ? <p id="campaign-title-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.title}</p> : null}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="campaign-summary" className="mb-2 block text-sm font-medium text-slate-700">{t('shortSummary')}</label>
              <textarea
                id="campaign-summary"
                rows={3}
                value={draft.summary}
                onChange={(event) => updateField('summary', event.target.value)}
                aria-invalid={Boolean(stepErrors.summary)}
                aria-describedby={stepErrors.summary ? 'campaign-summary-error' : undefined}
                required
                minLength={10}
                maxLength={240}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="A short summary for supporters before they read your full story."
              />
              {stepErrors.summary ? <p id="campaign-summary-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.summary}</p> : null}
            </div>

            <div>
              <label htmlFor="campaign-category" className="mb-2 block text-sm font-medium text-slate-700">{t('category')}</label>
              <select
                id="campaign-category"
                value={draft.categoryId}
                onChange={(event) => updateField('categoryId', event.target.value)}
                aria-invalid={Boolean(stepErrors.categoryId)}
                aria-describedby={stepErrors.categoryId ? 'campaign-category-error' : undefined}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
              >
                <option value="">{t('selectCategory')}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
              {stepErrors.categoryId ? <p id="campaign-category-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.categoryId}</p> : null}
            </div>

            <div>
              <label htmlFor="campaign-goal" className="mb-2 block text-sm font-medium text-slate-700">{t('goalAmount')}</label>
              <input
                id="campaign-goal"
                type="number"
                min="1"
                step="100"
                value={draft.goalAmount}
                onChange={(event) => updateField('goalAmount', event.target.value)}
                aria-invalid={Boolean(stepErrors.goalAmount)}
                aria-describedby={stepErrors.goalAmount ? 'campaign-goal-error' : undefined}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="50000"
              />
              {stepErrors.goalAmount ? <p id="campaign-goal-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.goalAmount}</p> : null}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="campaign-deadline" className="mb-2 block text-sm font-medium text-slate-700">{t('campaignDeadline')}</label>
              <input
                id="campaign-deadline"
                type="datetime-local"
                value={toInputDateTimeValue(draft.deadline)}
                onChange={(event) => {
                  if (!event.target.value) {
                    updateField('deadline', '');
                    return;
                  }
                  updateField('deadline', new Date(event.target.value).toISOString());
                }}
                aria-invalid={Boolean(stepErrors.deadline)}
                aria-describedby={stepErrors.deadline ? 'campaign-deadline-error' : undefined}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
              />
              {stepErrors.deadline ? <p id="campaign-deadline-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.deadline}</p> : null}
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-6">
            <div>
              <label htmlFor="campaign-story-input" className="mb-2 block text-sm font-medium text-slate-700">{t('storyLabel')}</label>
              <textarea
                id="campaign-story-input"
                rows={8}
                value={draft.story}
                onChange={(event) => updateField('story', event.target.value)}
                aria-invalid={Boolean(stepErrors.story)}
                aria-describedby={stepErrors.story ? 'campaign-story-error' : undefined}
                required
                minLength={50}
                maxLength={10000}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="Tell supporters why this matters, how the funds will be used, and what will happen next."
              />
              {stepErrors.story ? <p id="campaign-story-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.story}</p> : null}
            </div>

            <div>
              <label htmlFor="campaign-cover-image" className="mb-2 block text-sm font-medium text-slate-700">{t('coverImage')}</label>
              <input
                id="campaign-cover-image"
                type="url"
                value={draft.coverImageUrl}
                onChange={(event) => updateField('coverImageUrl', event.target.value)}
                aria-invalid={Boolean(stepErrors.coverImageUrl)}
                aria-describedby={stepErrors.coverImageUrl ? 'campaign-cover-error' : undefined}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="https://example.com/campaign-cover.jpg"
              />
              {stepErrors.coverImageUrl ? <p id="campaign-cover-error" role="alert" className="mt-2 text-sm text-red-600">{stepErrors.coverImageUrl}</p> : null}
            </div>

            <div>
              <BeneficiaryPhotoUpload value={draft.beneficiaryPhotoUrl} onBusyChange={setPhotoUploading} onChange={({ url, fileId }) => setDraft((current) => ({ ...current, beneficiaryPhotoUrl: url, beneficiaryPhotoFileId: fileId }))} />
              <label htmlFor="campaign-beneficiary" className="mb-2 mt-5 block text-sm font-medium text-slate-700">{t('beneficiaryId')}</label>
              <input
                id="campaign-beneficiary"
                value={draft.beneficiaryUserId}
                onChange={(event) => updateField('beneficiaryUserId', event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 outline-none transition focus:border-emerald-500 focus:bg-white"
                placeholder="Leave blank to use your own account as beneficiary"
              />
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <h2 className="text-lg font-semibold text-slate-900">{t('reviewDetails')}</h2>
              <dl className="mt-4 space-y-3 text-sm text-slate-700">
                <div className="flex justify-between gap-4"><dt>Title</dt><dd className="text-right font-medium text-slate-900">{draft.title || '—'}</dd></div>
                <div className="flex justify-between gap-4"><dt>Category</dt><dd className="text-right font-medium text-slate-900">{categories.find((category) => category.id === draft.categoryId)?.name || '—'}</dd></div>
                <div className="flex justify-between gap-4"><dt>Goal</dt><dd className="text-right font-medium text-slate-900">KES {formatMoneyInput(String(Number(draft.goalAmount || 0)))}</dd></div>
                <div className="flex justify-between gap-4"><dt>Deadline</dt><dd className="text-right font-medium text-slate-900">{draft.deadline ? new Date(draft.deadline).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</dd></div>
                <div className="flex justify-between gap-4"><dt>Beneficiary</dt><dd className="text-right font-medium text-slate-900">{draft.beneficiaryUserId || 'Self'}</dd></div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-semibold text-slate-900">Summary</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">{draft.summary || 'No summary added yet.'}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-base font-semibold text-slate-900">Story</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{draft.story || 'No story added yet.'}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-8 flex flex-col-reverse items-center justify-between gap-3 border-t border-slate-200 pt-6 sm:flex-row">
          <button
            type="button"
            onClick={() => setStep((current) => Math.max(current - 1, 0))}
            disabled={step === 0 || isSubmitting}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('back')}
          </button>

          {step < stepLabels.length - 1 ? (
            <button
              type="button"
              onClick={nextStep}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
            >
              {t('continue')}
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting || photoUploading}
              onClick={submitCampaign}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? t('creating') : t('submitCampaign')}
            </button>
          )}
        </div>
        {isSubmitting && <p role="status" className="mt-4 text-sm text-emerald-800">Submitting your fundraiser for review. Please keep this page open.</p>}
      </div>
    </div>
  );
}
