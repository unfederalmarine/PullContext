import { activity } from './activity.mjs'

// A deterministic, fictional Git history. These identities and IDs are synthetic.
export function example(created = Date.now()) {
  const authors = ['Ada Brooks', 'Emil Lane', 'Noor Ellis', 'Theo Wells', 'Jules Bell']
  const changes = [
    ['Validate page references in legal citations', 'retrieval/citations.ts', 'tests/citations.test.ts'],
    ['Keep case names intact in quoted passages', 'retrieval/citations.ts', 'ui/evidence.tsx'],
    ['Show the source paragraph for each citation', 'ui/evidence.tsx', 'retrieval/citations.ts'],
    ['Index scanned exhibits in the background', 'ingest/documents.ts', 'workers/ocr.ts'],
    ['Retain page boundaries in uploaded contracts', 'ingest/documents.ts', 'ingest/pages.ts'],
    ['Flag missing termination clauses', 'contracts/review.ts', 'contracts/clauses.ts'],
    ['Compare obligations between contract versions', 'contracts/review.ts', 'ui/compare.tsx'],
    ['Group supporting evidence by case', 'ui/evidence.tsx', 'retrieval/search.ts'],
    ['Recheck citations after model updates', 'tests/citations.test.ts', 'models/evaluate.ts'],
    ['Update the document classification model', 'models/classify.ts', 'ingest/documents.ts'],
    ['Add regression cases for contract review', 'tests/contracts.test.ts', 'contracts/review.ts'],
    ['Show extraction progress in the case file', 'ui/upload.tsx', 'ingest/documents.ts'],
    ['Add a release checklist for evidence exports', 'docs/releases.md', 'tests/exports.test.ts'],
    ['De-duplicate documents by source', 'ingest/documents.ts', 'retrieval/search.ts'],
    ['Highlight conflicting clauses in the reader', 'ui/compare.tsx', 'contracts/clauses.ts'],
  ]
  const commits = []
  const tips = new Map()
  const byBranch = new Map()
  function add(branch, age, index, message, merged) {
    const seed = commits.length + 1
    const [subject, ...paths] = changes[index]
    const parents = [tips.get(branch) ?? tips.get('main'), tips.get(merged)].filter(Boolean)
    const id = ((seed * 2654435761) >>> 0).toString(16).padStart(8, '0').repeat(5)
    const files = merged ? [] : paths.map((path, i) => ({
      path, added: 4 + seed * (11 + i) % 48, removed: seed * (7 + i) % 13, binary: false,
    }))
    commits.push({ id, parents, time: created - age * 86400000 - (100 - seed) * 60000,
      author: authors[seed % authors.length], subject: message ?? subject, files })
    tips.set(branch, id)
    if (!byBranch.has(branch)) byBranch.set(branch, [])
    byBranch.get(branch).push(id)
  }
  for (let day = 27; day >= 0; day--) {
    if ([23, 19, 13, 6].includes(day)) continue
    add('main', day, (day * 7 + 12) % changes.length)
    if (day % 3 === 0) add('main', day, (day * 2 + 3) % changes.length)
    if (day <= 21 && day >= 11 && day % 3 !== 2) add('feat/contract-review', day, [5, 6, 10, 14][day % 4])
    if (day === 10) add('main', day, 0, 'Merge contract review and clause comparison', 'feat/contract-review')
    if (day <= 14 && day % 3 !== 1) add('feat/ingestion', day, [13, 4, 11, 3][day % 4])
    if (day <= 8 && day % 4 !== 1) add('feat/citations', day, [0, 1, 2, 8][day % 4])
    if (day === 0) add('feat/citations', day, 2)
    if (day === 0) add('fix/model', day, 9)
  }
  const branches = Array.from(tips, ([name, id]) => ({ name, id, current: name === 'main' }))
  return {
    name: 'My-App', demo: true, created, branches, excluded: 0, commits: commits.reverse(),
    activity: exampleActivity(created, byBranch),
  }
}

