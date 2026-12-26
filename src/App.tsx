import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { blindStructures, getBlindLevelNumber, type BlindLevel } from './blindStructures'
import { formatOrdinalPlace } from './formatters'
import {
  readTournamentConfig,
  TOURNAMENT_CONFIG_STORAGE_KEY,
} from './tournamentConfig'
import {
  createInitialTournamentRuntime,
  parseTournamentRuntime,
  readTournamentRuntime,
  TOURNAMENT_RUNTIME_STORAGE_KEY,
  type TournamentPlayer,
  type TournamentRuntime,
} from './tournamentRuntime'
import { saveCurrentTournamentRuntime } from './tournamentArchive'
import './App.css'

type PlayerDialog = 'new-player' | 'bust-player' | 'rebuy' | null
type StatsTab = 'tournament-info' | 'player-info' | 'seating'
type SeatAssignment = {
  name: string
  seat: number
  action: 'buy-in' | 'rebuy'
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

function formatCountdown(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
    remainingSeconds,
  ).padStart(2, '0')}`
}

function inferElapsedSeconds(
  runtime: TournamentRuntime,
  levels: BlindLevel[],
  levelDurationSeconds: number,
  breakDurationSeconds: number,
) {
  if (runtime.elapsedSeconds !== undefined) return runtime.elapsedSeconds

  const levelIndex = Math.min(runtime.currentLevelIndex, levels.length - 1)
  const completedDuration = levels
    .slice(0, levelIndex)
    .reduce(
      (duration, level) =>
        duration + (level.kind === 'break' ? breakDurationSeconds : levelDurationSeconds),
      0,
    )
  const currentLevel = levels[levelIndex]
  const currentDuration =
    currentLevel?.kind === 'break' ? breakDurationSeconds : levelDurationSeconds
  return completedDuration + Math.max(0, currentDuration - runtime.secondsLeft)
}

function formatBlindValue(value: string) {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? numericValue.toLocaleString('en-US') : value
}

function getPillSeatPosition(index: number, seatCount: number) {
  if (seatCount === 9) {
    const nineSeatPositions = [
      { left: '64%', top: '20%' },
      { left: '84%', top: '40%' },
      { left: '84%', top: '60%' },
      { left: '70%', top: '80%' },
      { left: '50%', top: '80%' },
      { left: '30%', top: '80%' },
      { left: '16%', top: '60%' },
      { left: '16%', top: '40%' },
      { left: '36%', top: '20%' },
    ]
    return nineSeatPositions[index]
  }

  const tableHeight = 1 / 1.55
  const top = 0.28 * tableHeight
  const bottom = 0.72 * tableHeight
  const radius = (bottom - top) / 2
  const leftCenter = 0.14 + radius
  const rightCenter = 0.86 - radius
  const straightLength = rightCenter - leftCenter
  const arcLength = Math.PI * radius
  const perimeter = 2 * straightLength + 2 * arcLength
  const distance = ((index + 0.5) / seatCount) * perimeter
  let x: number
  let y: number
  let normalX: number
  let normalY: number

  if (distance < straightLength) {
    x = leftCenter + distance
    y = top
    normalX = 0
    normalY = -1
  } else if (distance < straightLength + arcLength) {
    const arcDistance = distance - straightLength
    const angle = -Math.PI / 2 + arcDistance / radius
    x = rightCenter + radius * Math.cos(angle)
    y = tableHeight / 2 + radius * Math.sin(angle)
    normalX = Math.cos(angle)
    normalY = Math.sin(angle)
  } else if (distance < 2 * straightLength + arcLength) {
    const bottomDistance = distance - straightLength - arcLength
    x = rightCenter - bottomDistance
    y = bottom
    normalX = 0
    normalY = 1
  } else {
    const arcDistance = distance - 2 * straightLength - arcLength
    const angle = Math.PI / 2 + arcDistance / radius
    x = leftCenter + radius * Math.cos(angle)
    y = tableHeight / 2 + radius * Math.sin(angle)
    normalX = Math.cos(angle)
    normalY = Math.sin(angle)
  }

  return {
    left: `${(x + normalX * 0.055) * 100}%`,
    top: `${((y + normalY * tableHeight * 0.07) / tableHeight) * 100}%`,
  }
}

function formatCurrency(amount: number) {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function normalizePlayerName(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

function getRandomAvailableSeat(players: TournamentPlayer[], maxSeats: number) {
  const occupiedSeats = new Set(
    players.filter((player) => player.isActive && player.seat !== null).map((player) => player.seat),
  )
  const availableSeats = Array.from({ length: maxSeats }, (_, index) => index + 1).filter(
    (seat) => !occupiedSeats.has(seat),
  )
  if (availableSeats.length === 0) return null
  return availableSeats[Math.floor(Math.random() * availableSeats.length)]
}

function loadLiveTournamentData() {
  const tournamentConfig = readTournamentConfig()
  const blindStructure = blindStructures.find(
    (structure) => structure.id === tournamentConfig.blindStructureId,
  )
  if (!blindStructure) {
    throw new Error(`Unknown blind structure "${tournamentConfig.blindStructureId}".`)
  }

  if (blindStructure.levels.length === 0) {
    throw new Error(`Blind structure "${blindStructure.name}" must include at least one level.`)
  }

  return { tournamentConfig, blindStructure }
}

function App({ mode }: { mode: 'admin' | 'display' }) {
  const navigate = useNavigate()
  const [liveTournamentData, setLiveTournamentData] = useState(loadLiveTournamentData)
  const { tournamentConfig, blindStructure } = liveTournamentData
  const levelDurationSeconds = tournamentConfig.levelDurationMinutes * 60
  const breakDurationSeconds = tournamentConfig.breakDurationMinutes * 60
  const [runtime, setRuntime] = useState<TournamentRuntime>(
    () =>
      readTournamentRuntime() ??
      createInitialTournamentRuntime(
        levelDurationSeconds,
        breakDurationSeconds,
        blindStructure.levels[0].kind,
      ),
  )
  const [showBuyIns, setShowBuyIns] = useState(false)
  const updateRuntime = useCallback(
    (transform: (current: TournamentRuntime) => TournamentRuntime) => {
      setRuntime((current) => {
        const next = transform(current)
        if (next !== current) saveCurrentTournamentRuntime(next)
        return next
      })
    },
    [],
  )
  const { currentLevelIndex, secondsLeft, isRunning } = runtime
  const [notice, setNotice] = useState('')
  const [isStatsOpen, setIsStatsOpen] = useState(false)
  const [isEndTournamentConfirmOpen, setIsEndTournamentConfirmOpen] = useState(false)
  const [statsTab, setStatsTab] = useState<StatsTab>('tournament-info')
  const [playerDialog, setPlayerDialog] = useState<PlayerDialog>(null)
  const [newPlayerName, setNewPlayerName] = useState('')
  const [playerNameError, setPlayerNameError] = useState('')
  const [playerActionError, setPlayerActionError] = useState('')
  const [seatAssignment, setSeatAssignment] = useState<SeatAssignment | null>(null)
  const [selectedBustPlayerIds, setSelectedBustPlayerIds] = useState<number[]>([])
  const [selectedRebuyPlayerId, setSelectedRebuyPlayerId] = useState<number | null>(null)
  const players = runtime.players
  const activePlayers = players.filter((player) => player.isActive)
  const activePlayersBySeat = [...activePlayers].sort(
    (playerA, playerB) => (playerA.seat ?? Infinity) - (playerB.seat ?? Infinity),
  )
  const seatingPositions = Array.from({ length: tournamentConfig.maxSeats }, (_, index) => {
    const seatNumber = index + 1
    return {
      seatNumber,
      player: activePlayersBySeat.find((player) => player.seat === seatNumber),
      ...getPillSeatPosition(index, tournamentConfig.maxSeats),
    }
  })
  const bustedPlayers = players.filter((player) => !player.isActive)
  const stats = {
    players: activePlayers.length,
    uniquePlayers: players.length,
    entries: players.reduce((total, player) => total + player.entries, 0),
  }
  const availableSeatCount = Math.max(tournamentConfig.maxSeats - activePlayers.length, 0)
  const currentLevel = blindStructure.levels[currentLevelIndex]
  const nextLevel = blindStructure.levels[currentLevelIndex + 1]
  const currentLevelLabel =
    currentLevel.kind === 'break'
      ? 'BREAK'
      : `Level ${getBlindLevelNumber(blindStructure.levels, currentLevelIndex)}`
  const currentBlinds =
    currentLevel.kind === 'break'
      ? 'BREAK'
      : `${formatBlindValue(currentLevel.smallBlind)}/${formatBlindValue(currentLevel.bigBlind)}`
  const currentAnte =
    currentLevel.kind === 'break'
      ? 'BREAK'
      : formatBlindValue(currentLevel.ante ?? currentLevel.bigBlind)
  const nextBlinds = !nextLevel
    ? '-'
    : nextLevel.kind === 'break'
      ? 'BREAK'
      : nextLevel.ante !== undefined
        ? `${formatBlindValue(nextLevel.ante)}/${formatBlindValue(nextLevel.smallBlind)}/${formatBlindValue(nextLevel.bigBlind)}`
        : `${formatBlindValue(nextLevel.smallBlind)}/${formatBlindValue(nextLevel.bigBlind)}`
  const nextBreakIndex = blindStructure.levels.findIndex(
    (level, index) => index > currentLevelIndex && level.kind === 'break',
  )
  const nextBreakInSeconds =
    nextBreakIndex === -1
      ? null
      : secondsLeft +
        blindStructure.levels
          .slice(currentLevelIndex + 1, nextBreakIndex)
          .reduce(
            (duration, level) =>
              duration +
              (level.kind === 'break' ? breakDurationSeconds : levelDurationSeconds),
            0,
          )
  const formattedNextBreak =
    nextBreakInSeconds === null ? '--:--:--' : formatCountdown(nextBreakInSeconds)
  const totalStack = stats.entries * tournamentConfig.startingStack
  const totalPrizePool =
    stats.players * tournamentConfig.buyIn +
    (stats.entries - stats.players) * tournamentConfig.rebuy -
    tournamentConfig.dealerCost
  const prizes = tournamentConfig.prizePercentages.map((percentage, index) => ({
    place: formatOrdinalPlace(index + 1),
    amount: (totalPrizePool * percentage) / 100,
  }))
  const buyInLeaderboard = [...players].sort(
    (playerA, playerB) =>
      playerB.entries - playerA.entries || playerA.name.localeCompare(playerB.name),
  )
  const averageStack = stats.players > 0 ? Math.ceil(totalStack / stats.players) : 0
  const formattedAverageStack = averageStack.toLocaleString('en-US')
  const activeBlindLevel = [...blindStructure.levels.slice(0, currentLevelIndex + 1)]
    .reverse()
    .find((level) => level.kind === 'level')
  const activeBigBlind =
    activeBlindLevel?.kind === 'level' ? Number(activeBlindLevel.bigBlind) : 0
  const averageStackInBigBlinds =
    activeBigBlind > 0 ? Math.ceil(averageStack / activeBigBlind) : null
  const formattedAverageStackInBigBlinds =
    averageStackInBigBlinds?.toLocaleString('en-US') ?? '--'
  const tournamentInfo = [
    { label: 'Tournament', value: tournamentConfig.tournamentName },
    { label: 'Status', value: 'In Progress' },
    { label: 'Level', value: currentLevelLabel },
    { label: 'Players', value: `${stats.players}/${stats.uniquePlayers}` },
    { label: 'Max Seats', value: String(tournamentConfig.maxSeats) },
    { label: 'Entries', value: String(stats.entries) },
    {
      label: 'Average Stack',
      value: `${formattedAverageStack} (${formattedAverageStackInBigBlinds}BB)`,
    },
    { label: 'Total Stack', value: totalStack.toLocaleString('en-US') },
    { label: 'Buy In', value: `$${tournamentConfig.buyIn.toLocaleString('en-US')}` },
    {
      label: 'Dealer Cost',
      value: `$${tournamentConfig.dealerCost.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
    },
    { label: 'Starting Stack', value: tournamentConfig.startingStack.toLocaleString('en-US') },
    { label: 'Level Time', value: `${tournamentConfig.levelDurationMinutes} min` },
    {
      label: 'Registration Closes',
      value: `End of LV ${tournamentConfig.registrationClosesAtLevel}`,
    },
    { label: 'Break Duration', value: `${tournamentConfig.breakDurationMinutes} min` },
    { label: 'Blind Structure', value: blindStructure.name },
    { label: 'Blinds', value: currentBlinds },
    { label: 'Ante', value: currentAnte },
    { label: 'Next Level', value: nextBlinds },
    { label: 'Next Break In', value: formattedNextBreak },
    {
      label: 'Total Prize Pool',
      value: formatCurrency(totalPrizePool),
    },
  ]

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === TOURNAMENT_RUNTIME_STORAGE_KEY && event.newValue !== null) {
        setRuntime(parseTournamentRuntime(event.newValue))
      }
      if (event.key === TOURNAMENT_CONFIG_STORAGE_KEY && event.newValue !== null) {
        setLiveTournamentData(loadLiveTournamentData())
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  useEffect(() => {
    if (runtime.endedAt) navigate('/summary', { replace: true })
  }, [navigate, runtime.endedAt])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setShowBuyIns((current) => !current)
    }, 10_000)
    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    if (mode !== 'admin' || !isRunning) return

    const intervalId = window.setInterval(() => {
      updateRuntime((current) => {
        if (!current.isRunning) return current
        const elapsedSeconds =
          inferElapsedSeconds(
            current,
            blindStructure.levels,
            levelDurationSeconds,
            breakDurationSeconds,
          ) + 1
        if (current.secondsLeft > 1) {
          return {
            ...current,
            secondsLeft: current.secondsLeft - 1,
            elapsedSeconds,
          }
        }

        const nextLevelIndex = Math.min(
          current.currentLevelIndex + 1,
          blindStructure.levels.length - 1,
        )
        const nextLevel = blindStructure.levels[nextLevelIndex]
        return {
          ...current,
          currentLevelIndex: nextLevelIndex,
          secondsLeft: nextLevel.kind === 'break' ? breakDurationSeconds : levelDurationSeconds,
          elapsedSeconds,
        }
      })
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [
    breakDurationSeconds,
    blindStructure.levels,
    isRunning,
    levelDurationSeconds,
    mode,
    updateRuntime,
  ])

  useEffect(() => {
    if (!notice) return
    const timeoutId = window.setTimeout(() => setNotice(''), 4_000)
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  function updatePlayers(transform: (current: TournamentPlayer[]) => TournamentPlayer[]) {
    updateRuntime((current) => ({
      ...current,
      players: transform(current.players),
      playerHistory: [...current.playerHistory, current.players].slice(-20),
    }))
  }

  function undoPlayerChange() {
    updateRuntime((current) => {
      const previous = current.playerHistory[current.playerHistory.length - 1]
      return previous
        ? {
            ...current,
            players: previous,
            playerHistory: current.playerHistory.slice(0, -1),
          }
        : current
    })
  }

  function closePlayerDialog() {
    setPlayerDialog(null)
    setPlayerNameError('')
    setPlayerActionError('')
    setSelectedBustPlayerIds([])
    setSelectedRebuyPlayerId(null)
    setSeatAssignment(null)
  }

  function addPlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newPlayerName.trim()
    if (!name) {
      setPlayerNameError('Enter a player name.')
      return
    }
    if (players.some((player) => normalizePlayerName(player.name) === normalizePlayerName(name))) {
      setPlayerNameError('A player with this name already exists.')
      return
    }
    const seat = getRandomAvailableSeat(players, tournamentConfig.maxSeats)
    if (seat === null) {
      setPlayerActionError('All seats are currently occupied.')
      return
    }

    const player: TournamentPlayer = {
      id: runtime.nextPlayerId,
      name,
      isActive: true,
      seat,
      entries: 1,
    }
    updateRuntime((current) => ({
      ...current,
      players: [...current.players, player],
      playerHistory: [...current.playerHistory, current.players].slice(-20),
      nextPlayerId: current.nextPlayerId + 1,
    }))
    setNotice(`${name} bought in.`)
    setSeatAssignment({ name, seat, action: 'buy-in' })
    setPlayerNameError('')
    setPlayerActionError('')
  }

  function toggleBustSelection(playerId: number) {
    setSelectedBustPlayerIds((selectedIds) =>
      selectedIds.includes(playerId)
        ? selectedIds.filter((id) => id !== playerId)
        : [...selectedIds, playerId],
    )
  }

  function bustSelectedPlayers() {
    const selectedIds = new Set(selectedBustPlayerIds)
    const bustedNames = players
      .filter((player) => selectedIds.has(player.id) && player.isActive)
      .map((player) => player.name)
    updateRuntime((current) => {
      const selectedInBustOrder = selectedBustPlayerIds.filter((id) =>
        current.players.some((player) => player.id === id && player.isActive),
      )
      let nextBustOrder = current.players.reduce(
        (highest, player) => Math.max(highest, player.bustedAt ?? player.id),
        0,
      )
      const bustOrderById = new Map(
        selectedInBustOrder.map((id) => [id, ++nextBustOrder]),
      )
      return {
        ...current,
        players: current.players.map((player) =>
          selectedIds.has(player.id) && player.isActive
            ? {
                ...player,
                isActive: false,
                seat: null,
                bustedAt: bustOrderById.get(player.id),
              }
            : player,
        ),
        playerHistory: [...current.playerHistory, current.players].slice(-20),
      }
    })
    if (bustedNames.length === 1) {
      setNotice(`${bustedNames[0]} busted out.`)
    } else if (bustedNames.length > 1) {
      setNotice(`${bustedNames.length} players busted out.`)
    }
    closePlayerDialog()
  }

  function rebuySelectedPlayer() {
    if (selectedRebuyPlayerId === null) return

    const playerToRebuy = bustedPlayers.find((player) => player.id === selectedRebuyPlayerId)
    if (!playerToRebuy) {
      setPlayerActionError('Select a player who is currently busted out.')
      return
    }
    const seat = getRandomAvailableSeat(players, tournamentConfig.maxSeats)
    if (seat === null) {
      setPlayerActionError('No seats are currently available.')
      return
    }

    updatePlayers((current) =>
      current.map((player) =>
        player.id === selectedRebuyPlayerId && !player.isActive
          ? { ...player, isActive: true, seat, entries: player.entries + 1 }
          : player,
      ),
    )
    setNotice(`${playerToRebuy.name} rebought.`)
    setSeatAssignment({ name: playerToRebuy.name, seat, action: 'rebuy' })
    setPlayerActionError('')
  }

  function requestEndTournament() {
    if (activePlayers.length > 1 || runtime.endedAt) return
    const pausedRuntime = { ...runtime, isRunning: false }
    saveCurrentTournamentRuntime(pausedRuntime)
    setRuntime(pausedRuntime)
    setIsEndTournamentConfirmOpen(true)
  }

  function confirmEndTournament() {
    const currentRuntime = readTournamentRuntime() ?? runtime
    if (currentRuntime.players.filter((player) => player.isActive).length > 1) {
      setIsEndTournamentConfirmOpen(false)
      setNotice('The tournament cannot end while more than one player remains.')
      return
    }

    const endedRuntime = {
      ...currentRuntime,
      isRunning: false,
      endedAt: new Date().toISOString(),
    }
    saveCurrentTournamentRuntime(endedRuntime)
    setRuntime(endedRuntime)
    setIsEndTournamentConfirmOpen(false)
    navigate('/summary')
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await document.documentElement.requestFullscreen()
      }
    } catch {
      setNotice('Fullscreen is not available in this browser.')
    }
  }

  return (
    <div className={`app-shell ${mode}-mode`}>
      <main className="tournament-layout">
        <aside className="side-panel left-panel" aria-label="Tournament statistics">
          {mode === 'admin' && (
            <div className="panel-top left-panel-top">
              <button
                className="outline-button return-button"
                onClick={() => {
                  saveCurrentTournamentRuntime({ ...runtime, isRunning: false })
                  navigate('/')
                }}
                type="button"
              >
                <span aria-hidden="true">←</span> Return to Club
              </button>
            </div>
          )}

          <div className="stats-list">
            <div className="stat">
              <span className="stat-label">Players</span>
              <strong>{stats.players}/{stats.uniquePlayers}</strong>
            </div>
            <div className="stat">
              <span className="stat-label">Entries</span>
              <strong>{stats.entries}</strong>
            </div>
            <div className="stat">
              <span className="stat-label">Average Stack</span>
              <strong>
                {formattedAverageStack}{' '}
                <span className="stat-secondary">({formattedAverageStackInBigBlinds}BB)</span>
              </strong>
            </div>
            <div className="stat">
              <span className="stat-label">Total Stack</span>
              <strong>{totalStack.toLocaleString('en-US')}</strong>
            </div>
            <div className="stat">
              <span className="stat-label">Next Break In</span>
              <strong className="break-countdown">{formattedNextBreak}</strong>
            </div>
          </div>
        </aside>

        <section className="center-panel" aria-label="Tournament timer">
          <div className="tournament-heading">
            <h1>{tournamentConfig.tournamentName}</h1>
            <p className="tournament-details">
              Buy In: ${tournamentConfig.buyIn.toLocaleString('en-US')}, Starting Stack:{' '}
              {tournamentConfig.startingStack.toLocaleString('en-US')}, Lv Time:{' '}
              {tournamentConfig.levelDurationMinutes} min, Reg Close: End of LV{' '}
              {tournamentConfig.registrationClosesAtLevel}
            </p>
          </div>
          <div className="level-display">
            <p className="tournament-level">{currentLevelLabel}</p>
            <div className="timer-wrap">
              <time className="timer" aria-label={`${formatTime(secondsLeft)} remaining`}>
                {formatTime(secondsLeft)}
              </time>
              {!isRunning && <span className="paused-overlay">PAUSED</span>}
            </div>
            <table className="level-table" aria-label="Blind levels">
              <tbody>
                <tr>
                  <th scope="row">Blinds</th>
                  <td className={currentBlinds === 'BREAK' ? 'break-value' : undefined}>
                    {currentBlinds}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Ante</th>
                  <td className={currentAnte === 'BREAK' ? 'break-value' : undefined}>
                    {currentAnte}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Next Level</th>
                  <td className={nextBlinds === 'BREAK' ? 'break-value' : undefined}>
                    {nextBlinds}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <aside
          className="side-panel right-panel"
          aria-label={showBuyIns ? 'Player buy-ins' : 'Prize payouts'}
        >
          {mode === 'admin' && (
            <div className="panel-top right-panel-top">
              <button
                aria-label="Toggle fullscreen"
                className="outline-button fullscreen-button"
                onClick={toggleFullscreen}
                title="Toggle fullscreen"
                type="button"
              >
                <svg aria-hidden="true" viewBox="0 0 20 20">
                  <path d="M7 3H3v4M13 3h4v4M3 13v4h4m10-4v4h-4" />
                </svg>
              </button>
            </div>
          )}

          <ol className={`prize-list${showBuyIns ? ' buy-in-list' : ''}`}>
            {showBuyIns
              ? buyInLeaderboard.map((player) => (
                  <li key={player.id}>
                    <span>{player.name}</span>
                    <strong>{player.entries}</strong>
                  </li>
                ))
              : prizes.map(({ place, amount }) => (
                  <li key={place}>
                    <span>{place}</span>
                    <strong>{formatCurrency(amount)}</strong>
                  </li>
                ))}
          </ol>
          <div className="prize-pool">
            <span className="prize-pool-label">Total Prize Pool</span>
            <strong>{formatCurrency(totalPrizePool)}</strong>
          </div>
        </aside>
      </main>

      {mode === 'admin' && <footer className="control-bar">
        <div className="action-list" aria-label="Player actions">
          <div className="action-row">
            <button
              className="action-button"
              onClick={() => {
                setNewPlayerName('')
                setPlayerNameError('')
                setPlayerActionError('')
                setSeatAssignment(null)
                setPlayerDialog('new-player')
              }}
              type="button"
            >
              + New Player
            </button>
            <button
              aria-label="Undo last player change"
              className="undo-button"
              disabled={runtime.playerHistory.length === 0}
              onClick={undoPlayerChange}
              title="Undo last stats change"
              type="button"
            >
              ↶
            </button>
          </div>
          <div className="action-row">
            <button
              className="action-button"
              disabled={bustedPlayers.length === 0}
              onClick={() => {
                setSelectedRebuyPlayerId(null)
                setPlayerActionError('')
                setSeatAssignment(null)
                setPlayerDialog('rebuy')
              }}
              type="button"
            >
              Rebuy
            </button>
            <button
              aria-label="Undo last player change"
              className="undo-button"
              disabled={runtime.playerHistory.length === 0}
              onClick={undoPlayerChange}
              title="Undo last player change"
              type="button"
            >
              ↶
            </button>
          </div>
          <div className="action-row">
            <button
              className="action-button"
              disabled={activePlayers.length === 0}
              onClick={() => {
                setSelectedBustPlayerIds([])
                setPlayerDialog('bust-player')
              }}
              type="button"
            >
              Player Busted
            </button>
            <button
              aria-label="Undo last player change"
              className="undo-button"
              disabled={runtime.playerHistory.length === 0}
              onClick={undoPlayerChange}
              title="Undo last stats change"
              type="button"
            >
              ↶
            </button>
          </div>
        </div>

        <div className="timer-controls" aria-label="Timer controls">
          <button
            aria-label="Previous level"
            className="round-button schedule-button"
            disabled={currentLevelIndex === 0}
            onClick={() => {
              const previousIndex = currentLevelIndex - 1
              const previousLevel = blindStructure.levels[previousIndex]
              updateRuntime((current) => ({
                ...current,
                currentLevelIndex: previousIndex,
                secondsLeft:
                  previousLevel.kind === 'break' ? breakDurationSeconds : levelDurationSeconds,
              }))
            }}
            title="Previous level"
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M6 5v14M19 6l-9 6 9 6z" />
            </svg>
          </button>
          <button
            aria-label={isRunning ? 'Pause timer' : 'Start timer'}
            className="round-button play-button"
            onClick={() =>
              updateRuntime((current) => ({ ...current, isRunning: !current.isRunning }))
            }
            type="button"
          >
            {isRunning ? (
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M7 5h4v14H7zM15 5h4v14h-4z" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="m8 5 12 7-12 7z" />
              </svg>
            )}
          </button>
          <button
            aria-label="Next level"
            className="round-button schedule-button"
            disabled={currentLevelIndex === blindStructure.levels.length - 1}
            onClick={() => {
              const nextIndex = currentLevelIndex + 1
              const nextLevel = blindStructure.levels[nextIndex]
              updateRuntime((current) => ({
                ...current,
                currentLevelIndex: nextIndex,
                secondsLeft:
                  nextLevel.kind === 'break' ? breakDurationSeconds : levelDurationSeconds,
              }))
            }}
            title="Next level"
            type="button"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M18 5v14M5 6l9 6-9 6z" />
            </svg>
          </button>
        </div>

        <div className="stats-button-area">
          <button
            className="stats-button"
            onClick={() => {
              setStatsTab('tournament-info')
              setIsStatsOpen(true)
            }}
            type="button"
          >
            Tournament Stats
          </button>
          <button
            className="end-tournament-button"
            disabled={activePlayers.length > 1 || Boolean(runtime.endedAt)}
            onClick={requestEndTournament}
            title={
              activePlayers.length > 1
                ? 'End the tournament when one or fewer players remain.'
                : undefined
            }
            type="button"
          >
            End Tournament
          </button>
        </div>
      </footer>}

      {mode === 'admin' && notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button aria-label="Dismiss message" onClick={() => setNotice('')} type="button">
            ×
          </button>
        </div>
      )}

      {mode === 'admin' && playerDialog && (
        <div className="dialog-backdrop" onMouseDown={closePlayerDialog}>
          <section
            aria-labelledby="player-dialog-title"
            className="stats-dialog player-dialog"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="dialog-heading">
              <h2 id="player-dialog-title">
                {playerDialog === 'new-player'
                  ? 'Add New Player'
                  : playerDialog === 'bust-player'
                    ? 'Player Busted'
                    : 'Rebuy'}
              </h2>
              <button
                aria-label="Close player dialog"
                className="dialog-close"
                onClick={closePlayerDialog}
                type="button"
              >
                ×
              </button>
            </div>

            {playerDialog === 'new-player' && (
              seatAssignment?.action === 'buy-in' ? (
                <div className="player-dialog-content">
                  <p className="seat-assignment-message">
                    <strong>{seatAssignment.name}</strong> has been assigned{' '}
                    <strong>Seat {seatAssignment.seat}</strong>.
                  </p>
                  <div className="player-dialog-actions">
                    <button
                      className="player-dialog-submit"
                      onClick={closePlayerDialog}
                      type="button"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form className="player-dialog-form" onSubmit={addPlayer}>
                  <label className="player-dialog-label">
                    Player name
                    <input
                      autoFocus
                      onChange={(event) => {
                        setNewPlayerName(event.target.value)
                        setPlayerNameError('')
                      }}
                      required
                      type="text"
                      value={newPlayerName}
                    />
                  </label>
                  {playerNameError && (
                    <p className="player-form-error" role="alert">
                      {playerNameError}
                    </p>
                  )}
                  {playerActionError && (
                    <p className="player-form-error" role="alert">
                      {playerActionError}
                    </p>
                  )}
                  <p className="player-dialog-note">
                    Buy-in: ${tournamentConfig.buyIn.toLocaleString('en-US')}
                  </p>
                  <p className="player-dialog-note">
                    Available seats: {availableSeatCount} / {tournamentConfig.maxSeats}
                  </p>
                  <div className="player-dialog-actions">
                    <button
                      className="player-dialog-cancel"
                      onClick={closePlayerDialog}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button
                      className="player-dialog-submit"
                      disabled={availableSeatCount === 0}
                      type="submit"
                    >
                      Proceed with Buy-in
                    </button>
                  </div>
                </form>
              )
            )}

            {playerDialog === 'bust-player' && (
              <div className="player-dialog-content">
                <div className="player-checkbox-list">
                  {activePlayersBySeat.map((player) => (
                    <label className="player-checkbox-option" key={player.id}>
                      <input
                        checked={selectedBustPlayerIds.includes(player.id)}
                        onChange={() => toggleBustSelection(player.id)}
                        type="checkbox"
                      />
                      <span>
                        {player.name}
                        <small>Seat {player.seat ?? '-'}</small>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="player-dialog-actions">
                  <button
                    className="player-dialog-cancel"
                    onClick={closePlayerDialog}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="player-dialog-submit"
                    disabled={selectedBustPlayerIds.length === 0}
                    onClick={bustSelectedPlayers}
                    type="button"
                  >
                    Bust Out Selected
                  </button>
                </div>
              </div>
            )}

            {playerDialog === 'rebuy' && (
              seatAssignment?.action === 'rebuy' ? (
                <div className="player-dialog-content">
                  <p className="seat-assignment-message">
                    <strong>{seatAssignment.name}</strong> has been reassigned{' '}
                    <strong>Seat {seatAssignment.seat}</strong>.
                  </p>
                  <div className="player-dialog-actions">
                    <button
                      className="player-dialog-submit"
                      onClick={closePlayerDialog}
                      type="button"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  className="player-dialog-form"
                  onSubmit={(event) => {
                    event.preventDefault()
                    rebuySelectedPlayer()
                  }}
                >
                  <label className="player-dialog-label">
                    Busted player
                    <select
                      autoFocus
                      onChange={(event) =>
                        setSelectedRebuyPlayerId(
                          event.target.value === '' ? null : Number(event.target.value),
                        )
                      }
                      required
                      value={selectedRebuyPlayerId ?? ''}
                    >
                      <option value="">Select a player</option>
                      {bustedPlayers.map((player) => (
                        <option key={player.id} value={player.id}>
                          {player.name} (Player #{player.id})
                        </option>
                      ))}
                    </select>
                  </label>
                  {playerActionError && (
                    <p className="player-form-error" role="alert">
                      {playerActionError}
                    </p>
                  )}
                  <p className="player-dialog-note">
                    Rebuy: ${tournamentConfig.rebuy.toLocaleString('en-US')}
                  </p>
                  <p className="player-dialog-note">
                    Available seats: {availableSeatCount} / {tournamentConfig.maxSeats}
                  </p>
                  <div className="player-dialog-actions">
                    <button
                      className="player-dialog-cancel"
                      onClick={closePlayerDialog}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button
                      className="player-dialog-submit"
                      disabled={selectedRebuyPlayerId === null || availableSeatCount === 0}
                      type="submit"
                    >
                      Proceed with Rebuy
                    </button>
                  </div>
                </form>
              )
            )}
          </section>
        </div>
      )}

      {mode === 'admin' && isEndTournamentConfirmOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={() => setIsEndTournamentConfirmOpen(false)}
        >
          <section
            aria-labelledby="end-tournament-title"
            className="stats-dialog player-dialog end-tournament-dialog"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="dialog-heading">
              <h2 id="end-tournament-title">End Tournament</h2>
            </div>
            <div className="player-dialog-content">
              <p>Are you sure you want to end the tournament?</p>
              <div className="player-dialog-actions">
                <button
                  className="player-dialog-cancel"
                  onClick={() => setIsEndTournamentConfirmOpen(false)}
                  type="button"
                >
                  No
                </button>
                <button
                  className="end-tournament-confirm"
                  onClick={confirmEndTournament}
                  type="button"
                >
                  Yes
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {mode === 'admin' && isStatsOpen && (
        <div className="dialog-backdrop" onMouseDown={() => setIsStatsOpen(false)}>
          <section
            aria-labelledby="tournament-stats-title"
            className="stats-dialog"
            onMouseDown={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="dialog-heading">
              <h2 id="tournament-stats-title">Tournament Stats</h2>
              <button
                aria-label="Close tournament stats"
                className="dialog-close"
                onClick={() => setIsStatsOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div aria-label="Tournament statistics sections" className="stats-tabs" role="tablist">
              <button
                aria-controls="tournament-info-panel"
                aria-selected={statsTab === 'tournament-info'}
                className="stats-tab"
                id="tournament-info-tab"
                onClick={() => setStatsTab('tournament-info')}
                role="tab"
                type="button"
              >
                Tournament Info
              </button>
              <button
                aria-controls="player-info-panel"
                aria-selected={statsTab === 'player-info'}
                className="stats-tab"
                id="player-info-tab"
                onClick={() => setStatsTab('player-info')}
                role="tab"
                type="button"
              >
                Player Info
              </button>
              <button
                aria-controls="seating-panel"
                aria-selected={statsTab === 'seating'}
                className="stats-tab"
                id="seating-tab"
                onClick={() => setStatsTab('seating')}
                role="tab"
                type="button"
              >
                Seating
              </button>
            </div>
            {statsTab === 'tournament-info' ? (
              <div
                aria-labelledby="tournament-info-tab"
                className="stats-info-grid"
                id="tournament-info-panel"
                role="tabpanel"
                tabIndex={0}
              >
                {tournamentInfo.map(({ label, value }) => (
                  <div className="stats-info-item" key={label}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            ) : statsTab === 'player-info' ? (
              <div
                aria-labelledby="player-info-tab"
                className="player-info-panel"
                id="player-info-panel"
                role="tabpanel"
                tabIndex={0}
              >
                <div className="player-info-table-scroll">
                  <table className="player-info-table">
                    <thead>
                      <tr>
                        <th scope="col">Player</th>
                        <th scope="col">Buy-ins</th>
                        <th scope="col">Rebuys</th>
                        <th scope="col">Total Spent</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {players.length === 0 ? (
                        <tr>
                          <td className="player-info-empty" colSpan={5}>
                            No players have bought in yet.
                          </td>
                        </tr>
                      ) : (
                        players.map((player) => {
                          const rebuyCount = player.entries - 1
                          const totalSpent =
                            tournamentConfig.buyIn + rebuyCount * tournamentConfig.rebuy
                          return (
                            <tr key={player.id}>
                              <th scope="row">
                                {player.name}
                                <small>Player #{player.id}</small>
                              </th>
                              <td>1</td>
                              <td>{rebuyCount}</td>
                              <td>
                                $
                                {totalSpent.toLocaleString('en-US', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </td>
                              <td>
                                <span
                                  className={
                                    player.isActive
                                      ? 'player-info-status'
                                      : 'player-info-status is-busted'
                                  }
                                >
                                  {player.isActive ? `Seat ${player.seat ?? '-'}` : 'Busted'}
                                </span>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">Total</th>
                        <td>{players.length}</td>
                        <td>{stats.entries - players.length}</td>
                        <td>
                          $
                          {(
                            players.length * tournamentConfig.buyIn +
                            (stats.entries - players.length) * tournamentConfig.rebuy
                          ).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td>-</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ) : (
              <div
                aria-label="Player seating arrangement"
                aria-labelledby="seating-tab"
                className="seating-panel"
                id="seating-panel"
                role="tabpanel"
                tabIndex={0}
              >
                <div className="poker-table-layout">
                  <div className="poker-table-surface">
                    <strong>POKER TABLE</strong>
                    <span>
                      {activePlayers.length} / {tournamentConfig.maxSeats} seated
                    </span>
                  </div>
                  {seatingPositions.map(({ seatNumber, player, left, top }) => (
                    <div
                      aria-label={`Seat ${seatNumber}: ${player?.name ?? 'Empty'}`}
                      className={`seating-seat${player ? ' is-occupied' : ''}`}
                      key={seatNumber}
                      style={{ left, top }}
                    >
                      <span>Seat {seatNumber}</span>
                      <strong>{player?.name ?? 'Empty'}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

export default App
