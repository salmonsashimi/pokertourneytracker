export const TOURNAMENT_CONFIG_STORAGE_KEY = 'tourney.tournament-config'

export type TournamentConfig = {
  tournamentName: string
  buyIn: number
  rebuy: number
  dealerCost: number
  startingStack: number
  maxSeats: number
  levelDurationMinutes: number
  breakDurationMinutes: number
  registrationClosesAtLevel: number
  blindStructureId: string
  prizePercentages: number[]
}

export const defaultTournamentConfig: TournamentConfig = {
  tournamentName: 'Deepstack',
  buyIn: 20,
  rebuy: 20,
  dealerCost: 10,
  startingStack: 20000,
  maxSeats: 9,
  levelDurationMinutes: 12,
  breakDurationMinutes: 5,
  registrationClosesAtLevel: 12,
  blindStructureId: 'tpr',
  prizePercentages: [100],
}

type StoredTournamentConfig = Omit<
  TournamentConfig,
  'rebuy' | 'breakDurationMinutes' | 'maxSeats' | 'prizePercentages'
> & {
  rebuy?: number
  breakDurationMinutes?: number
  maxSeats?: number
  prizePercentages?: number[]
}

function isStoredTournamentConfig(value: unknown): value is StoredTournamentConfig {
  if (typeof value !== 'object' || value === null) return false

  const config = value as Record<string, unknown>
  return (
    typeof config.tournamentName === 'string' &&
    typeof config.buyIn === 'number' &&
    Number.isFinite(config.buyIn) &&
    (config.rebuy === undefined ||
      (typeof config.rebuy === 'number' && Number.isFinite(config.rebuy))) &&
    (config.breakDurationMinutes === undefined ||
      (typeof config.breakDurationMinutes === 'number' &&
        Number.isFinite(config.breakDurationMinutes))) &&
    (config.maxSeats === undefined ||
      (typeof config.maxSeats === 'number' &&
        Number.isInteger(config.maxSeats) &&
        config.maxSeats > 0)) &&
    (config.prizePercentages === undefined ||
      (Array.isArray(config.prizePercentages) &&
        config.prizePercentages.length > 0 &&
        config.prizePercentages.every(
          (percentage) =>
            typeof percentage === 'number' &&
            Number.isFinite(percentage) &&
            percentage >= 0 &&
            percentage <= 100,
        ))) &&
    typeof config.dealerCost === 'number' &&
    Number.isFinite(config.dealerCost) &&
    typeof config.startingStack === 'number' &&
    Number.isFinite(config.startingStack) &&
    typeof config.levelDurationMinutes === 'number' &&
    Number.isFinite(config.levelDurationMinutes) &&
    typeof config.registrationClosesAtLevel === 'number' &&
    Number.isFinite(config.registrationClosesAtLevel) &&
    typeof config.blindStructureId === 'string'
  )
}

export function parseTournamentConfig(config: unknown): TournamentConfig {
  if (!isStoredTournamentConfig(config)) {
    throw new Error('Saved tournament configuration is invalid.')
  }
  return {
    ...config,
    rebuy: config.rebuy ?? config.buyIn,
    breakDurationMinutes: config.breakDurationMinutes ?? defaultTournamentConfig.breakDurationMinutes,
    maxSeats: config.maxSeats ?? defaultTournamentConfig.maxSeats,
    prizePercentages: config.prizePercentages ?? defaultTournamentConfig.prizePercentages,
    blindStructureId:
      config.blindStructureId === 'ben-house'
        ? 'tpr'
        : config.blindStructureId === 'xp-house'
          ? 'apr'
          : config.blindStructureId,
  }
}

export function readTournamentConfig(): TournamentConfig {
  const serializedConfig = window.localStorage.getItem(TOURNAMENT_CONFIG_STORAGE_KEY)
  if (serializedConfig === null) return defaultTournamentConfig

  return parseTournamentConfig(JSON.parse(serializedConfig))
}

export function saveTournamentConfig(config: TournamentConfig) {
  window.localStorage.setItem(TOURNAMENT_CONFIG_STORAGE_KEY, JSON.stringify(config))
}
