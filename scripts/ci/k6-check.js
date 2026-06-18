#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const argvReport = process.argv[2];
const reportPath = process.env.K6_REPORT_PATH || argvReport || 'reports/k6-report.json';
const maxP95 = parseFloat(process.env.K6_MAX_P95_MS || '500');
const maxFailure = parseFloat(process.env.K6_MAX_FAILURE_RATE || '0.01');

function getMetricsFromReport(d) {
  if (!d) return null;
  if (d.metrics) return d.metrics;
  if (Array.isArray(d) && d.length && d[0].metrics) return d[0].metrics;
  return null;
}

try {
  if (!fs.existsSync(reportPath)) {
    console.error('k6 report not found at', reportPath);
    process.exit(2);
  }
  const raw = fs.readFileSync(reportPath, 'utf8');
  const data = JSON.parse(raw);
  const metrics = getMetricsFromReport(data);
  if (!metrics) {
    console.error('No metrics object found in k6 report');
    process.exit(2);
  }

  const p95 = metrics['http_req_duration'] && metrics['http_req_duration'].values && (metrics['http_req_duration'].values['p(95)'] ?? metrics['http_req_duration'].values['p(95)']);
  const failRate = metrics['http_req_failed'] && metrics['http_req_failed'].values && (metrics['http_req_failed'].values['rate'] ?? metrics['http_req_failed'].values['p(95)'] ?? metrics['http_req_failed'].values['count']);

  console.log('k6 metrics summary:');
  console.log('  p95 http_req_duration:', p95);
  console.log('  http_req_failed rate:', failRate);
  console.log('Thresholds:');
  console.log('  maxP95 (ms):', maxP95);
  console.log('  maxFailureRate:', maxFailure);

  let failed = false;
  if (p95 != null) {
    if (p95 > maxP95) {
      console.error(`FAIL: p95 ${p95}ms > threshold ${maxP95}ms`);
      failed = true;
    }
  } else {
    console.warn('Warning: p95 metric not found in report');
  }

  if (failRate != null) {
    if (failRate > maxFailure) {
      console.error(`FAIL: failure rate ${failRate} > threshold ${maxFailure}`);
      failed = true;
    }
  } else {
    console.warn('Warning: http_req_failed rate not found in report');
  }

  if (failed) process.exit(1);
  console.log('k6 thresholds OK');
  process.exit(0);
} catch (err) {
  console.error('Error parsing k6 report:', err && err.message ? err.message : err);
  process.exit(2);
}
