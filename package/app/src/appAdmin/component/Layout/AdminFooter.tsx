import React from 'react'
import { BookOpen } from 'lucide-react'

import { AppVersion } from 'component/AppVersion'
import { Button } from 'component/shadcn/button'
import { AuthDomain } from 'model/service/AuthDomain/AuthDomain'

export const AdminFooter: React.FC = () => (
  <footer
    className="border-t border-border bg-footer text-footer-foreground px-4 py-3 flex items-center justify-between"
    style={{
      paddingBottom: 'calc(0.75rem + var(--bottom-banner-height, 0px))',
    }}
  >
    <AppVersion className="text-xs font-mono text-footer-foreground/40" />
    <Button
      variant="footerLink"

      tooltip="Docs"
      asChild
    >
      <a
        href={AuthDomain.getDocsUrl()}
        target="_blank"
        rel="noopener noreferrer"
      >
        <BookOpen size={14} />
        Docs
      </a>
    </Button>
  </footer>
)
