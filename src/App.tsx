import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Hexagon, List, Search, SlidersHorizontal, X } from 'lucide-react'
import { readAtlasLocation, relevanceOptions, writeAtlasLocation, type AtlasLocation } from './atlasLocation'
import { getProgramName, loadSearchDescriptions } from './dataAccess'
import type { ProblemItem, ProblemsDataset } from './types'
import { HexMap } from './components/HexMap'
import { ProblemList } from './components/ProblemList'
import { ProblemDrawer } from './components/ProblemDrawer'
import { ProgramMap } from './components/ProgramMap'

export function App({ dataset }: { dataset: ProblemsDataset }) {
  const [location, setLocation] = useState(() => readAtlasLocation(new URL(window.location.href), dataset))
  const currentLocation = useRef(location)
  const { viewMode, mapFace, programScope, selectedCategory, searchQuery, buildTypeFilter, regionFilter, minRelevance, crossListedOnly, problemId } = location
  const navigate = useCallback((changes: Partial<AtlasLocation>, mode: 'push' | 'replace' = 'push') => {
    const next = { ...currentLocation.current, ...changes }
    currentLocation.current = next
    setLocation(next)
    const url = writeAtlasLocation(new URL(window.location.href), next)
    if (url.href === window.location.href) return
    if (mode === 'replace') window.history.replaceState(window.history.state, '', url)
    else window.history.pushState(null, '', url)
  }, [])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(() => Boolean(searchQuery))

  useEffect(() => {
    const restoreLocation = () => {
      const next = readAtlasLocation(new URL(window.location.href), dataset)
      currentLocation.current = next
      setLocation(next)
      setSearchOpen(Boolean(next.searchQuery))
      setFiltersOpen(false)
    }
    window.addEventListener('popstate', restoreLocation)
    return () => window.removeEventListener('popstate', restoreLocation)
  }, [dataset])

  const [descriptionIndex, setDescriptionIndex] = useState<Record<string, string> | null>(null)
  const [searchError, setSearchError] = useState(false)
  const [searchAttempt, setSearchAttempt] = useState(0)
  const searchRequested = Boolean(searchQuery.trim())
  const searchLoading = searchRequested && !descriptionIndex && !searchError

  useEffect(() => {
    setSearchError(false)
    if (!searchRequested || descriptionIndex) return
    let active = true
    loadSearchDescriptions().then(index => {
      if (active) setDescriptionIndex(index)
    }).catch(() => {
      if (active) setSearchError(true)
    })
    return () => { active = false }
  }, [searchRequested, descriptionIndex, searchAttempt])
  const activeCategory = dataset.categories.find(category => category.name === selectedCategory)
  const selectedProblem = problemId ? (
    activeCategory?.items.find(item => item.masterId === problemId)
    ?? dataset.master.find(item => item.masterId === problemId)
    ?? dataset.archived?.find(item => item.masterId === problemId)
    ?? dataset.categories.flatMap(category => category.items).find(item => item.masterId === problemId)
    ?? null
  ) : null
  const selectProblem = useCallback((item: ProblemItem | null) => {
    navigate({ problemId: item?.masterId ?? null }, 'replace')
  }, [navigate])
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const buildTypes = useMemo(() => [...new Set(dataset.master.map(item => item.buildType).filter(Boolean))].sort(), [])
  const regions = useMemo(() => [...new Set(dataset.master.map(item => item.region).filter(Boolean))].sort(), [])

  useEffect(() => {
    if (searchOpen && !currentLocation.current.problemId) searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      const isEditing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
      if ((event.key === '/' || event.key.toLowerCase() === 'f') && !selectedProblem && !isEditing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        setSearchOpen(true)
        searchInputRef.current?.focus()
      }
      if (event.key === 'Escape') {
        if (selectedProblem) selectProblem(null)
        else if (filtersOpen) { setFiltersOpen(false); filterButtonRef.current?.focus() }
        else if (searchOpen) { setSearchOpen(false); navigate({ searchQuery: '' }, 'replace'); searchButtonRef.current?.focus() }
        else if (mapFace === 'program' && programScope) navigate({ programScope: null })
        else navigate({ selectedCategory: 'ALL' })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedProblem, selectProblem, filtersOpen, searchOpen, mapFace, programScope, navigate])

  const matchesFilters = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return (item: ProblemItem) => {
      if (buildTypeFilter !== 'ALL' && item.buildType !== buildTypeFilter) return false
      if (regionFilter !== 'ALL' && item.region !== regionFilter) return false
      if (item.relevance2026 < minRelevance) return false
      if (crossListedOnly && !item.otherCategories.length) return false
      return !query || [item.id, item.masterId, item.sourceId, item.title, descriptionIndex?.[item.descriptionKey ?? ''] ?? item.description, item.subDomain, item.domain, item.competition, item.programSeries ?? '', item.editionYear, item.agency]
        .some(value => value.toLowerCase().includes(query))
    }
  }, [searchQuery, buildTypeFilter, regionFilter, minRelevance, crossListedOnly, descriptionIndex])

  const filteredByCategory = useMemo(() => new Map(dataset.categories.map(category => [category.name, category.items.filter(matchesFilters)])), [matchesFilters])
  const matchingMaster = useMemo(() => dataset.master.filter(matchesFilters), [matchesFilters])
  const categoryItems = activeCategory?.items ?? dataset.master
  const categoryMatches = activeCategory ? filteredByCategory.get(activeCategory.name) ?? [] : matchingMaster
  const activeProgramScope = mapFace === 'program' ? programScope : null
  const inProgramScope = (item: ProblemItem) => activeProgramScope &&
    getProgramName(item) === activeProgramScope.name &&
    (activeProgramScope.edition === null || item.editionYear === activeProgramScope.edition)
  const visibleItems = activeProgramScope ? categoryMatches.filter(inProgramScope) : categoryMatches
  const filters = [
    { label: 'Build type', value: buildTypeFilter !== 'ALL' ? buildTypeFilter : '', clear: () => navigate({ buildTypeFilter: 'ALL' }) },
    { label: 'Region', value: regionFilter !== 'ALL' ? regionFilter : '', clear: () => navigate({ regionFilter: 'ALL' }) },
    { label: 'Minimum relevance', value: minRelevance ? `Relevance ${minRelevance}+` : '', clear: () => navigate({ minRelevance: 0 }) },
    { label: 'Cross-listed only', value: crossListedOnly ? 'Cross-listed only' : '', clear: () => navigate({ crossListedOnly: false }) },
  ].filter(filter => filter.value)
  const hasActiveFilters = filters.length > 0 || searchRequested
  const scopeTotal = activeProgramScope ? categoryItems.filter(inProgramScope).length : activeCategory?.items.length ?? dataset.totalUnique
  const resultCount = `${visibleItems.length} ${visibleItems.length === 1 ? 'result' : 'results'}`
  const searchScope = activeProgramScope ? (activeProgramScope.edition === null ? ' in this program' : ' in this edition')
    : activeCategory ? ' in this category' : ''
  const programCount = new Set(dataset.master.map(getProgramName)).size
  const clearedFilters = { searchQuery: '', buildTypeFilter: 'ALL', regionFilter: 'ALL', minRelevance: 0, crossListedOnly: false }
  const selectCategory = (name: string) => {
    navigate({ selectedCategory: name, problemId: null })
    setFiltersOpen(false)
    if (filtersOpen) filterButtonRef.current?.focus()
  }
  const jumpCategory = (name: string, masterId: string) => {
    const item = dataset.categories.find(category => category.name === name)?.items.find(problem => problem.masterId === masterId)
    if (item) navigate({ selectedCategory: name, mapFace: 'topic', programScope: null, problemId: item.masterId })
  }

  const isTopicOverview = viewMode === 'map' && mapFace === 'topic' && !activeCategory
  const footerAction = viewMode === 'map' ? 'Browse problems' : 'Return to the map'

  return (
    <div className={isTopicOverview ? 'atlas-app atlas-overview' : 'atlas-app'}>
      <a className="skip-link" href="#workspace">Skip to problems</a>
      <header className="topbar">
        <nav className="view-tabs" aria-label="View">
          <button className={viewMode === 'map' ? 'is-active' : ''} onClick={() => navigate({ viewMode: 'map' })} aria-pressed={viewMode === 'map'}><Hexagon size={14} /> Map</button>
          <button className={viewMode === 'list' ? 'is-active' : ''} onClick={() => navigate({ viewMode: 'list' })} aria-pressed={viewMode === 'list'}><List size={15} /> Explorer</button>
        </nav>
        <button className="wordmark" aria-label="0xProblems home" onClick={() => {
          navigate({ ...clearedFilters, selectedCategory: 'ALL', programScope: null, mapFace: 'topic', viewMode: 'map', problemId: null })
          setFiltersOpen(false)
          setSearchOpen(false)
        }}>
          <span className="brand-symbol" aria-hidden="true"><Hexagon size={23} strokeWidth={1.1} /><span /></span>
          <span><span className="brand-prefix">0x</span>PROBLEMS</span>
        </button>
        <div className="header-actions">
          <button aria-label="Find" ref={searchButtonRef} className={`quiet-button ${searchOpen || searchQuery ? 'is-selected' : ''}`} onClick={() => setSearchOpen(value => !value)} aria-expanded={searchOpen} aria-controls="atlas-search"><Search size={14} /><span>Find</span><kbd>F</kbd></button>
          <button aria-label="Filters" ref={filterButtonRef} className={`quiet-button ${filtersOpen || filters.length ? 'is-selected' : ''}`} onClick={() => setFiltersOpen(value => !value)} aria-expanded={filtersOpen} aria-controls="atlas-filters"><SlidersHorizontal size={14} /><span>Filters</span>{filters.length > 0 && <span className="filter-count">{filters.length}</span>}</button>
        </div>
      </header>

      {searchOpen && <div className="search-strip" id="atlas-search">
        <Search size={17} />
        <input ref={searchInputRef} type="search" aria-label="Search problems" placeholder="Search problems, agencies, domains…" value={searchQuery} onChange={event => navigate({ searchQuery: event.target.value }, 'replace')} />
        <span className="search-result-count" aria-live="polite">{searchLoading ? 'Searching specifications…' : `${resultCount}${searchScope}`}</span>
        <button className="icon-button" aria-label="Close search" onClick={() => { setSearchOpen(false); navigate({ searchQuery: '' }, 'replace'); searchButtonRef.current?.focus() }}><X size={17} /></button>
      </div>}

      {searchOpen && searchError && <p className="search-error" role="alert">Specification search could not load. Title and metadata search still work. <button onClick={() => setSearchAttempt(value => value + 1)}>Retry</button></p>}

      <div className="workspace" id="workspace" tabIndex={-1}>
        {filtersOpen && <button className="filter-scrim" aria-label="Close filters" onClick={() => setFiltersOpen(false)} />}
        {filtersOpen && <aside className="filter-panel" id="atlas-filters" aria-label="Categories and filters">
          <div className="panel-heading"><h2>Refine the atlas</h2><button className="icon-button" aria-label="Close filters" onClick={() => { setFiltersOpen(false); filterButtonRef.current?.focus() }}><X size={17} /></button></div>
          <div className="filter-panel-body">
            <h3>Categories</h3>
            <button className={`category-option ${selectedCategory === 'ALL' ? 'is-selected' : ''}`} onClick={() => selectCategory('ALL')}><span>All problems</span><span>{matchingMaster.length}</span></button>
            {dataset.categories.map(category => <button key={category.name} className={`category-option ${selectedCategory === category.name ? 'is-selected' : ''}`} onClick={() => selectCategory(category.name)}><span>{category.name}</span><span>{filteredByCategory.get(category.name)?.length}</span></button>)}
            <div className="filter-fields">
              <label htmlFor="build-type">Build type</label>
              <select id="build-type" value={buildTypeFilter} onChange={event => navigate({ buildTypeFilter: event.target.value })}><option value="ALL">All build types</option>{buildTypes.map(type => <option key={type}>{type}</option>)}</select>
              <label htmlFor="region">Region</label>
              <select id="region" value={regionFilter} onChange={event => navigate({ regionFilter: event.target.value })}><option value="ALL">All regions</option>{regions.map(region => <option key={region}>{region}</option>)}</select>
              <fieldset><legend>Minimum 2026 relevance</legend><div className="score-options">{relevanceOptions.map(value => <button key={value} aria-pressed={minRelevance === value} className={minRelevance === value ? 'is-active' : ''} onClick={() => navigate({ minRelevance: value })}>{value === 0 ? 'Any' : `${value}+`}</button>)}</div></fieldset>
              <label className="checkbox-label"><input type="checkbox" checked={crossListedOnly} onChange={event => navigate({ crossListedOnly: event.target.checked })} /><span>Cross-listed problems only</span>{crossListedOnly && <Check size={14} />}</label>
            </div>
          </div>
          <button className="reset-button" onClick={() => navigate(clearedFilters)} disabled={!hasActiveFilters}>Reset filters {hasActiveFilters && <X size={13} />}</button>
        </aside>}

        <main className={`main-workspace ${viewMode === 'list' ? 'list-mode' : ''}`}>
          <div className="workspace-toolbar">
            <div className="breadcrumb">
              <h1 className={activeCategory || activeProgramScope ? 'sr-only' : undefined}>Cybersecurity problem atlas</h1>
              {activeCategory && <><button onClick={() => selectCategory('ALL')}><ArrowLeft size={13} /> All categories</button><span>/</span><span className="accent-text">{activeCategory.name}</span></>}
              {activeProgramScope && <><button onClick={() => navigate({ programScope: null })}><ArrowLeft size={13} /> All programs</button><span>/</span><span className="accent-text">{activeProgramScope.name}{activeProgramScope.edition !== null && ` · ${activeProgramScope.edition || 'Edition not specified'}`}</span></>}
            </div>
            {viewMode === 'map' && <div className="map-face-tabs view-tabs" role="group" aria-label="Map grouping">
              <button type="button" aria-pressed={mapFace === 'topic'} className={mapFace === 'topic' ? 'is-active' : ''} onClick={() => navigate({ mapFace: 'topic' })}>Topic</button>
              <button type="button" aria-pressed={mapFace === 'program'} className={mapFace === 'program' ? 'is-active' : ''} onClick={() => navigate({ mapFace: 'program' })}>Program</button>
            </div>}
            <span className="workspace-total">{hasActiveFilters ? `${visibleItems.length} of ${scopeTotal}` : scopeTotal} {scopeTotal === 1 && !hasActiveFilters ? 'problem' : 'problems'}</span>
          </div>
          {hasActiveFilters && <div className="active-filters" role="group" aria-label="Active search and filters">
            {searchRequested && <button aria-label={`Clear search: ${searchQuery.trim()}`} onClick={() => navigate({ searchQuery: '' })}><span>“{searchQuery.trim()}”</span><X size={13} /></button>}
            {filters.map(filter => <button key={filter.label} aria-label={`Clear ${filter.label.toLowerCase()} filter`} onClick={filter.clear}><span>{filter.value}</span><X size={13} /></button>)}
          </div>}
          {viewMode === 'map' && (mapFace === 'topic'
            ? <HexMap categories={dataset.categories} filteredByCategory={filteredByCategory} selectedCategory={selectedCategory} selectedProblem={selectedProblem} onSelectCategory={selectCategory} onSelectProblem={selectProblem} />
            : <ProgramMap items={categoryItems} matches={categoryMatches} scope={programScope} onScopeChange={scope => navigate({ programScope: scope })} onSelectProblem={selectProblem} />)}
          {viewMode === 'list' && <ProblemList items={visibleItems} categories={dataset.categories} selectedCategory={selectedCategory} onSelectCategory={selectCategory} selectedProblem={selectedProblem} onSelectProblem={selectProblem} />}
        </main>
      </div>

      <footer className="atlas-footer">
        <div className="atlas-footer-card atlas-footer-intro">
          <p className="atlas-footer-title">Find a problem worth solving.</p>
          <p className="atlas-footer-detail">Explore published cybersecurity briefs and the topics they connect.</p>
          <button type="button" className="atlas-footer-action" aria-label={footerAction}
            onClick={() => navigate({ viewMode: viewMode === 'map' ? 'list' : 'map' })}>
            <span>{footerAction}</span>
            <ArrowUpRight className="atlas-footer-arrow" size={13} aria-hidden />
            {viewMode === 'map'
              ? <List className="atlas-footer-icon" size={14} aria-hidden />
              : <Hexagon className="atlas-footer-icon" size={14} aria-hidden />}
          </button>
        </div>
        <div className="atlas-footer-card atlas-footer-meta">
          <dl className="atlas-stats" aria-label="Collection totals">
            <div><dt>briefs</dt><dd>{dataset.totalUnique}</dd></div>
            <div><dt>categories</dt><dd>{dataset.categories.length}</dd></div>
            <div><dt>programs</dt><dd>{programCount}</dd></div>
            <div><dt>cross-listed</dt><dd>{dataset.master.filter(item => item.otherCategories.length > 0).length}</dd></div>
          </dl>
          <p className="atlas-footer-detail">Marks are briefs. Lines show shared briefs.</p>
        </div>
      </footer>
      <ProblemDrawer problem={selectedProblem} categories={dataset.categories} onClose={() => selectProblem(null)} onJumpCategory={jumpCategory} />
    </div>
  )
}
export default App
