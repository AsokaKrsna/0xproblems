import { getProgramName } from './dataAccess'
import type { ProblemsDataset } from './types'

export interface ProgramScope {
  name: string
  edition: string | null
}

export interface AtlasLocation {
  viewMode: 'map' | 'list'
  mapFace: 'topic' | 'program'
  programScope: ProgramScope | null
  selectedCategory: string
  searchQuery: string
  buildTypeFilter: string
  regionFilter: string
  minRelevance: number
  crossListedOnly: boolean
  problemId: string | null
}

export const relevanceOptions = [0, 7, 8, 9]

export function readAtlasLocation(url: URL, dataset: ProblemsDataset): AtlasLocation {
  const params = url.searchParams
  const category = params.get('category')
  const program = params.get('program')
  const edition = params.get('edition')
  const programItems = program ? dataset.master.filter(item => getProgramName(item) === program) : []
  const build = params.get('build')
  const region = params.get('region')
  const relevance = Number(params.get('relevance'))

  return {
    viewMode: params.get('view') === 'explorer' ? 'list' : 'map',
    mapFace: params.get('group') === 'program' || programItems.length > 0 ? 'program' : 'topic',
    programScope: program && programItems.length ? {
      name: program,
      edition: programItems.some(item => item.editionYear === edition) ? edition : null,
    } : null,
    selectedCategory: dataset.categories.find(item => item.name === category)?.name ?? 'ALL',
    searchQuery: params.get('q') ?? '',
    buildTypeFilter: dataset.master.find(item => item.buildType === build)?.buildType ?? 'ALL',
    regionFilter: dataset.master.find(item => item.region === region)?.region ?? 'ALL',
    minRelevance: relevanceOptions.includes(relevance) ? relevance : 0,
    crossListedOnly: params.get('cross-listed') === '1',
    problemId: params.get('problem'),
  }
}

export function writeAtlasLocation(url: URL, state: AtlasLocation) {
  const program = state.mapFace === 'program' ? state.programScope : null
  const values = {
    view: state.viewMode === 'list' ? 'explorer' : null,
    group: state.mapFace === 'program' ? 'program' : null,
    program: program?.name ?? null,
    edition: program?.edition ?? null,
    category: state.selectedCategory === 'ALL' ? null : state.selectedCategory,
    q: state.searchQuery.trim() || null,
    build: state.buildTypeFilter === 'ALL' ? null : state.buildTypeFilter,
    region: state.regionFilter === 'ALL' ? null : state.regionFilter,
    relevance: state.minRelevance ? String(state.minRelevance) : null,
    'cross-listed': state.crossListedOnly ? '1' : null,
    problem: state.problemId,
  }
  for (const [key, value] of Object.entries(values)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  return url
}
