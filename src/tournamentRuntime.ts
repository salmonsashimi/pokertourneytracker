export const TOURNAMENT_RUNTIME_STORAGE_KEY = 'tourney.live-runtime'

export type TournamentPlayer = {
  id: number
  name: string
  isActive: boolean
  seat: number | null
  entries: number
  bustedAt?: number
}

export type TournamentRuntime = {
  currentLevelIndex: number
  secondsLeft: number
  isRunning: boolean
  elapsedSeconds?: number
  endedAt?: string
  players: TournamentPlayer[]
  playerHistory: TournamentPlayer[][]
  nextPlayerId: number
}

export function createInitialTournamentRuntime(
  levelDurationSeconds: number,
  breakDurationSeconds: number,
  firstLevelKind: 'level' | 'break',
): TournamentRuntime {
  return {
    currentLevelIndex: 0,
    secondsLeft: firstLevelKind === 'break' ? breakDurationSeconds : levelDurationSeconds,
    isRunning: true,
    elapsedSeconds: 0,
    players: [],
    playerHistory: [],
    nextPlayerId: 1,
  }
}

function isTournamentPlayer(value: unknown): value is TournamentPlayer {
  if (typeof value !== 'object' || value === null) return false
  const player = value as Record<string, unknown>
  return (
    typeof player.id === 'number' &&
    Number.isInteger(player.id) &&
    typeof player.name === 'string' &&
    typeof player.isActive === 'boolean' &&
    (player.seat === null ||
      (typeof player.seat === 'number' && Number.isInteger(player.seat) && player.seat > 0)) &&
    typeof player.entries === 'number' &&
    Number.isInteger(player.entries) &&
    player.entries > 0 &&
    (player.bustedAt === undefined ||
      (typeof player.bustedAt === 'number' &&
        Number.isInteger(player.bustedAt) &&
        player.bustedAt > 0))
  )
}

function isPlayerList(value: unknown): value is TournamentPlayer[] {
  return Array.isArray(value) && value.every(isTournamentPlayer)
}

function isTournamentRuntime(value: unknown): value is TournamentRuntime {
  if (typeof value !== 'object' || value === null) return false
  const runtime = value as Record<string, unknown>
  return (
    typeof runtime.currentLevelIndex === 'number' &&
    Number.isInteger(runtime.currentLevelIndex) &&
    runtime.currentLevelIndex >= 0 &&
    typeof runtime.secondsLeft === 'number' &&
    Number.isFinite(runtime.secondsLeft) &&
    runtime.secondsLeft >= 0 &&
    typeof runtime.isRunning === 'boolean' &&
    (runtime.elapsedSeconds === undefined ||
      (typeof runtime.elapsedSeconds === 'number' &&
        Number.isFinite(runtime.elapsedSeconds) &&
        runtime.elapsedSeconds >= 0)) &&
    (runtime.endedAt === undefined || typeof runtime.endedAt === 'string') &&
    isPlayerList(runtime.players) &&
    Array.isArray(runtime.playerHistory) &&
    runtime.playerHistory.every(isPlayerList) &&
    typeof runtime.nextPlayerId === 'number' &&
    Number.isInteger(runtime.nextPlayerId) &&
    runtime.nextPlayerId > 0
  )
}

export function parseTournamentRuntime(serializedRuntime: string): TournamentRuntime {
  const runtime: unknown = JSON.parse(serializedRuntime)
  if (!isTournamentRuntime(runtime)) {
    throw new Error('Saved tournament runtime is invalid.')
  }
  return runtime
}

export function readTournamentRuntime(): TournamentRuntime | null {
  const serializedRuntime = window.localStorage.getItem(TOURNAMENT_RUNTIME_STORAGE_KEY)
  return serializedRuntime === null ? null : parseTournamentRuntime(serializedRuntime)
}

export function saveTournamentRuntime(runtime: TournamentRuntime) {
  window.localStorage.setItem(TOURNAMENT_RUNTIME_STORAGE_KEY, JSON.stringify(runtime))
}

export function resetTournamentRuntime(runtime: TournamentRuntime) {
  saveTournamentRuntime(runtime)
}
