import { check, sleep } from 'k6';
import http from 'k6/http';
import { env } from '../../config/environments.js';
import { failedChecks } from '../common/metrics.js';

export const options = {
  scenarios: {
    soak_profile: {
      executor: 'constant-vus',
      vus: 25,
      duration: '2h'
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<1000', 'p(99)<1800'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99']
  }
};

export default function () {
  const list = http.get(`${env.baseUrl}/public/crocodiles/`);
  const details = http.get(`${env.baseUrl}/public/crocodiles/2/`);

  const ok = check(list, {
    'soak list -> status 200': (r) => r.status === 200
  }) &&
    check(details, {
      'soak details -> status 200': (r) => r.status === 200
    });

  failedChecks.add(ok ? 0 : 1);
  sleep(1.5);
}
