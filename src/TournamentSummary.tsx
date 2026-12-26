import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { blindStructures, getBlindLevelNumber } from './blindStructures'
import { formatOrdinalPlace } from './formatters'
import { readSavedTournaments } from './tournamentArchive'
import { readTournamentConfig, type TournamentConfig } from './tournamentConfig'
import {
  readTournamentRuntime,
  type TournamentPlayer,
  type TournamentRuntime,
} from './tournamentRuntime'
import './TournamentSummary.css'

type SummaryData = {
  config: TournamentConfig
  runtime: TournamentRuntime
}

function readSummaryData(tournamentId?: string): SummaryData | null {
  if (tournamentId) {
    const tournament = readSavedTournaments().find((saved) => saved.id === tournamentId)
    if (!tournament) {
      throw new Error(`Saved tournament "${tournamentId}" was not found.`)
    }
    return { config: tournament.config, runtime: tournament.runtime }
  }

  const runtime = readTournamentRuntime()
  return runtime ? { config: readTournamentConfig(), runtime } : null
}

function formatCurrency(amount: number) {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatDuration(seconds: number) {
  const totalMinutes = Math.floor(seconds / 60)
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m`
  return `${seconds}s`
}

function getElapsedSeconds(
  runtime: TournamentRuntime,
  config: TournamentConfig,
  levels: (typeof blindStructures)[number]['levels'],
) {
  if (runtime.elapsedSeconds !== undefined) return runtime.elapsedSeconds

  const currentLevelIndex = Math.min(runtime.currentLevelIndex, levels.length - 1)
  const completedDuration = levels
    .slice(0, currentLevelIndex)
    .reduce(
      (duration, level) =>
        duration +
        (level.kind === 'break'
          ? config.breakDurationMinutes
          : config.levelDurationMinutes) *
          60,
      0,
    )
  const currentLevel = levels[currentLevelIndex]
  const currentLevelDuration = currentLevel
    ? (currentLevel.kind === 'break'
        ? config.breakDurationMinutes
        : config.levelDurationMinutes) * 60
    : 0
  return completedDuration + Math.max(0, currentLevelDuration - runtime.secondsLeft)
}

function getLastLevelLabel(
  runtime: TournamentRuntime,
  levels: (typeof blindStructures)[number]['levels'],
) {
  const levelIndex = Math.min(runtime.currentLevelIndex, levels.length - 1)
  const currentLevel = levels[levelIndex]
  if (!currentLevel || currentLevel.kind === 'break') {
    const precedingLevel = levels
      .slice(0, Math.max(levelIndex, 0))
      .reverse()
      .find((level) => level.kind === 'level')
    if (!precedingLevel) return 'Break'
    return `Level ${getBlindLevelNumber(levels, levels.indexOf(precedingLevel))} (Break)`
  }

  const blinds =
    currentLevel.ante !== undefined
      ? `${currentLevel.ante}/${currentLevel.smallBlind}/${currentLevel.bigBlind}`
      : `${currentLevel.smallBlind}/${currentLevel.bigBlind}`
  return `Level ${getBlindLevelNumber(levels, levelIndex)} (${blinds})`
}

function getFinalStandings(players: TournamentPlayer[]) {
  const activePlayers = players
    .filter((player) => player.isActive)
    .sort((playerA, playerB) => (playerA.seat ?? Infinity) - (playerB.seat ?? Infinity))
  const bustedPlayers = players
    .filter((player) => !player.isActive)
    .sort(
      (playerA, playerB) =>
        (playerB.bustedAt ?? playerB.id) - (playerA.bustedAt ?? playerA.id),
    )
  return [...activePlayers, ...bustedPlayers]
}

function TournamentSummary() {
  const navigate = useNavigate()
  const { tournamentId } = useParams()
  const summary = readSummaryData(tournamentId)
  if (!summary?.runtime.endedAt) return <Navigate replace to="/" />

  const { config, runtime } = summary
  const blindStructure = blindStructures.find(
    (structure) => structure.id === config.blindStructureId,
  )
  if (!blindStructure || blindStructure.levels.length === 0) {
    throw new Error(`Unknown blind structure "${config.blindStructureId}".`)
  }

  const totalPlayers = runtime.players.length
  const totalEntries = runtime.players.reduce((total, player) => total + player.entries, 0)
  const rebuyCount = totalEntries - totalPlayers
  const totalPrizePool =
    totalPlayers * config.buyIn + rebuyCount * config.rebuy - config.dealerCost
  const prizes = config.prizePercentages.map(
    (percentage) => (totalPrizePool * percentage) / 100,
  )
  const finalStandings = getFinalStandings(runtime.players)
  const elapsedSeconds = getElapsedSeconds(runtime, config, blindStructure.levels)
  const lastLevel = getLastLevelLabel(runtime, blindStructure.levels)

  return (
    <main className="tournament-summary-page">
      <div className="tournament-summary-container">
        <header className="tournament-summary-header">
          <div>
            <p className="summary-eyebrow">Tournament complete</p>
            <h1>Tournament Summary</h1>
            <p>{config.tournamentName}</p>
          </div>
          <button
            className="summary-back-button"
            onClick={() => navigate('/')}
            type="button"
          >
            Back to Tournaments
          </button>
        </header>

        <section aria-labelledby="summary-info-title" className="summary-section">
          <h2 id="summary-info-title">Tournament Info</h2>
          <dl className="summary-info-grid">
            <div>
              <dt>Tournament</dt>
              <dd>{config.tournamentName}</dd>
            </div>
            <div>
              <dt>Total Duration</dt>
              <dd>{formatDuration(elapsedSeconds)}</dd>
            </div>
            <div>
              <dt>Last Level</dt>
              <dd>{lastLevel}</dd>
            </div>
            <div>
              <dt>Max Seats</dt>
              <dd>{config.maxSeats}</dd>
            </div>
            <div>
              <dt>Total Players</dt>
              <dd>{totalPlayers}</dd>
            </div>
            <div>
              <dt>Total Entries</dt>
              <dd>{totalEntries}</dd>
            </div>
            <div>
              <dt>Buy-in</dt>
              <dd>{formatCurrency(config.buyIn)}</dd>
            </div>
            <div>
              <dt>Dealer Cost</dt>
              <dd>{formatCurrency(config.dealerCost)}</dd>
            </div>
            <div>
              <dt>Total Prize Pool</dt>
              <dd>{formatCurrency(totalPrizePool)}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="summary-payout-title" className="summary-section">
          <h2 id="summary-payout-title">Payouts</h2>
          <div className="prize-pool-calculation">
            <span>Prize Pool Calculation</span>
            <div className="prize-pool-formula">
              <div className="formula-value">
                <strong>{totalPlayers}</strong>
                <small>Player buy-ins</small>
              </div>
              <span className="formula-operator">×</span>
              <div className="formula-value">
                <strong>{formatCurrency(config.buyIn)}</strong>
                <small>Amount per buy-in</small>
              </div>
              <span className="formula-operator">+</span>
              <div className="formula-value">
                <strong>{rebuyCount}</strong>
                <small>Rebuys</small>
              </div>
              <span className="formula-operator">×</span>
              <div className="formula-value">
                <strong>{formatCurrency(config.rebuy)}</strong>
                <small>Amount per rebuy</small>
              </div>
              <span className="formula-operator">−</span>
              <div className="formula-value">
                <strong>{formatCurrency(config.dealerCost)}</strong>
                <small>Dealer cost</small>
              </div>
              <span className="formula-operator">=</span>
              <div className="formula-value is-result">
                <strong>{formatCurrency(totalPrizePool)}</strong>
                <small>Total prize pool</small>
              </div>
            </div>
          </div>
          <div className="summary-payout-table-scroll">
            <table className="summary-payout-table">
              <thead>
                <tr>
                  <th scope="col">Place</th>
                  <th scope="col">Player</th>
                  <th scope="col">Buy-ins + Rebuys</th>
                  <th scope="col">Total Cost</th>
                  <th scope="col">Payout</th>
                </tr>
              </thead>
              <tbody>
                {finalStandings.length === 0 ? (
                  <tr>
                    <td className="summary-payout-empty" colSpan={5}>
                      No players were recorded for this tournament.
                    </td>
                  </tr>
                ) : (
                  finalStandings.map((player, index) => {
                    const playerRebuys = player.entries - 1
                    const totalCost = config.buyIn + playerRebuys * config.rebuy
                    const payout = prizes[index] ?? 0
                    const costCalculation = `${formatCurrency(config.buyIn)} + ${playerRebuys} × ${formatCurrency(config.rebuy)} = ${formatCurrency(totalCost)}`
                    return (
                      <tr key={player.id}>
                        <td>{formatOrdinalPlace(index + 1)}</td>
                        <th scope="row">{player.name}</th>
                        <td>
                          {player.entries}
                          <small>1 buy-in + {playerRebuys} rebuys</small>
                        </td>
                        <td>
                          {formatCurrency(totalCost)}
                          <small>{costCalculation}</small>
                        </td>
                        <td>{formatCurrency(payout)}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  )
}

export default TournamentSummary
