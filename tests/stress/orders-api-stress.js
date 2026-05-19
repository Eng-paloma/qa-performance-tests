import { check, sleep } from 'k6';
import http from 'k6/http';
import { env } from '../../config/environments.js';
import { failedChecks } from '../common/metrics.js';

export const options = {
  scenarios: {
    stress_profile: {
      executor: 'ramping-vus',
      stages: [
        { duration: '2m', target: 30 },
        { duration: '3m', target: 80 },
        { duration: '3m', target: 150 },
        { duration: '2m', target: 220 },
        { duration: '3m', target: 0 }
      ]
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.05'],
    checks: ['rate>0.95']
  }
};

export default function () {
  const res = http.get(`${env.baseUrl}/public/crocodiles/`);
  const ok = check(res, {
    'stress -> status 200': (r) => r.status === 200 || r.status === 429
  });

  failedChecks.add(ok ? 0 : 1);
  sleep(0.5);
}
