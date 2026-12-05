import { expect, test, type Page } from '@playwright/test';

const fixtureUrl = '/e2e/mentory-wizard.html';

async function openWizard(page: Page) {
  await page.goto(fixtureUrl);
  await expect(page.getByRole('heading', { name: 'About me' })).toBeVisible();
}

async function completeAboutYou(page: Page) {
  await page.getByLabel('Name shown on your profile').fill('Taylor Mentor');
  await page.getByPlaceholder('yourname').fill('mentor-e2e');
  await expect(page.getByText('Available', { exact: true })).toBeVisible();
  await page.getByLabel('City, town, or location').fill('Kampala');
  await page.getByRole('textbox', { name: 'About me' }).fill('I help learners build confidence and practical skills.');
}

async function completeMentorshipAreas(page: Page) {
  await page.getByLabel('Main mentoring focus').fill('Math and study skills');
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mathematics', exact: true }).last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Live video chats').check();
}

test.beforeEach(async ({ page }) => {
  await openWizard(page);
});

test('blocks invalid About me state and shows actionable validation feedback', async ({ page }) => {
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'About me' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Required.' })).toHaveCount(2);
  await expect(page.getByText('Use 5–30 valid characters.', { exact: true })).toBeVisible();
  await expect(page.getByText('Add a short introduction.', { exact: true })).toBeVisible();
  await expect(page.getByPlaceholder('yourname')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('City, town, or location')).toHaveAttribute('aria-invalid', 'true');

  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Mentorship areas' })).toBeVisible();
});

test('navigates forward and back through four pages while retaining form state', async ({ page }) => {
  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Mentorship areas' })).toBeVisible();

  await completeMentorshipAreas(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Learners' })).toBeVisible();

  await page.getByLabel('Primary learners').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Social links', exact: true })).toBeVisible();

  await expect.poll(() => page.evaluate(() => {
    const saved = localStorage.getItem('mentory-profile-draft:e2e-user');
    if (!saved) return null;
    const draft = JSON.parse(saved);
    return {
      step: draft.step,
      displayName: draft.profile?.displayName,
      primaryLearnerSelected: draft.profile?.targetAudience?.includes('Primary learners') ?? false,
    };
  })).toEqual({ step: 3, displayName: 'Taylor Mentor', primaryLearnerSelected: true });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Social links', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Learners' })).toBeVisible();
  await expect(page.getByLabel('Primary learners')).toBeChecked();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Mentorship areas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mathematics', exact: true }).last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Live video chats')).toBeChecked();

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'About me' })).toBeVisible();
  await expect(page.getByLabel('Name shown on your profile')).toHaveValue('Taylor Mentor');
  await expect(page.getByLabel('City, town, or location')).toHaveValue('Kampala');
});

test('validates social URL state and submits the preserved profile on completion', async ({ page }) => {
  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await completeMentorshipAreas(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Primary learners').check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByRole('checkbox', { name: 'Website' }).check();
  const websiteInput = page.getByLabel('Website link or username');
  await websiteInput.fill('http://unsafe.example');
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page.getByRole('heading', { name: 'Social links', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Use https://.');
  await expect(websiteInput).toHaveAttribute('aria-invalid', 'true');

  await websiteInput.fill('https://mentor.example');
  await page.getByRole('button', { name: 'Finish setup' }).click();

  const result = page.getByTestId('submitted-profile');
  await expect(result).toBeVisible();
  await expect(result).toContainText('Taylor Mentor');
  await expect(result).toContainText('Mathematics');
  await expect(result).toContainText('Primary learners');
  await expect(result).toContainText('https://mentor.example');
});
