import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  readTournamentConfig,
  TOURNAMENT_CONFIG_STORAGE_KEY,
} from './tournamentConfig'
import {
  readTournamentRuntime,
  TOURNAMENT_RUNTIME_STORAGE_KEY,
} from './tournamentRuntime'
import './LandingPage.css'

type SavedTournamentSummary = {
  name: string
  isRunning: boolean
}

function readSavedTournamentSummary(): SavedTournamentSummary | null {
  const runtime = readTournamentRuntime()
  if (!runtime) return null

  return {
    name: readTournamentConfig().tournamentName,
    isRunning: runtime.isRunning,
  }
}

function LandingPage() {
  const navigate = useNavigate()
  const [savedTournament, setSavedTournament] = useState(readSavedTournamentSummary)

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === TOURNAMENT_RUNTIME_STORAGE_KEY ||
        event.key === TOURNAMENT_CONFIG_STORAGE_KEY
      ) {
        setSavedTournament(readSavedTournamentSummary())
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  return (
    <main className="landing-page">
      <div className="landing-container">
        <section aria-labelledby="landing-title" className="landing-hero">
          <p className="landing-eyebrow">Club Management</p>
          <h1 id="landing-title">Your next tournament starts here.</h1>
          <p className="landing-description">
            Set up your tournament and bring the action to the live display.
          </p>
          <button
            className="landing-new-tournament"
            onClick={() => navigate('/create')}
            type="button"
          >
            <span aria-hidden="true">+</span>
            New Tournament
          </button>
        </section>

        {savedTournament && (
          <section aria-labelledby="saved-tournament-title" className="saved-tournament">
            <div className="saved-tournament-details">
              <p className="landing-eyebrow">Current tournament</p>
              <h2 id="saved-tournament-title">{savedTournament.name}</h2>
              <span className={savedTournament.isRunning ? 'tournament-status is-running' : 'tournament-status'}>
                {savedTournament.isRunning ? 'Running' : 'Paused'}
              </span>
            </div>
            <button
              className="resume-tournament-button"
              onClick={() => navigate('/admin')}
              type="button"
            >
              Resume Tournament
            </button>
          </section>
        )}

        <section aria-labelledby="previous-tournaments-title" className="previous-tournaments">
          <div className="previous-tournaments-heading">
            <div>
              <p className="landing-eyebrow">Tournament archive</p>
              <h2 id="previous-tournaments-title">Previous Tournaments</h2>
            </div>
          </div>
          <div className="previous-tournaments-empty">
            <div aria-hidden="true" className="archive-icon">
              <svg viewBox="0 0 24 24">
                <path d="M4 7.5h16v12H4zM3 4.5h18v3H3zM9 12h6" />
              </svg>
            </div>
            <h3>Tournament history is coming soon</h3>
            <p>Past tournaments will be listed here.</p>
          </div>
        </section>
      </div>
    </main>
  )
}

export default LandingPage