function exampleActivity(created, byBranch) {
  const ago = minutes => created - minutes * 60_000
  const check = (name, status = 'passed') => ({ name, status })
  // A day of recorded checks while the contract change was in review.
  // The different schedules make the workload heatmap useful at first open.
  const tasks = [
    ['Review agent', 'Test runner', 'Compare clause versions'],
    ['Contract agent', 'Parser', 'Check termination dates'],
    ['Index agent', 'Index builder', 'Rebuild contract index'],
    ['Docs agent', 'Link checker', 'Validate source links'],
    ['Evaluation agent', 'Model runner', 'Score changed clauses'],
    ['Citation agent', 'Citation search', 'Verify references'],
  ]
  const history = tasks.flatMap(([agent, tool, task], i) =>
    Array.from({ length: 16 + i * 4 }, (_, j) => {
      const start = ago(17200 - (j * (37 + i * 2) + i * 90) % 2400)
      const seconds = 15 + (j * 27 + i * 43) % 110
      return {
        agent, tool, pr: 273, startedAt: start, queuedAt: start - (j * 5 + i + 1) * 1000,
        finishedAt: start + seconds * 1000, tokens: 32 * seconds, costUsd: seconds / 2000,
        steps: [
          { ...check('Load contract sample'), durationMs: 3000 },
          { ...check(task, (j + i) % 17 === 0 ? 'failed' : 'passed'), durationMs: (seconds - 3) * 1000 },
        ],
      }
    }))
  return activity({
    pulls: [
      {
        number: 287, author: 'Emil Lane', targetBranch: 'staging', reviewers: ['Ada Brooks'], labels: ['Model'], updatedAt: ago(16), dependsOn: [285],
        title: 'Update the document classification model', branch: 'fix/model',
        commits: byBranch.get('fix/model'), openedAt: ago(35), reviewedAt: ago(16),
        review: 'changes', state: 'open', checks: [check('Build'), check('Model evaluation', 'failed')],
      },
      {
        number: 286, author: 'Noor Ellis', targetBranch: 'staging', reviewers: ['Jules Bell'], labels: ['Citations'], updatedAt: ago(6),
        title: 'Link citations to their source paragraphs', branch: 'feat/citations',
        commits: byBranch.get('feat/citations'), openedAt: ago(270),
        review: 'waiting', state: 'open', checks: [check('Build'), check('Page references', 'pending')],
      },
      {
        number: 285, author: 'Ada Brooks', targetBranch: 'main', reviewers: ['Theo Wells'], labels: ['Import'], updatedAt: ago(15), queuedAt: ago(15),
        title: 'Skip duplicate documents during import', branch: 'feat/ingestion',
        commits: byBranch.get('feat/ingestion'), openedAt: ago(180), reviewedAt: ago(21),
        review: 'approved', state: 'open', checks: [check('Build'), check('Repeat upload')],
      },
      {
        number: 284, author: 'Jules Bell', targetBranch: 'staging', mergedBy: 'Noor Ellis', mergedAt: ago(18), reviewers: ['Noor Ellis'],
        title: 'Index scanned exhibits in the background', branch: 'main',
        commits: byBranch.get('main').slice(-2), openedAt: ago(45), reviewedAt: ago(33),
        review: 'approved', state: 'merged', checks: [check('Build'), check('Document indexing')],
      },
      {
        number: 273, author: 'Theo Wells', targetBranch: 'staging', mergedBy: 'Ada Brooks', mergedAt: ago(14500), reviewers: ['Ada Brooks'],
        title: 'Compare changes to contract clauses', branch: 'feat/contract-review',
        commits: byBranch.get('feat/contract-review'), openedAt: ago(17280), reviewedAt: ago(15600),
        review: 'approved', state: 'merged', checks: [check('Build'), check('Clause comparison')],
      },
      {
        number: 264, title: 'Group evidence by case', branch: 'feat/evidence', targetBranch: 'staging',
        commits: byBranch.get('main').slice(0, 2), openedAt: ago(41000), reviewedAt: ago(38500),
        author: 'Noor Ellis', mergedBy: 'Theo Wells', mergedAt: ago(37000), reviewers: ['Theo Wells'],
        review: 'approved', state: 'merged', checks: [check('Build'), check('Evidence export')],
      },
    ],
    runs: [
      { agent: 'Citation agent', pr: 286, queuedAt: ago(8), startedAt: ago(6), tool: 'Citation search', tokens: 1824, costUsd: 0.027,
        steps: [{ ...check('Find citations'), durationMs: 9000 }, check('Check page numbers', 'pending')] },
      { agent: 'Review agent', pr: 287, queuedAt: ago(34), startedAt: ago(30), finishedAt: ago(28), tool: 'Model runner', tokens: 4120, costUsd: 0.06,
        steps: [{ ...check('Load examples'), durationMs: 20000 }, { ...check('Classify exhibits', 'failed'), durationMs: 100000 }] },
      { agent: 'Review agent', pr: 285, queuedAt: ago(39), startedAt: ago(38), finishedAt: ago(36), tool: 'Test runner', tokens: 1240, costUsd: 0.015,
        steps: [check('Upload a file twice'), check('Verify one copy was saved')] },
      { agent: 'Citation agent', pr: 286, queuedAt: ago(225), startedAt: ago(219), finishedAt: ago(217), tool: 'Citation search', tokens: 3820, costUsd: 0.051,
        steps: [check('Index source text'), check('Match source paragraphs')] },
      ...history,
    ],
    releases: [
      { name: '2.8.0', stage: 'staging', time: ago(12), prs: [284], targetBranch: 'staging', author: 'Jules Bell',
        checks: [check('Build'), check('Evidence export', 'failed')] },
      { name: '2.7.0', stage: 'staging', time: ago(14400), prs: [273], targetBranch: 'staging', author: 'Theo Wells',
        checks: [check('Build'), check('Clause comparison')] },
      { name: '2.7.0', stage: 'production', time: ago(12960), prs: [273],
        sourceBranch: 'staging', targetBranch: 'main', mergedBy: 'Jules Bell', author: 'Theo Wells', number: 274,
        checks: [check('Build'), check('Clause comparison')] },
      { name: '2.6.0', stage: 'staging', time: ago(36000), prs: [264], targetBranch: 'staging',
        checks: [check('Build'), check('Evidence export')] },
      { name: '2.6.0', stage: 'production', time: ago(35000), prs: [264],
        sourceBranch: 'staging', targetBranch: 'main', mergedBy: 'Emil Lane', author: 'Noor Ellis', number: 265,
        checks: [check('Build'), check('Evidence export')] },
    ],
    dependencies: [
      { from: 'ui/evidence.tsx', to: 'retrieval/citations.ts' },
      { from: 'tests/citations.test.ts', to: 'retrieval/citations.ts' },
      { from: 'retrieval/citations.ts', to: 'retrieval/search.ts' },
      { from: 'ui/upload.tsx', to: 'ingest/documents.ts' },
      { from: 'ingest/documents.ts', to: 'models/classify.ts' },
      { from: 'ingest/documents.ts', to: 'workers/ocr.ts' },
      { from: 'ui/compare.tsx', to: 'contracts/review.ts' },
      { from: 'contracts/review.ts', to: 'contracts/clauses.ts' },
    ],
  })
}
