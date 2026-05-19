export const env = {
  baseUrl: __ENV.BASE_URL || 'https://test-api.k6.io',
  apiToken: __ENV.API_TOKEN || '',
  testDuration: __ENV.TEST_DURATION || '5m'
};
