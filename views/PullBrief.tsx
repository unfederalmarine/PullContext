import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CircleCheck,
  CircleDashed,
  CircleX,
  FileCode2,
  GitBranch,
  GitPullRequest,
  Users,
} from 'lucide-react'
import { Portrait } from '../Portrait'
import { byId, byNumber, data, date, type Request } from '../workspace/data'
import { useBranches } from '../workspace/branches'
import { changes } from '../worktree/model'
import { dependencies, linkedCommits, fileCounts } from './pulls'
import { reviews, reviewTime, status, statuses } from './model'
import './pull.css'

export function BranchLine({ pull }: { pull: Request }) {
  const { production, staging } = useBranches()
  const role =
    pull.targetBranch === production
      ? 'Production'
      : pull.targetBranch === staging
        ? 'Staging'
        : null
  return (
    <div className="pb-branch">
      <GitBranch size={15} />
      <span>{pull.branch}</span>
      {pull.targetBranch && (
        <>
          <span>→</span>
          <span>{pull.targetBranch}</span>
        </>
      )}
      {role && pull.targetBranch?.toLowerCase() !== role.toLowerCase() && (
        <Badge tone={role === 'Production' ? 'success' : 'info'}>{role}</Badge>
      )}
      {pull.labels?.map((label, i) => (
        <span key={i} className="pb-label">
          {label}
        </span>
      ))}
    </div>
  )
}

export function LinkedPRs({ pull, onPull }: { pull: Request; onPull: (id: number) => void }) {
  const links = dependencies(pull, byNumber)
  if (!links.length) return null
  return (
    <div className="pb-group">
      <strong>Depends on</strong>
      {links.map(({ number, pull: p }) => (
        <button key={number} className="pb-link" disabled={!p} onClick={() => onPull(number)}>
          <GitPullRequest size={14} />
          <span>
            #{number} {p?.title ?? 'Outside this snapshot'}
          </span>
          {p && <small>{statuses[status(p)]}</small>}
        </button>
      ))}
    </div>
  )
}

function ChangedFiles({ pull, onFile }: { pull: Request; onFile?: (path: string) => void }) {
  const [limit, setLimit] = useState(5)
  const { files, added, removed, text, binaries, merges, missing } = useMemo(() => {
    const commits = linkedCommits(pull, byId)
    return {
      ...fileCounts(commits),
      files: changes(commits).files,
      missing: pull.commits.length - commits.length,
    }
  }, [pull])
  if (!files.length && !missing && !merges) return null
  const max = Math.max((files[0]?.added ?? 0) + (files[0]?.removed ?? 0), 1)
  return (
    <div className="pb-group">
      <div className="pb-pair">
        <strong>Files in linked commits · {files.length}</strong>
        {text > 0 && (
          <span className="pb-counts">
            <span>+{added}</span> <span>−{removed}</span>
          </span>
        )}
      </div>
      {files.slice(0, limit).map((file) => {
        const label = (
          <>
            <FileCode2 size={14} />
            <span title={file.path}>{file.path}</span>
            <span className="pb-bar">
              <i style={{ width: (100 * file.added) / max + '%' }} />
              <i style={{ width: (100 * file.removed) / max + '%' }} />
            </span>
            {file.binary && !(file.added + file.removed) ? (
              <small>Binary</small>
            ) : (
              <span className="pb-counts">
                <span>+{file.added}</span> <span>−{file.removed}</span>
              </span>
            )}
          </>
        )
        return onFile ? (
          <button className="pb-link" key={file.path} onClick={() => onFile(file.path)}>
            {label}
          </button>
        ) : (
          <div className="pb-link" key={file.path}>
            {label}
          </div>
        )
      })}
      {files.length > limit && (
        <Button size="sm" variant="secondary" onClick={() => setLimit(limit + 25)}>
          Show {Math.min(25, files.length - limit)} more
        </Button>
      )}
      {(missing > 0 || merges > 0 || binaries > 0) && (
        <small>
          {!!missing &&
            (missing === 1 ? '1 commit is ' : missing + ' commits are ') +
              'outside this snapshot. '}
          {!!merges && 'Merge diffs are excluded. '}
          {!!binaries && 'Binary edits have no line counts.'}
        </small>
      )}
    </div>
  )
}

export function PullBrief({
  pull,
  onPull,
  onFile,
}: {
  pull: Request
  onPull: (id: number) => void
  onFile?: (path: string) => void
}) {
  return (
    <div className="pb-brief">
      <div className="pb-byline">
        {pull.author && (
          <>
            <Portrait name={pull.author} demo={data.demo} size={23} />
            <strong>{pull.author}</strong> ·{' '}
          </>
        )}
        {pull.state === 'draft' && <Badge>Draft</Badge>}
        {pull.state === 'closed' && <Badge tone="danger">Closed</Badge>}
        Opened {date(pull.openedAt)}
        {pull.state === 'merged' && (
          <span>
            · Merged {pull.mergedAt != null && date(pull.mergedAt)}{' '}
            {pull.mergedBy && 'by ' + pull.mergedBy}
          </span>
        )}
      </div>
      <BranchLine pull={pull} />
      <div className="pb-group">
        <div className="pb-pair">
          <strong>
            {pull.state !== 'open' && pull.review === 'waiting'
              ? 'No decision recorded'
              : reviews[pull.review]}
          </strong>
          <span>{reviewTime(pull, data.created)}</span>
        </div>
        {!!pull.reviewers?.length && (
          <div className="pb-byline">
            <Users size={14} />
            Reviewers
            {pull.reviewers.map((name) => (
              <span className="pb-name" key={name}>
                <Portrait name={name} size={19} demo={data.demo} />
                {name}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="pb-group">
        <div className="pb-pair">
          <strong>Checks</strong>
          {pull.checks.length ? (
            <span>
              {pull.checks.filter((c) => c.status === 'passed').length} of {pull.checks.length}{' '}
              passed
            </span>
          ) : (
            'None recorded'
          )}
        </div>
        {pull.checks.map(({ name, status }, i) => {
          const Icon =
            status === 'failed' ? CircleX : status === 'passed' ? CircleCheck : CircleDashed
          return (
            <div className="pb-pair" key={i}>
              <span>{name}</span>
              <Badge
                icon={<Icon size={13} />}
                tone={status === 'failed' ? 'danger' : status === 'passed' ? 'success' : 'warning'}
              >
                {status}
              </Badge>
            </div>
          )
        })}
      </div>
      <LinkedPRs pull={pull} onPull={onPull} />
      <ChangedFiles pull={pull} onFile={onFile} />
    </div>
  )
}
