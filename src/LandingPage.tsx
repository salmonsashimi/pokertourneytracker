import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  deleteSavedTournament,
  readSavedTournaments,
  resumeSavedTournament,
  TOURNAMENT_ARCHIVE_STORAGE_KEY,
  type SavedTournament,
} from './tournamentArchive'
import { TOURNAMENT_CONFIG_STORAGE_KEY } from './tournamentConfig'
import { TOURNAMENT_RUNTIME_STORAGE_KEY } from './tournamentRuntime'
import './LandingPage.css'

function LandingPage() {
  const navigate = useNavigate()
  const [savedTournaments, setSavedTournaments] = useState(readSavedTournaments)

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === TOURNAMENT_ARCHIVE_STORAGE_KEY ||
        event.key === TOURNAMENT_RUNTIME_STORAGE_KEY ||
        event.key === TOURNAMENT_CONFIG_STORAGE_KEY
      ) {
        setSavedTournaments(readSavedTournaments())
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  function resumeTournament(tournament: SavedTournament) {
    if (tournament.runtime.endedAt) {
      navigate(`/summary/${tournament.id}`)
      return
    }
    resumeSavedTournament(tournament.id)
    navigate('/admin')
  }

  function deleteTournament(tournament: SavedTournament) {
    if (!window.confirm(`Delete "${tournament.config.tournamentName}" from saved tournaments?`)) {
      return
    }
    deleteSavedTournament(tournament.id)
    setSavedTournaments(readSavedTournaments())
  }

  const sortedTournaments = [...savedTournaments].sort(
    (tournamentA, tournamentB) =>
      tournamentB.updatedAt.localeCompare(tournamentA.updatedAt),
  )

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

        <section aria-labelledby="previous-tournaments-title" className="previous-tournaments">
          <div className="previous-tournaments-heading">
            <h2 id="previous-tournaments-title">Previous Tournaments</h2>
          </div>
          {sortedTournaments.length === 0 ? (
            <div className="previous-tournaments-empty">
              <div aria-hidden="true" className="archive-icon">
                <svg viewBox="0 0 24 24">
                  <path d="M4 7.5h16v12H4zM3 4.5h18v3H3zM9 12h6" />
                </svg>
              </div>
              <h3>No saved tournaments yet</h3>
              <p>Tournaments you create will appear here.</p>
            </div>
          ) : (
            <div className="previous-tournament-list">
              {sortedTournaments.map((tournament) => (
                <article className="saved-tournament" key={tournament.id}>
                  <div className="saved-tournament-details">
                    <h3>{tournament.config.tournamentName}</h3>
                    <span
                      className={
                        tournament.runtime.endedAt
                          ? 'tournament-status is-ended'
                          : tournament.runtime.isRunning
                            ? 'tournament-status is-running'
                            : 'tournament-status'
                      }
                    >
                      {tournament.runtime.endedAt
                        ? 'Ended'
                        : tournament.runtime.isRunning
                          ? 'Running'
                          : 'Paused'}
                    </span>
                  </div>
                  <div className="saved-tournament-actions">
                    <button
                      className="resume-tournament-button"
                      onClick={() => resumeTournament(tournament)}
                      type="button"
                    >
                      {tournament.runtime.endedAt ? 'View Summary' : 'Resume Tournament'}
                    </button>
                    <button
                      aria-label={`Delete ${tournament.config.tournamentName}`}
                      className="delete-tournament-button"
                      onClick={() => deleteTournament(tournament)}
                      type="button"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

export default LandingPage
