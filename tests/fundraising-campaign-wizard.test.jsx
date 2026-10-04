import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CampaignWizard from '../components/fundraising/CampaignWizard';

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: 'owner' }) }));
vi.mock('@/app/actions/fundraising', () => ({ createCampaignAction: mocks.create }));
vi.mock('../components/fundraising/BeneficiaryPhotoUpload', () => ({ default: () => null }));
vi.mock('../components/fundraising/FundraisingPreferences', () => ({ useFundraisingPreferences: () => ({ t: (key) => key }) }));

const key = 'fundraising-campaign-draft:owner';
const draft = { title: 'Community clinic', summary: 'Support our community clinic', story: 'Help our community clinic purchase equipment for families who need essential medical care.', categoryId: 'health', goalAmount: '50000', deadline: '2030-01-01T00:00:00.000Z' };
const campaign = { id: 'campaign-1', title: draft.title, slug: 'community-clinic', status: 'pending_review', goalAmountCents: '5000000' };
beforeEach(() => {
  vi.resetAllMocks();
  // The repository uses the classic JSX transform for component unit tests.
  vi.stubGlobal('React', React);
  localStorage.clear();
  localStorage.setItem(key, JSON.stringify({ version: 1, draft, step: 2, success: null }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('fundraising submission recovery', () => {
  it('resumes the review step after refresh and preserves successful submission', async () => {
    mocks.create.mockResolvedValue({ ok: true, campaign });
    const view = render(<CampaignWizard categories={[{ id: 'health', name: 'Health' }]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'submitCampaign' }));
    await screen.findByText(/was submitted for review/);
    expect(screen.getByRole('link', { name: 'Manage campaigns' }).getAttribute('href')).toBe('/fundraising/manage');
    await waitFor(() => expect(JSON.parse(localStorage.getItem(key)).success.id).toBe(campaign.id));
    view.unmount();
    render(<CampaignWizard />);
    await screen.findByText(/was submitted for review/);
    expect(screen.queryByRole('button', { name: 'submitCampaign' })).toBeNull();
    expect(mocks.create).toHaveBeenCalledOnce();
  });

  it('keeps the saved campaign accessible if review submission fails', async () => {
    mocks.create.mockResolvedValue({ ok: false, savedCampaign: { ...campaign, status: 'draft' }, error: 'Your campaign was saved. Open Manage campaigns to continue.' });
    render(<CampaignWizard />);
    fireEvent.click(await screen.findByRole('button', { name: 'submitCampaign' }));
    await screen.findByText(/Your campaign was saved/);
    expect(screen.queryByRole('button', { name: 'submitCampaign' })).toBeNull();
  });

  it('shows submission progress and focuses a recoverable error', async () => {
    let finish;
    mocks.create.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<CampaignWizard />);
    fireEvent.click(await screen.findByRole('button', { name: 'submitCampaign' }));
    expect(screen.getByRole('status').textContent).toContain('Submitting your fundraiser');
    expect(screen.getByRole('button', { name: 'creating' }).disabled).toBe(true);
    finish({ ok: false, error: 'Choose a future deadline.' });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Choose a future deadline.');
    await waitFor(() => expect(document.activeElement).toBe(alert));
  });

  it('allows setup when browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked'); });
    render(<CampaignWizard />);
    expect(await screen.findByLabelText('campaignTitleLabel')).toBeTruthy();
  });
});
