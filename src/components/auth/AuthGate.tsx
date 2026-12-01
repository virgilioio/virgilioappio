
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { signInPath } from '@/lib/authRedirect'

interface AuthGateProps {
  children: React.ReactNode
}

export function AuthGate({ children }: AuthGateProps) {
  const { isAuthenticated, isLoading, isLoggingOut } = useAuth()
  const location = useLocation()

  // Cold-load splash covers this; in-session re-checks render nothing briefly.
  if (isLoading) return null

  if (!isAuthenticated) {
    // A link opened while signed out comes back here after sign-in (never after logging out).
    return <Navigate to={isLoggingOut ? '/auth' : signInPath(location.pathname + location.search + location.hash)} replace />
  }

  return <>{children}</>
}
