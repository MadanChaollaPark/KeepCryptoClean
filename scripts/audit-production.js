'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const lowerSeverities = ['info', 'low', 'moderate'];
const blockingSeverities = ['high', 'critical'];
const severities = [...lowerSeverities, ...blockingSeverities];

function auditArguments(auditAll) {
  const args = ['audit', '--level', 'info', '--json'];
  if (!auditAll) args.push('--groups', 'dependencies');
  return args;
}

function parseAuditReport(output) {
  const advisories = [];
  let counts;

  for (const line of output.split(/\r?\n/)) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      // Yarn can emit plain-text status lines alongside JSON.
      continue;
    }

    if (record?.type === 'auditSummary') {
      const reported = record.data?.vulnerabilities;
      if (
        counts ||
        !severities.every(
          severity =>
            Number.isSafeInteger(reported?.[severity]) &&
            reported[severity] >= 0,
        )
      ) {
        throw new Error('Yarn returned an invalid audit summary.');
      }
      counts = reported;
    }

    if (record?.type === 'auditAdvisory') {
      const advisory = record.data?.advisory;
      const id = advisory?.github_advisory_id || advisory?.id;
      if (!severities.includes(advisory?.severity) || !id) {
        throw new Error('Yarn returned an invalid audit advisory.');
      }
      advisories.push({
        severity: advisory.severity,
        id: String(id),
        module: advisory.module_name,
        path: record.data?.resolution?.path,
      });
    }
  }

  if (!counts) throw new Error('Yarn did not return an audit summary.');
  for (const severity of lowerSeverities) {
    const rows = advisories.filter(advisory => advisory.severity === severity);
    if (rows.length !== counts[severity]) {
      throw new Error(
        `Yarn returned incomplete ${severity} severity advisory details.`,
      );
    }
  }
  return { advisories, counts };
}

function auditFailures({ advisories, counts }, register, now = Date.now()) {
  const blocking = advisories.filter(item =>
    blockingSeverities.includes(item.severity),
  );
  if (blocking.length || counts.high || counts.critical) {
    return [
      `High/critical dependency advisories reported (${counts.high} high, ${counts.critical} critical):`,
      ...blocking.map(
        item => `- ${item.severity} ${item.id} ${item.module}: ${item.path}`,
      ),
    ];
  }

  const registeredIds = new Set(register.match(/GHSA-[a-z0-9-]+/gi) || []);
  const unknownLower = [...new Set(advisories.map(item => item.id))].filter(
    id => !registeredIds.has(id),
  );
  const nextReview = register.match(
    /^Next review:\s*(\d{4}-\d{2}-\d{2})/m,
  )?.[1];
  const reviewDeadline = Date.parse(`${nextReview || ''}T23:59:59Z`);
  const failures = [];
  if (!Number.isFinite(reviewDeadline) || now > reviewDeadline) {
    failures.push(
      'Dependency exception register is missing or past its next-review date.',
    );
  }
  if (unknownLower.length > 0) {
    failures.push(
      'Unregistered lower-severity dependency advisories:',
      ...unknownLower.map(id => `- ${id}`),
    );
  }
  return failures;
}

function run() {
  const auditAll = process.argv.includes('--all');
  const windows = process.platform === 'win32';
  // Windows needs a shell for the .cmd shim. All arguments are fixed above.
  const audit = spawnSync(
    windows ? 'yarn.cmd' : 'yarn',
    auditArguments(auditAll),
    {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
      shell: windows,
    },
  );

  let report;
  try {
    if (audit.error) throw audit.error;
    if (audit.signal)
      throw new Error(`Yarn was terminated by ${audit.signal}.`);
    report = parseAuditReport(audit.stdout);
  } catch (error) {
    if (audit.stderr) console.error(audit.stderr.trim());
    console.error(`Unable to audit dependencies: ${error.message}`);
    return 2;
  }

  const register = fs.readFileSync(
    path.resolve(__dirname, '../docs/DEPENDENCY_EXCEPTIONS.md'),
    'utf8',
  );
  const failures = auditFailures(report, register);
  if (failures.length > 0) {
    for (const failure of failures) console.error(failure);
    return 1;
  }

  console.log(
    `${auditAll ? 'Full toolchain' : 'Production dependency'} audit passed: 0 high, 0 critical.`,
  );
  if (report.advisories.length > 0) {
    console.log(
      `${report.advisories.length} lower-severity audit paths are current in docs/DEPENDENCY_EXCEPTIONS.md.`,
    );
  }
  return 0;
}

if (require.main === module) process.exitCode = run();

module.exports = { auditArguments, auditFailures, parseAuditReport };
