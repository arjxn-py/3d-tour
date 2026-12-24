const path = require('path');
const { expect, test } = require('@playwright/test');

const FLAT = path.join(__dirname, 'flat.png');

// Nothing here depends on the internet: the ground is flat and everything else is unreachable.
async function goOffline(page) {
  await page.route(/^https:/, route => route.abort());
  await page.route(/tiles\.mapterhorn\.com/, route =>
    route.fulfill({ path: FLAT, headers: { 'access-control-allow-origin': '*' } })
  );
}

async function newTour(page) {
  await page.goto('/lab?reset');
  await page.getByRole('button', { name: 'Jupytour' }).click();
  await page.getByRole('button', { name: 'See the map' }).click({ timeout: 60_000 });
  await expect(highlights(page).first()).toContainText('Eiffel Tower', { timeout: 60_000 });
}

const highlights = page => page.getByRole('region', { name: 'Places around you' }).getByRole('listitem');
const myPlaces = page => page.getByRole('region', { name: 'My tour' }).getByRole('listitem');
const card = page => page.locator('.jp-Jupytour-visitCard');
const looking = page => page.locator('.jp-Jupytour-looking');

test.beforeEach(async ({ page }) => {
  await goOffline(page);
  await newTour(page);
});

test('goes through the stops of a tour', async ({ page }) => {
  await page.getByRole('button', { name: 'Take the tour' }).click();
  await expect(card(page)).toContainText('Eiffel Tower');
  await expect(card(page)).toContainText('1 of 8');
  await page.getByRole('button', { name: 'Next stop' }).click();
  await expect(card(page)).toContainText('2 of 8');
  await page.getByRole('button', { name: 'Close' }).last().click();
  await expect(card(page)).toBeHidden();
});

test('looks around and comes back with Escape', async ({ page }) => {
  await page.getByRole('button', { name: 'Stand here' }).first().click();
  await expect(looking(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(looking(page)).toHaveCount(0);
});

test('goes to another city', async ({ page }) => {
  await page.getByRole('button', { name: 'Paris', exact: true }).click();
  await page.getByRole('button', { name: 'Agra', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Agra' })).toBeVisible();
  await expect(highlights(page).first()).toContainText('Taj Mahal');
});

test('keeps my places in the map', async ({ page }) => {
  await page.getByRole('button', { name: 'My tour', exact: true }).click();
  await page.getByRole('button', { name: 'Add this spot' }).click();
  await page.getByLabel('Name').fill('<b>My roof</b>');
  await page.getByLabel('What should visitors know?').fill('Come at sunset.');
  await page.getByRole('dialog').getByRole('button').last().click();
  await expect(myPlaces(page)).toHaveCount(1);
  await expect(myPlaces(page)).toContainText('<b>My roof</b>');
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForTimeout(3000);

  await page.reload();
  await page.getByRole('button', { name: 'Back to the map' }).first().click({ timeout: 60_000 });
  await page.getByRole('button', { name: 'My tour', exact: true }).click();
  await expect(myPlaces(page)).toContainText('<b>My roof</b>');
});
