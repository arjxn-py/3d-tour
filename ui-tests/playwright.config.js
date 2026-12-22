module.exports = {
  timeout: 90_000,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://localhost:8999', viewport: { width: 1440, height: 900 }, trace: 'on-first-retry' },
  webServer: {
    command: 'pnpm run start',
    url: 'http://localhost:8999/lab',
    timeout: 120_000,
    reuseExistingServer: !process.env.CI
  }
};
