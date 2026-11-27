import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import XLSX from 'xlsx'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

const EXCEL_PATH = path.join(ROOT, 'Classified_Cybersecurity_Problem_statement_collection.xlsx')
const OUT_DIR = path.join(ROOT, 'src', 'data')
const OUT_PATH = path.join(OUT_DIR, 'problems.json')

if (!fs.existsSync(EXCEL_PATH)) {
  console.error(`Missing Excel file at ${EXCEL_PATH}`)
  process.exit(1)
}

const CATEGORY_META = {
  Malware: { code: 'MAL', color: '#f43f5e' },
  LLM: { code: 'LLM', color: '#a855f7' },
  'Network, SIEM & SOC': { code: 'NET', color: '#38bdf8' },
  'Darknet & OSINT': { code: 'DRK', color: '#94a3b8' },
  'Digital Forensics': { code: 'DFR', color: '#2dd4bf' },
  'Phishing & Online Safety': { code: 'PHS', color: '#fb923c' },
  'FinTech & Crypto Fraud': { code: 'FIN', color: '#22c55e' },
  'OT, IoT & Hardware': { code: 'IOT', color: '#eab308' },
  'Defense, Counter-UAS & EW': { code: 'DEF', color: '#60a5fa' },
  'Privacy, Identity & Biometrics': { code: 'PRV', color: '#818cf8' },
  'PQC & Blockchain': { code: 'PQC', color: '#ec4899' },
  'AI Model Security': { code: 'AIM', color: '#f97316' },
  'Cyber Crisis & Policy': { code: 'CRS', color: '#14b8a6' },
}

const FALLBACK_COLORS = [
  '#38bdf8', '#a855f7', '#f43f5e', '#22c55e', '#eab308', '#fb923c', '#2dd4bf',
]

const wb = XLSX.readFile(EXCEL_PATH)

function parseOtherCategories(raw) {
  if (!raw) return []
  const str = String(raw).trim()
  if (!str || str === '—' || str === '-') return []
  return str
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function normalizeRow(row, categoryName) {
  const num = (v) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }
  const programSeries = String(row['Program Series'] ?? '').trim()
  const archiveReason = String(row['Archive Reason'] ?? '').trim()
  return {
    id: String(row['ID'] ?? '').trim(),
    masterId: String(row['Master ID'] ?? '').trim(),
    title: String(row['Title'] ?? '').trim(),
    description: String(row['Description'] ?? '').trim(),
    buildType: String(row['Build Type'] ?? '').trim(),
    domain: String(row['Domain'] ?? '').trim(),
    subDomain: String(row['Sub-Domain'] ?? '').trim(),
    otherCategories: parseOtherCategories(row['Other categories']),
    demandImpact: num(row['Demand/Impact (Approx)']),
    competition: String(row['Competition/Program'] ?? '').trim(),
    ...(programSeries && { programSeries }),
    editionYear: String(row['Edition/Year'] ?? '').trim(),
    region: String(row['Region'] ?? '').trim(),
    agency: String(row['Agency/Organization'] ?? '').trim(),
    sourceUrl: String(row['Source URL'] ?? '').trim(),
    sourceId: String(row['Source ID'] ?? '').trim(),
    relevance2026: num(row['2026 Relevance']),
    category: categoryName,
    ...(archiveReason && { archiveReason }),
  }
}

const SKIP_SHEETS = new Set(['All Curated (Master)', 'Dashboard & Summary'])

function readItems(sheetName) {
  const sheet = wb.Sheets[sheetName]
  if (!sheet) return []
  return XLSX.utils.sheet_to_json(sheet, { defval: '' })
    .map(row => normalizeRow(row, sheetName))
    .filter(item => item.id && item.title)
}

const masterItems = readItems('All Curated (Master)').map(item => ({ ...item, masterId: item.id }))
const masterById = new Map(masterItems.map(item => [item.id, item]))
if (masterById.size !== masterItems.length) throw new Error('Duplicate ID in All Curated (Master)')

// Older workbooks have no Master ID column and list different IDs on category sheets.
const masterByTitle = new Map()
for (const item of masterItems) {
  const matches = masterByTitle.get(item.title) ?? []
  matches.push(item)
  masterByTitle.set(item.title, matches)
}
const categoryOnlyIds = new Map()
function matchesBrief(master, item) {
  return master.title === item.title && master.description === item.description &&
    master.sourceUrl === item.sourceUrl && master.competition === item.competition &&
    master.editionYear === item.editionYear && master.sourceId === item.sourceId
}

