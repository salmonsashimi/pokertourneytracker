import {
  parseTournamentConfig,
  readTournamentConfig,
  saveTournamentConfig,
  TOURNAMENT_CONFIG_STORAGE_KEY,
  type TournamentConfig,
} from './tournamentConfig'
import {
  parseTournamentRuntime,
  readTournamentRuntime,
  saveTournamentRuntime,
  TOURNAMENT_RUNTIME_STORAGE_KEY,
  type TournamentRuntime,
} from './tournamentRuntime'

export const TOURNAMENT_ARCHIVE_STORAGE_KEY = 'tourney.tournaments'
const ACTIVE_TOURNAMENT_STORAGE_KEY = 'tourney.active-tournament'

export type SavedTournament = {
  id: string
  config: TournamentConfig
  runtime: TournamentRuntime
  createdAt: string
  updatedAt: string
}

function createTournamentId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

function parseSavedTournament(value: unknown): SavedTournament {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Saved tournament archive is invalid.')
  }
  const record = value as Record<string, unknown>
  if (
    typeof record.id !== 'string' ||
    typeof record.createdAt !== 'string' ||
    typeof record.updatedAt !== 'string'
  ) {
    throw new Error('Saved tournament archive is invalid.')
  }

  const serializedRuntime = JSON.stringify(record.runtime)
  if (typeof serializedRuntime !== 'string') {
    throw new Error('Saved tournament runtime is invalid.')
  }

  return {
    id: record.id,
    config: parseTournamentConfig(record.config),
    runtime: parseTournamentRuntime(serializedRuntime),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function writeSavedTournaments(tournaments: SavedTournament[]) {
  window.localStorage.setItem(TOURNAMENT_ARCHIVE_STORAGE_KEY, JSON.stringify(tournaments))
}

function migrateLegacyTournament(): SavedTournament[] {
  const runtime = readTournamentRuntime()
  if (!runtime) return []

  const config = readTournamentConfig()
  const timestamp = new Date().toISOString()
  const tournament: SavedTournament = {
    id: createTournamentId(),
    config,
    runtime,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  writeSavedTournaments([tournament])
  window.localStorage.setItem(ACTIVE_TOURNAMENT_STORAGE_KEY, tournament.id)
  return [tournament]
}

export function readSavedTournaments(): SavedTournament[] {
  const serializedTournaments = window.localStorage.getItem(TOURNAMENT_ARCHIVE_STORAGE_KEY)
  if (serializedTournaments === null) return migrateLegacyTournament()

  const tournaments: unknown = JSON.parse(serializedTournaments)
  if (!Array.isArray(tournaments)) {
    throw new Error('Saved tournament archive is invalid.')
  }
  return tournaments.map(parseSavedTournament)
}

export function createSavedTournament(config: TournamentConfig, runtime: TournamentRuntime) {
  const tournaments = readSavedTournaments()
  const timestamp = new Date().toISOString()
  const tournament: SavedTournament = {
    id: createTournamentId(),
    config,
    runtime,
    createdAt: timestamp,
    updatedAt: timestamp,
  }

  writeSavedTournaments([...tournaments, tournament])
  saveTournamentConfig(config)
  saveTournamentRuntime(runtime)
  window.localStorage.setItem(ACTIVE_TOURNAMENT_STORAGE_KEY, tournament.id)
}

export function saveCurrentTournamentRuntime(runtime: TournamentRuntime) {
  saveTournamentRuntime(runtime)
  const tournaments = readSavedTournaments()
  const config = readTournamentConfig()
  const activeId = window.localStorage.getItem(ACTIVE_TOURNAMENT_STORAGE_KEY)
  const timestamp = new Date().toISOString()
  const activeTournament = tournaments.find((tournament) => tournament.id === activeId)
  const updatedTournament: SavedTournament = activeTournament
    ? { ...activeTournament, config, runtime, updatedAt: timestamp }
    : {
        id: activeId ?? createTournamentId(),
        config,
        runtime,
        createdAt: timestamp,
        updatedAt: timestamp,
      }

  writeSavedTournaments([
    ...tournaments.filter((tournament) => tournament.id !== updatedTournament.id),
    updatedTournament,
  ])
  window.localStorage.setItem(ACTIVE_TOURNAMENT_STORAGE_KEY, updatedTournament.id)
}

export function resumeSavedTournament(id: string) {
  const tournaments = readSavedTournaments()
  const tournament = tournaments.find((savedTournament) => savedTournament.id === id)
  if (!tournament) {
    throw new Error(`Saved tournament "${id}" was not found.`)
  }
  if (tournament.runtime.endedAt) {
    throw new Error(`Ended tournament "${id}" cannot be resumed.`)
  }

  const runtime = { ...tournament.runtime, isRunning: true }
  const updatedTournament = {
    ...tournament,
    runtime,
    updatedAt: new Date().toISOString(),
  }
  writeSavedTournaments(
    tournaments.map((savedTournament) =>
      savedTournament.id === id ? updatedTournament : savedTournament,
    ),
  )
  saveTournamentConfig(tournament.config)
  saveTournamentRuntime(runtime)
  window.localStorage.setItem(ACTIVE_TOURNAMENT_STORAGE_KEY, tournament.id)
}

export function deleteSavedTournament(id: string) {
  const tournaments = readSavedTournaments()
  writeSavedTournaments(tournaments.filter((tournament) => tournament.id !== id))

  if (window.localStorage.getItem(ACTIVE_TOURNAMENT_STORAGE_KEY) === id) {
    window.localStorage.removeItem(ACTIVE_TOURNAMENT_STORAGE_KEY)
    window.localStorage.removeItem(TOURNAMENT_CONFIG_STORAGE_KEY)
    window.localStorage.removeItem(TOURNAMENT_RUNTIME_STORAGE_KEY)
  }
}
