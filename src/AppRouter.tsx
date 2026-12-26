import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import App from './App'
import CreateTournament from './CreateTournament'
import LandingPage from './LandingPage'
import TournamentSummary from './TournamentSummary'

function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/live" element={<App mode="display" />} />
        <Route path="/admin" element={<App mode="admin" />} />
        <Route path="/create" element={<CreateTournament />} />
        <Route path="/summary" element={<TournamentSummary />} />
        <Route path="/summary/:tournamentId" element={<TournamentSummary />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default AppRouter
