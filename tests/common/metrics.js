import { Counter, Rate, Trend } from 'k6/metrics';

export const businessErrors = new Counter('business_errors');
export const failedChecks = new Rate('failed_checks');
export const checkoutLatency = new Trend('checkout_latency', true);
