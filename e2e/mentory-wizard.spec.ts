import { expect, test, type Page } from '@playwright/test';

const fixtureUrl = '/e2e/mentory-wizard.html';

async function expectCurrentStep(page: Page, label: string) {
  await expect(page.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-current', 'step');
}

async function openWizard(page: Page) {
  await page.goto(fixtureUrl);
  await expect(page.getByRole('heading', { name: 'Set up your Mentory profile', exact: true })).toBeVisible();
  await expect(page.getByText('Your answers save as you go. You can come back to them later.', { exact: true })).toBeVisible();
  await expectCurrentStep(page, 'About You');
}

async function completeAboutYou(page: Page) {
  await page.getByLabel('Name shown on your profile').fill('Taylor Mentor');
  await page.getByLabel('City, town, or location').fill('Kampala');
  await page.getByRole('textbox', { name: 'About me' }).fill('I help learners build confidence and practical skills.');
}

async function completeMentorshipAreas(page: Page) {
  await page.getByLabel('Main mentoring focus').fill('Math and study skills');
  await page.getByRole('button', { name: 'Mathematics', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mathematics', exact: true }).last()).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Live video chats').check();
}

async function completeAboutAndMentorship(page: Page) {
  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await completeMentorshipAreas(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Primary learners').check();
  await page.getByRole('button', { name: 'Continue' }).click();
}

test.beforeEach(async ({ page }) => {
  await openWizard(page);
});

test('shows the learner-centered setup visual and opens the first step', async ({ page }) => {
  await page.goto(`${fixtureUrl}?intro=1`);
  await expect(page.getByRole('heading', { name: 'Set up your Mentory profile', exact: true })).toBeVisible();
  const photo = page.getByAltText('A diverse group of learners sharing ideas around a laptop');
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Get started' }).click();
  await expectCurrentStep(page, 'About You');
});

test('blocks invalid About You state and shows actionable validation feedback', async ({ page }) => {
  await page.getByRole('button', { name: 'Continue' }).click();

  await expectCurrentStep(page, 'About You');
  await expect(page.getByRole('alert').filter({ hasText: 'Required.' })).toHaveCount(2);
  await expect(page.getByText('Add a short introduction.', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Mentor username')).toHaveCount(0);
  await expect(page.getByLabel('City, town, or location')).toHaveAttribute('aria-invalid', 'true');

  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectCurrentStep(page, 'Mentorship Areas');
  await expect(page.getByRole('heading', { name: 'Mentorship areas' })).toBeVisible();
});

test('navigates through four pages and restores saved form state after a reload', async ({ page }) => {
  await completeAboutYou(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectCurrentStep(page, 'Mentorship Areas');

  await completeMentorshipAreas(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectCurrentStep(page, 'Learners');

  await page.getByLabel('Primary learners').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expectCurrentStep(page, 'Social Links');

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
  await expectCurrentStep(page, 'Social Links');

  await page.getByRole('button', { name: 'Learners', exact: true }).click();
  await expectCurrentStep(page, 'Learners');
  await expect(page.getByLabel('Primary learners')).toBeChecked();

  await page.getByRole('button', { name: 'Mentorship Areas', exact: true }).click();
  await expectCurrentStep(page, 'Mentorship Areas');
  await expect(page.getByRole('button', { name: 'Mathematics', exact: true }).last()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Live video chats')).toBeChecked();

  await page.getByRole('button', { name: 'About You', exact: true }).click();
  await expectCurrentStep(page, 'About You');
  await expect(page.getByLabel('Name shown on your profile')).toHaveValue('Taylor Mentor');
  await expect(page.getByLabel('City, town, or location')).toHaveValue('Kampala');
});

test('publishes a profile without a duplicate Mentory username', async ({ page }) => {
  const firestoreRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('firestore.googleapis.com')) firestoreRequests.push(request.url());
  });
  await page.goto(fixtureUrl);
  await expect(page.getByLabel('Mentor username')).toHaveCount(0);
  await completeAboutYou(page);
  await page.waitForTimeout(450);
  expect(firestoreRequests).toHaveLength(0);
  await completeAboutAndMentorship(page);
  await page.getByRole('button', { name: 'Finish setup' }).click();

  const result = page.getByTestId('submitted-profile');
  await expect(result).toBeVisible();
  const submitted = JSON.parse((await result.textContent()) || '{}');
  expect(submitted).not.toHaveProperty('username');
  expect(submitted).not.toHaveProperty('usernameLower');
  expect(firestoreRequests).toHaveLength(0);
});

test('validates social URL state and submits the preserved profile on completion', async ({ page }) => {
  await completeAboutAndMentorship(page);

  await page.getByRole('checkbox', { name: 'Website' }).check();
  const websiteInput = page.getByLabel('Website link or username');
  await websiteInput.fill('http://unsafe.example');
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expectCurrentStep(page, 'Social Links');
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
