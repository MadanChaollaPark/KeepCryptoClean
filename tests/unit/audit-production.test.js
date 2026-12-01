'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  auditArguments,
  auditFailures,
  parseAuditReport,
} = require('../../scripts/audit-production');

const advisoryId = 'GHSA-test-0000-0001';
const currentTime = Date.parse('2026-12-01T00:00:00Z');
const register = `Next review: 2026-12-31\n${advisoryId}`;

function summary(counts = {}) {
  return {
    type: 'auditSummary',
    data: {
      vulnerabilities: {
        info: 0,
        low: 0,
        moderate: 0,
        high: 0,
        critical: 0,
        ...counts,
      },
    },
  };
}

function advisory(severity, id = advisoryId) {
  return {
    type: 'auditAdvisory',
    data: {
      advisory: {
        severity,
        github_advisory_id: id,
        module_name: 'dependency',
      },
      resolution: { path: 'parent>dependency' },
    },
  };
}

function output(...records) {
  return records.map(record => JSON.stringify(record)).join('\n');
}

test('the production and full audits both request advisory details at every severity', () => {
  assert.deepEqual(auditArguments(true), [
    'audit',
    '--level',
    'info',
    '--json',
  ]);
  assert.deepEqual(auditArguments(false), [
    'audit',
    '--level',
    'info',
    '--json',
    '--groups',
    'dependencies',
  ]);
});

test('lower-severity advice requires a current entry in the register', () => {
  const report = parseAuditReport(
    output(advisory('moderate'), summary({ moderate: 1 })),
  );
  assert.deepEqual(auditFailures(report, register, currentTime), []);
  assert.match(
    auditFailures(report, 'Next review: 2026-12-31', currentTime).join('\n'),
    /Unregistered lower-severity dependency advisories/,
  );
  assert.match(
    auditFailures(report, register, Date.parse('2027-01-01')).join('\n'),
    /past its next-review date/,
  );
});

test('a high or critical summary blocks the audit even without advisory detail', () => {
  const counts = summary({ high: 1, critical: 2 });
  const report = parseAuditReport(output(counts));
  assert.match(
    auditFailures(report, register, currentTime)[0],
    /1 high, 2 critical/,
  );
});

test('missing summary and filtered lower-severity details fail closed', () => {
  assert.throws(() => parseAuditReport('warning'), /audit summary/);
  assert.throws(
    () => parseAuditReport(output(summary({ high: '0' }))),
    /invalid audit summary/,
  );
  assert.throws(
    () => parseAuditReport(output(advisory('low'), summary({ low: 3 }))),
    /incomplete low severity advisory details/,
  );
});
