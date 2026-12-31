import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth, usePageTitle } from 'hook'
import { useFlashMessage } from 'component/FlashMessage'
import { AuthDomain } from 'model'

export const PageLogout: React.FC = () => {
  usePageTitle('Logout', { suffix: 'Veysur' })
  const { logout } = useAuth()
  const { setFlashMessage } = useFlashMessage()
  const navigate = useNavigate()
  const hasLoggedOut = useRef(false)

  useEffect(() => {
    // Ensure logout logic only runs once
    if (hasLoggedOut.current) return
    hasLoggedOut.current = true

    // If on project domain, redirect to auth domain's logout
    if (AuthDomain.hasAuthDomain() && !AuthDomain.onAuthDomain()) {
      AuthDomain.handleLogout()
      logout()
      return
    }

    // On auth domain: clear auth, set flash, redirect to login
    logout()
    setFlashMessage('success', 'You are now logged out')

    // Preserve returnTo parameter for login page
    const urlParams = new URLSearchParams(window.location.search)
    const returnTo = urlParams.get('returnTo')
    // An optional same-origin path to land on instead of the login page, for
    // a flow that must end signed out somewhere else (e.g. `/signup`)
    const next = urlParams.get('next')
    const nextPath = next && /^\/(?![/\\])/.test(next) ? next : null
    const loginPath = returnTo
      ? `/login?returnTo=${encodeURIComponent(returnTo)}`
      : '/login'

    navigate(nextPath ?? loginPath, { replace: true })
  }, [logout, setFlashMessage, navigate])

  // Show brief loading state while redirecting
  return (
    <div>
      <div className="flex h-1/2 flex-col justify-center items-center">
        <div className="mx-auto flex justify-center">Logging out...</div>
      </div>
    </div>
  )
}

export default PageLogout
