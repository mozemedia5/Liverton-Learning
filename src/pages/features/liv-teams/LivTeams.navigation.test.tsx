import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LivTeams from './LivTeams';

// ---- Mock auth: a signed-in student with no teams yet (loading still resolves) ----
const MOCK_USER = { uid: 'u1', email: 'u1@test.dev', displayName: 'Test User' };
const MOCK_USER_DATA = { fullName: 'Test User', username: 'testuser' };
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    currentUser: MOCK_USER,
    userData: MOCK_USER_DATA,
    userRole: 'student',
  }),
}));

// ---- Mock data services: empty, fast, deterministic ----
vi.mock('@/services/livTeamsCoreService', () => ({
  getTeamsForUser: vi.fn(async () => []),
  getInvitationsForUser: vi.fn(async () => []),
  respondToInvitation: vi.fn(async () => undefined),
  toggleSaveTeam: vi.fn(async () => true),
  updateTeam: vi.fn(async () => undefined),
  deleteTeam: vi.fn(async () => undefined),
  teamCategories: ['Study', 'Club'],
  requestToJoinTeam: vi.fn(async () => undefined),
}));
vi.mock('@/services/livTeamsFinanceService', () => ({
  getMarketplaceItems: vi.fn(async () => []),
  getProjectFundingRequests: vi.fn(async () => []),
  recordMarketplaceDownload: vi.fn(async () => undefined),
}));
vi.mock('@/lib/hannaGemini', () => ({
  enhanceTextWithHanna: vi.fn(async (t: string) => t),
}));
vi.mock('@/services/cloudinaryService', () => ({
  uploadToCloudinary: vi.fn(async () => ''),
  optimizeCloudinaryUrl: (u: string) => u,
}));
vi.mock('@/components/CloudinaryImage', () => ({
  CloudinaryImage: () => null,
}));
vi.mock('./TeamCreationWizard', () => ({
  default: () => null,
}));
vi.mock('@/components/SEO', () => ({
  SEO: () => null,
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/features/liv-teams']}>
      <LivTeams />
    </MemoryRouter>,
  );
}

async function expectSubPage(title: string) {
  // Dominant page title appears, and the circular back button is present
  expect(await screen.findByRole('heading', { name: title, level: 1 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Back to Liv Teams' })).toBeTruthy();
  // Home dashboard stat cards are gone (proves we actually left the home page)
  expect(screen.queryByText('Pending Invites')).toBeNull();
}

async function goBackHome() {
  fireEvent.click(screen.getByRole('button', { name: 'Back to Liv Teams' }));
  expect(await screen.findByRole('heading', { name: 'Liv Teams', level: 1 })).toBeTruthy();
  expect(await screen.findByText('Pending Invites')).toBeTruthy();
  // Ellipsis is back on home
  expect(screen.getByRole('button', { name: 'Liv Teams navigation' })).toBeTruthy();
}

describe('Liv Teams dashboard card navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stat card: My Teams -> My Teams page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('My Teams'));
    await expectSubPage('My Teams');
    await goBackHome();
  });

  it('stat card: Pending Invites -> Invitations page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Pending Invites'));
    await expectSubPage('Invitations');
    await goBackHome();
  });

  it('stat card: Saved Teams -> Saved Teams page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Saved Teams'));
    await expectSubPage('Saved Teams');
    await goBackHome();
  });

  it('stat card: Marketplace Items -> Marketplace page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Marketplace Items'));
    await expectSubPage('Marketplace');
    await goBackHome();
  });

  it('quick card: Discover Teams -> Discover Teams page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Discover Teams'));
    await expectSubPage('Discover Teams');
    await goBackHome();
  });

  it('quick card: Featured Teams -> Featured Teams page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Featured Teams'));
    await expectSubPage('Featured Teams');
    await goBackHome();
  });

  it('quick card: Marketplace -> Marketplace page -> back', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Marketplace'));
    await expectSubPage('Marketplace');
    await goBackHome();
  });

  it('ellipsis menu: Funding Campaigns and Settings pages open and go back', async () => {
    renderPage();
    await screen.findByText('Pending Invites');
    const openMenu = async () => {
      const trigger = screen.getByRole('button', { name: 'Liv Teams navigation' });
      fireEvent.pointerDown(trigger, { button: 0, pointerId: 1 });
      fireEvent.pointerUp(trigger, { button: 0, pointerId: 1 });
      fireEvent.click(trigger);
      return screen.findByRole('menuitem', { name: /Funding Campaigns/ }, { timeout: 3000 });
    };
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Funding Campaigns/ }));
    await expectSubPage('Funding Campaigns');
    await goBackHome();

    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Settings/ }));
    await expectSubPage('Settings');
    await goBackHome();
  });

  it('chained navigation: Home -> Featured -> Discover more -> back returns to Featured', async () => {
    renderPage();
    fireEvent.click(await screen.findByText('Featured Teams'));
    await expectSubPage('Featured Teams');
    fireEvent.click(await screen.findByText('Discover more'));
    await expectSubPage('Discover Teams');
    // Back should return to Featured (path taken), not jump straight home
    fireEvent.click(screen.getByRole('button', { name: 'Back to Liv Teams' }));
    expect(await screen.findByRole('heading', { name: 'Featured Teams', level: 1 })).toBeTruthy();
    // And back again reaches home
    fireEvent.click(screen.getByRole('button', { name: 'Back to Liv Teams' }));
    expect(await screen.findByRole('heading', { name: 'Liv Teams', level: 1 })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Pending Invites')).toBeTruthy());
  });
});
