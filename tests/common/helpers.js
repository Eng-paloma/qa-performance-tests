import http from 'k6/http';
import { check, sleep } from 'k6';
import { failedChecks } from './metrics.js';

export function getProducts(baseUrl) {
  const res = http.get(`${baseUrl}/public/crocodiles/`);
  const ok = check(res, {
    'GET /crocodiles -> status 200': (r) => r.status === 200,
    'GET /crocodiles -> p95 < 800ms': (r) => r.timings.duration < 800
  });

  failedChecks.add(ok ? 0 : 1);
  sleep(Math.random() * 2 + 1);

  return res;
}

export function maybeCreateAuth(baseUrl) {
  if (!__ENV.API_TOKEN) {
    return;
  }

  const payload = JSON.stringify({
    username: 'testuser',
    password: 'testpass'
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Token ${__ENV.API_TOKEN}`
    }
  };

  const res = http.post(`${baseUrl}/auth/token/login/`, payload, params);
  const ok = check(res, {
    'POST /auth/token/login -> status 200|400': (r) => [200, 400].includes(r.status)
  });

  failedChecks.add(ok ? 0 : 1);
  sleep(Math.random() + 0.5);
}
