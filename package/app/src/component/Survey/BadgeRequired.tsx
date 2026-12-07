import { Asterisk } from 'lucide-react'

/** Resting required marker: quiet, because most questions are required. Invalid state uses the destructive token elsewhere. */
export const BadgeRequired: React.FC = () => {
  return (
    <Asterisk
      className="h-4 w-4 text-muted-foreground"
      aria-hidden="true"
      data-testid="required-marker"
    />
  )
}
