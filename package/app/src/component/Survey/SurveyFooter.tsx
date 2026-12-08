import React from 'react'

import { ThemedLogo } from 'component/ThemedLogo'

export const SurveyFooter: React.FC = () => {
  const appDomain = process.env.PUBLIC_APP_DOMAIN || 'veysur.com'
  const websiteUrl = `${window.location.protocol}//www.${appDomain}`

  return (
    <footer className="py-4 px-4 border-t">
      <div className="flex items-center justify-end">
        <a href={websiteUrl} target="_blank" rel="noopener noreferrer">
          <ThemedLogo className="h-8 w-auto opacity-90" />
        </a>
      </div>
    </footer>
  )
}