function resolveMasterId(item) {
  if (item.masterId) {
    const master = masterById.get(item.masterId)
    if (!master) throw new Error(`${item.category}: ${item.id} references missing Master ID ${item.masterId}`)
    if (!matchesBrief(master, item)) throw new Error(`${item.category}: ${item.id} differs from master brief ${item.masterId}`)
    return item.masterId
  }

  if (!masterItems.length) {
    const id = categoryOnlyIds.get(item.title) ?? item.id
    categoryOnlyIds.set(item.title, id)
    return id
  }

  const matches = masterByTitle.get(item.title) ?? []
  if (matches.length === 1) return matches[0].id
  const exact = matches.filter(master => matchesBrief(master, item))
  if (exact.length === 1) return exact[0].id
  throw new Error(`${item.category}: set Master ID for ${item.id} (${item.title})`)
}

const categories = []
let colorIdx = 0

for (const sheetName of wb.SheetNames) {
  if (SKIP_SHEETS.has(sheetName)) continue
  const linkedItems = readItems(sheetName).map(item => {
    const masterId = resolveMasterId(item)
    return { ...item, masterId, programSeries: masterById.get(masterId)?.programSeries ?? item.programSeries }
  })
  if (new Set(linkedItems.map(item => item.id)).size !== linkedItems.length) {
    throw new Error(`Duplicate ID in ${sheetName}`)
  }
  if (new Set(linkedItems.map(item => item.masterId)).size !== linkedItems.length) {
    throw new Error(`A master brief appears more than once in ${sheetName}`)
  }
  for (const item of linkedItems) {
    const master = masterById.get(item.masterId)
    if (master?.archiveReason && master.category === 'All Curated (Master)') master.category = sheetName
  }
  const items = linkedItems.filter(item => !masterById.get(item.masterId)?.archiveReason)

  const meta = CATEGORY_META[sheetName] ?? {
    code: sheetName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'CAT',
    color: FALLBACK_COLORS[colorIdx++ % FALLBACK_COLORS.length],
  }

  const subDomains = Array.from(new Set(items.map((i) => i.subDomain).filter(Boolean)))

  categories.push({
    name: sheetName,
    code: meta.code,
    color: meta.color,
    count: items.length,
    subDomains,
    items,
  })
}

const activeMaster = masterItems.filter(item => !item.archiveReason)
const payload = {
  sourceFile: 'Classified_Cybersecurity_Problem_statement_collection.xlsx',
  totalUnique: masterItems.length ? activeMaster.length : categories.reduce((acc, c) => acc + c.count, 0),
  categories,
  master: activeMaster,
  archived: masterItems.filter(item => item.archiveReason).map(item => ({ ...item, otherCategories: [] })),
}

fs.mkdirSync(OUT_DIR, { recursive: true })
fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8')
console.log(
  `Synced ${categories.length} categories (${payload.totalUnique} active problems, ${payload.archived.length} archived) -> src/data/problems.json`
)

// Keep long specifications out of application JavaScript and the initial map index.
const DATA_DIR = path.join(ROOT, 'public', 'data')
const BRIEF_DIR = path.join(DATA_DIR, 'briefs')
fs.mkdirSync(BRIEF_DIR, { recursive: true })
const descriptions = {}
const compactItem = (item) => {
  const descriptionKey = createHash('sha256').update(item.description).digest('hex').slice(0, 20)
  descriptions[descriptionKey] = item.description
  return { ...item, description: '', descriptionKey }
}
const webPayload = {
  ...payload,
  categories: payload.categories.map(category => ({ ...category, items: category.items.map(compactItem) })),
  master: payload.master.map(compactItem),
}
const searchJSON = JSON.stringify(descriptions)
webPayload.archived = payload.archived.map(compactItem)
for (const [key, description] of Object.entries(descriptions)) {
  fs.writeFileSync(path.join(BRIEF_DIR, `${key}.json`), JSON.stringify({ description }), 'utf8')
}
const searchHash = createHash('sha256').update(searchJSON).digest('hex').slice(0, 20)
const searchFilename = `search-${searchHash}.json`
fs.writeFileSync(path.join(DATA_DIR, searchFilename), searchJSON, 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'problems.web.json'), JSON.stringify(webPayload), 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify({ searchIndexUrl: `data/${searchFilename}` }), 'utf8')
// Only obsolete generated JSON assets are pruned; workbook and source files are untouched.
for (const filename of fs.readdirSync(BRIEF_DIR)) {
  if (/^[a-f0-9]{20}\.json$/.test(filename) && !descriptions[filename.slice(0, -5)]) {
    fs.unlinkSync(path.join(BRIEF_DIR, filename))
  }
}
for (const filename of fs.readdirSync(DATA_DIR)) {
  if (/^search-[a-f0-9]{20}\.json$/.test(filename) && filename !== searchFilename) {
    fs.unlinkSync(path.join(DATA_DIR, filename))
  }
}
console.log(`Web index: ${Buffer.byteLength(JSON.stringify(webPayload))} bytes; ${Object.keys(descriptions).length} on-demand briefs`)
