import { useEffect, useMemo, useRef } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { ProgramScope } from '../atlasLocation'
import { getProgramName } from '../dataAccess'
import type { ProblemItem } from '../types'

interface ProgramMapProps {
  items: ProblemItem[]
  matches: ProblemItem[]
  scope: ProgramScope | null
  onScopeChange: (scope: ProgramScope) => void
  onSelectProblem: (problem: ProblemItem) => void
}

const numberOrder = { numeric: true }

export function ProgramMap({ items, matches, scope, onScopeChange, onSelectProblem }: ProgramMapProps) {
  const programs = useMemo(() => {
    const groups = new Map<string, ProblemItem[]>()
    for (const item of items) {
      const name = getProgramName(item)
      const entries = groups.get(name) ?? []
      entries.push(item)
      groups.set(name, entries)
    }
    return [...groups].sort(([a, aItems], [b, bItems]) => bItems.length - aItems.length || a.localeCompare(b))
  }, [items])
  const matchingIds = new Set(matches.map(item => item.masterId))
  const activeProgram = programs.find(([name]) => name === scope?.name)
  const activeName = activeProgram?.[0]
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (activeName) heading.current?.focus({ preventScroll: true })
  }, [activeName])

  const editions = new Map<string, number>()
  const visibleItems: ProblemItem[] = []
  const organizations = new Set<string>()
  for (const item of activeProgram?.[1] ?? []) {
    const matching = matchingIds.has(item.masterId)
    editions.set(item.editionYear, (editions.get(item.editionYear) ?? 0) + Number(matching))
    if (scope?.edition != null && scope.edition !== item.editionYear) continue
    if (item.agency) organizations.add(item.agency)
    if (matching) visibleItems.push(item)
  }

  return (
    <div className="program-map">
      <section className="program-map-overview" aria-label="Program map">
        <h2>Programs</h2>
        {matches.length ? <ul className="program-map-grid">
          {programs.map(([name, entries]) => {
            const count = entries.filter(item => matchingIds.has(item.masterId)).length
            const selected = name === activeName
            if (!count && !selected) return null
            return <li key={name}>
              <button type="button" className="program-node" aria-pressed={selected} onClick={() => onScopeChange({ name, edition: null })}>
                <span className="program-node-name">{name}<strong>{count}<span className="sr-only"> matching briefs</span></strong></span>
                <span className="program-marks" aria-hidden="true">
                  {entries.map(item => <span key={item.masterId} className={matchingIds.has(item.masterId) ? 'is-matching' : undefined} />)}
                </span>
              </button>
            </li>
          })}
        </ul> : <p className="program-empty">No programs match these filters.</p>}
      </section>
      {activeProgram && <section className="program-inspector" aria-label="Program details">
        <h2 ref={heading} tabIndex={-1}>{activeName}</h2>
        <label className="program-editions">Edition
          <select value={scope?.edition == null ? 'all' : `edition:${scope.edition}`} onChange={event =>
            onScopeChange({ name: activeProgram[0], edition: event.target.value === 'all' ? null : event.target.value.slice(8) })
          }>
            <option value="all">All editions</option>
            {[...editions].sort(([a], [b]) => b.localeCompare(a, undefined, numberOrder)).map(([edition, count]) =>
              <option key={edition} value={`edition:${edition}`}>{edition || 'Edition not specified'} ({count})</option>
            )}
          </select>
        </label>
        <div className="program-results">
          <p aria-live="polite">{visibleItems.length} {visibleItems.length === 1 ? 'brief' : 'briefs'}</p>
          {organizations.size > 0 && <details key={activeName} className="program-organizers">
            <summary>Organizations ({organizations.size})</summary>
            <ul>{[...organizations].sort().map(organization => <li key={organization}>{organization}</li>)}</ul>
          </details>}
        </div>
        <ul className="program-briefs">
          {visibleItems.map(item => <li key={item.masterId}>
            <button type="button" onClick={() => onSelectProblem(item)}>
              <span className="program-brief-id">{item.masterId}{scope?.edition == null && item.editionYear ? ` · ${item.editionYear}` : ''}</span>
              <span>{item.title}<ArrowUpRight size={13} aria-hidden="true" /></span>
            </button>
          </li>)}
        </ul>
        {!visibleItems.length && <p className="program-empty">No briefs match in this selection.</p>}
      </section>}
    </div>
  )
}
