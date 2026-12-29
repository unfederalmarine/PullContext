import { GitBranch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { branchChoices, defaults, setBranches, useBranches } from './branches'

export function BranchControls() {
  const roles = useBranches()
  if (!branchChoices.length) return null
  return (
    <section className="ls-branches">
      <div>
        <strong>
          <GitBranch size={15} /> Branch settings
        </strong>
        <Button size="sm" variant="ghost" onClick={() => setBranches(defaults)}>
          Reset
        </Button>
      </div>
      {(['production', 'staging'] as const).map((role) => {
        const other = role === 'production' ? 'staging' : 'production'
        return (
          <label key={role}>
            {role === 'production' ? 'Production branch' : 'Staging branch'}
            <select
              aria-label={role === 'production' ? 'Production branch' : 'Staging branch'}
              value={roles[role]}
              onChange={(event) => {
                const name = event.target.value
                const swap = name && roles[other] === name
                setBranches({ ...roles, [role]: name, [other]: swap ? roles[role] : roles[other] })
              }}
            >
              {role === 'staging' && <option value="">None</option>}
              {branchChoices.map((name) => (
                <option
                  key={name}
                  value={name}
                  disabled={role === 'staging' && !roles.staging && name === roles.production}
                >
                  {name}
                </option>
              ))}
            </select>
          </label>
        )
      })}
      <small>
        Labels apply to this report until you reload. Recorded merge targets stay unchanged.
      </small>
    </section>
  )
}
