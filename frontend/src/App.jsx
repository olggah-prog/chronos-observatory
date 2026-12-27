import CometsPage from './CometsPage'
import CosmogramPage from './CosmogramPage'
import EventsPage from './EventsPage'
import PeoplePage from './PeoplePage'

export default function App() {
  const { pathname } = window.location
  if (pathname === '/comets') return <CometsPage />
  if (pathname === '/events') return <EventsPage />
  if (pathname === '/people') return <PeoplePage />
  return <CosmogramPage />
}
