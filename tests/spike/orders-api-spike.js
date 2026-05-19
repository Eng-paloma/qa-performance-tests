import { check, sleep } from 'k6';
import http from 'k6/http';
import { env } from '../../config/environments.js';
import { failedChecks } from '../common/metrics.js';

export const options = {
  scenarios: {
    spike_profile: {
      executor: 'ramping-vus',
      stages: [
        { duration: '1m', target: 10 },
        { duration: '30s', target: 300 },
        { duration: '2m', target: 300 },
        { duration: '30s', target: 20 },
        { duration: '2m', target: 20 },
        { duration: '1m', target: 0 }
      ]
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<1800'],
    http_req_failed: ['rate<0.03'],
    checks: ['rate>0.97']
  }
};

export default function () {
  const res = http.get(`${env.baseUrl}/public/crocodiles/1/`);

  const ok = check(res, {
    'spike -> status 200': (r) => r.status === 200,
    'spike -> response under 2s': (r) => r.timings.duration < 2000
  });

  failedChecks.add(ok ? 0 : 1);
  sleep(Math.random());
}
