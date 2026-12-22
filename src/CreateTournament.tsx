import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { blindStructures, getBlindLevelNumber } from './blindStructures'
import { formatOrdinalPlace } from './formatters'
import './CreateTournament.css'
import {
  defaultTournamentConfig,
  saveTournamentConfig,
  type TournamentConfig,
} from './tournamentConfig'
import { createInitialTournamentRuntime, resetTournamentRuntime } from './tournamentRuntime'

function CreateTournament() {
  const navigate = useNavigate()
  const initialConfig = defaultTournamentConfig
  const [prizePercentageInputs, setPrizePercentageInputs] = useState(
    defaultTournamentConfig.prizePercentages.map(String),
  )
  const [selectedBlindStructureId, setSelectedBlindStructureId] = useState<string | null>(
    initialConfig.blindStructureId,
  )
  const [viewingBlindStructureId, setViewingBlindStructureId] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState('')
  const viewingBlindStructure = blindStructures.find(
    (structure) => structure.id === viewingBlindStructureId,
  )
  const prizePercentages = prizePercentageInputs.map(Number)
  const roundedPrizePercentageTotal =
    Math.round(prizePercentages.reduce((total, percentage) => total + percentage, 0) * 100) / 100

  function submitTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedBlindStructureId) {
      setSubmitError('Select a blind structure before creating the tournament.')
      return
    }

    const formData = new FormData(event.currentTarget)
    const config: TournamentConfig = {
      tournamentName: String(formData.get('tournamentName')).trim(),
      buyIn: Number(formData.get('buyIn')),
      rebuy: Number(formData.get('rebuy')),
      dealerCost: Number(formData.get('dealerCost')),
      startingStack: Number(formData.get('startingStack')),
      maxSeats: Number(formData.get('maxSeats')),
      levelDurationMinutes: Number(formData.get('levelDuration')),
      breakDurationMinutes: Number(formData.get('breakDuration')),
      registrationClosesAtLevel: Number(formData.get('registrationClosesAt')),
      blindStructureId: selectedBlindStructureId,
      prizePercentages,
    }

    if (
      !config.tournamentName ||
      ![
        config.buyIn,
        config.rebuy,
        config.dealerCost,
        config.startingStack,
        config.levelDurationMinutes,
        config.breakDurationMinutes,
        config.registrationClosesAtLevel,
      ].every(Number.isFinite) ||
      !Number.isInteger(config.maxSeats) ||
      config.maxSeats < 1 ||
      !prizePercentages.every(
        (percentage) => Number.isFinite(percentage) && percentage >= 0 && percentage <= 100,
      )
    ) {
      setSubmitError('Enter valid tournament details before continuing.')
      return
    }
    if (roundedPrizePercentageTotal !== 100) {
      setSubmitError('Prize place percentages must add up to exactly 100%.')
      return
    }

    const blindStructure = blindStructures.find(
      (structure) => structure.id === selectedBlindStructureId,
    )
    if (!blindStructure || blindStructure.levels.length === 0) {
      setSubmitError('Select a valid blind structure before creating the tournament.')
      return
    }

    resetTournamentRuntime(
      createInitialTournamentRuntime(
        config.levelDurationMinutes * 60,
        config.breakDurationMinutes * 60,
        blindStructure.levels[0].kind,
      ),
    )
    saveTournamentConfig(config)
    setSubmitError('')
    navigate('/admin')
  }

  return (
    <main className="create-page">
      <section aria-labelledby="create-title" className="create-card">
        <header className="create-header">
          <div>
            <p className="create-eyebrow">Club Management</p>
            <h1 id="create-title">Create Tournament</h1>
            <p className="create-description">
              Configure the tournament before opening the live display.
            </p>
          </div>
        </header>

        <form className="create-form" onSubmit={submitTournament}>
          <fieldset className="create-section">
            <legend>Tournament Details</legend>
            <div className="create-fields">
              <label className="create-field create-field-wide">
                Tournament name
                <input
                  defaultValue={initialConfig.tournamentName}
                  name="tournamentName"
                  required
                />
              </label>
              <label className="create-field">
                Buy-in
                <span className="create-currency-input">
                  <span aria-hidden="true">$</span>
                  <input
                    defaultValue={initialConfig.buyIn}
                    min="0"
                    name="buyIn"
                    required
                    type="number"
                  />
                </span>
              </label>
              <label className="create-field">
                Rebuy
                <span className="create-currency-input">
                  <span aria-hidden="true">$</span>
                  <input
                    defaultValue={initialConfig.rebuy}
                    min="0"
                    name="rebuy"
                    required
                    type="number"
                  />
                </span>
              </label>
              <label className="create-field">
                Dealer cost
                <span className="create-currency-input">
                  <span aria-hidden="true">$</span>
                  <input
                    defaultValue={initialConfig.dealerCost}
                    min="0"
                    name="dealerCost"
                    required
                    step="0.01"
                    type="number"
                  />
                </span>
              </label>
              <label className="create-field">
                Starting stack
                <input
                  defaultValue={initialConfig.startingStack}
                  min="1"
                  name="startingStack"
                  required
                  type="number"
                />
              </label>
              <label className="create-field">
                Max seats
                <input
                  defaultValue={initialConfig.maxSeats}
                  min="1"
                  name="maxSeats"
                  required
                  step="1"
                  type="number"
                />
              </label>
              <label className="create-field">
                Level duration (minutes)
                <input
                  defaultValue={initialConfig.levelDurationMinutes}
                  min="1"
                  name="levelDuration"
                  required
                  type="number"
                />
              </label>
              <label className="create-field">
                Break duration (minutes)
                <input
                  defaultValue={initialConfig.breakDurationMinutes}
                  min="1"
                  name="breakDuration"
                  required
                  type="number"
                />
              </label>
              <label className="create-field">
                Registration closes at level
                <input
                  defaultValue={initialConfig.registrationClosesAtLevel}
                  min="1"
                  name="registrationClosesAt"
                  required
                  type="number"
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="create-section">
            <legend>Prize Pool</legend>
            <div className="prize-payout-list">
              {prizePercentageInputs.map((percentage, index) => (
                <div className="prize-payout-row" key={index}>
                  <label className="create-field">
                    {formatOrdinalPlace(index + 1)} place
                    <span className="create-percentage-input">
                      <input
                        max="100"
                        min="0"
                        onChange={(event) => {
                          const value = event.currentTarget.value
                          setPrizePercentageInputs((current) =>
                            current.map((currentPercentage, currentIndex) =>
                              currentIndex === index ? value : currentPercentage,
                            ),
                          )
                          setSubmitError('')
                        }}
                        required
                        step="0.01"
                        type="number"
                        value={percentage}
                      />
                      <span aria-hidden="true">%</span>
                    </span>
                  </label>
                  {index === prizePercentageInputs.length - 1 && index > 0 && (
                    <button
                      aria-label={`Remove ${formatOrdinalPlace(index + 1)} place prize`}
                      className="prize-delete-button"
                      onClick={() =>
                        setPrizePercentageInputs((current) => current.slice(0, -1))
                      }
                      type="button"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="prize-payout-actions">
              <button
                className="prize-add-button"
                onClick={() =>
                  setPrizePercentageInputs((current) => [...current, '0'])
                }
                type="button"
              >
                Add {formatOrdinalPlace(prizePercentageInputs.length + 1)} place
              </button>
              <span className="prize-percentage-total">
                Allocated:{' '}
                {roundedPrizePercentageTotal.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                %
              </span>
            </div>
          </fieldset>

          <fieldset className="create-section">
            <legend>Blind Structure</legend>
            <table className="blind-options-table">
              <thead>
                <tr>
                  <th scope="col">Select</th>
                  <th scope="col">Name</th>
                    <th scope="col">View</th>
                </tr>
              </thead>
              <tbody>
                {blindStructures.map((structure) => (
                  <tr key={structure.id}>
                    <td>
                      <input
                        aria-label={`Select ${structure.name} blind structure`}
                        checked={selectedBlindStructureId === structure.id}
                        name="blindStructure"
                        onChange={() =>
                          setSelectedBlindStructureId((selectedId) =>
                            selectedId === structure.id ? null : structure.id,
                          )
                        }
                        type="checkbox"
                        value={structure.id}
                      />
                    </td>
                    <td>{structure.name}</td>
                    <td>
                      <button
                        className="blind-edit-button"
                        onClick={() => setViewingBlindStructureId(structure.id)}
                        type="button"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </fieldset>

          {submitError && (
            <p className="create-form-error" role="alert">
              {submitError}
            </p>
          )}

          <div className="create-form-actions">
            <button className="create-submit" type="submit">
              Create Tournament
            </button>
          </div>
        </form>

        {viewingBlindStructure && (
          <div
            className="create-modal-backdrop"
            onMouseDown={() => setViewingBlindStructureId(null)}
          >
            <section
              aria-labelledby="blind-viewer-title"
              className="blind-viewer"
              onMouseDown={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="blind-viewer-heading">
                <h2 id="blind-viewer-title">View Blind Structure</h2>
                <button
                  aria-label="Close blind structure viewer"
                  className="blind-viewer-close"
                  onClick={() => setViewingBlindStructureId(null)}
                  type="button"
                >
                  ×
                </button>
              </div>
              <div className="blind-structure-name">
                <span>Name</span>
                <strong>{viewingBlindStructure.name}</strong>
              </div>
              <div className="blind-levels-scroll">
                <table className="blind-levels-table">
                  <thead>
                    <tr>
                      <th scope="col">Level</th>
                      <th scope="col">Blinds</th>
                      <th scope="col">Ante</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewingBlindStructure.levels.map((blindLevel, index) => (
                      <tr key={`${blindLevel.kind}-${index}`}>
                        <td className={blindLevel.kind === 'break' ? 'blind-break-label' : undefined}>
                          {blindLevel.kind === 'break'
                            ? 'BREAK'
                            : getBlindLevelNumber(viewingBlindStructure.levels, index)}
                        </td>
                        <td className={blindLevel.kind === 'break' ? 'blind-break-label' : undefined}>
                          {blindLevel.kind === 'break' ? (
                            'BREAK'
                          ) : (
                            `${blindLevel.smallBlind}/${blindLevel.bigBlind}`
                          )}
                        </td>
                        <td className={blindLevel.kind === 'break' ? 'blind-break-label' : undefined}>
                          {blindLevel.kind === 'break'
                            ? 'BREAK'
                            : (blindLevel.ante ?? blindLevel.smallBlind)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  )
}

export default CreateTournament
