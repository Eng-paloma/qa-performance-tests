import { check, sleep } from 'k6';
import http from 'k6/http';
import { env } from '../../config/environments.js';
import { failedChecks } from '../common/metrics.js';
import { getProducts } from '../common/helpers.js';

export const options = {
  scenarios: {
    load_profile: {
      executor: 'ramping-vus',
      stages: [
        { duration: '2m', target: 20 },
        { duration: '5m', target: 20 },
        { duration: '2m', target: 0 }
      ]
    }
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800', 'p(99)<1500'],
    checks: ['rate>0.99']
  }
};

export default function () {
  getProducts(env.baseUrl);

  const health = http.get(`${env.baseUrl}/`);
  const ok = check(health, {
    'GET / -> status 200': (r) => r.status === 200
  });

  failedChecks.add(ok ? 0 : 1);
  sleep(1);
}
