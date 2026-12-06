// Collects this commit's screenshots for VisualCI after an ordinary
// `playwright test --grep @vrt` run (with CI's retries, as vrt-reports.yml runs it).
// A test that passed matched its committed snapshot, so that snapshot stands for
// its render. For a test that still failed after its retries, the last attempt's
// "-actual.png" replaces the snapshot it was compared with.
// Usage: node collect.mjs <results.json> <snapshots dir> <out dir>
import fs from 'node:fs'
import path from 'node:path'

const [resultsFile, snapshotsDir, outDir] = process.argv.slice(2)
const outName = (file) => path.relative(snapshotsDir, file).split(path.sep).join('--')
fs.mkdirSync(outDir, {recursive: true})
let replaced = 0
const visit = (suite) => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      const last = test.results?.[test.results.length - 1]
      if (!last || last.status === 'passed' || last.status === 'skipped') continue
      // paths are as the Playwright container saw them (/github/workspace/...)
      const local = (p) => (p && p.includes('.playwright/') ? p.slice(p.indexOf('.playwright/')) : p)
      const byName = Object.fromEntries((last.attachments ?? []).map((a) => [a.name, local(a.path)]))
      for (const [name, file] of Object.entries(byName)) {
        if (!name.endsWith('-actual.png') || !file) continue
        const expected = byName[name.replace(/-actual\.png$/, '-expected.png')]
        if (!expected || !fs.existsSync(file)) continue
        // the expected attachment points at the snapshot file in the container
        fs.copyFileSync(file, path.join(outDir, outName(expected)))
        replaced++
      }
    }
  }
  for (const child of suite.suites ?? []) visit(child)
}
for (const suite of JSON.parse(fs.readFileSync(resultsFile, 'utf8')).suites ?? []) visit(suite)
console.log(`${replaced} failing screenshots taken from the test results`)
