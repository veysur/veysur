import { ConditionCombinator } from 'veysur-common'

import { Button } from 'component/shadcn/button'
import { ButtonGroup } from 'component/shadcn/button-group'

interface CombinatorToggleProps {
  value: ConditionCombinator
  onChange: (value: ConditionCombinator) => void
  disabled?: boolean
}

export function CombinatorToggle({
  value,
  onChange,
  disabled,
}: CombinatorToggleProps) {
  return (
    <ButtonGroup>
      <Button
        size="xs"
        variant={value === '&&' ? 'default' : 'outline'}
        onClick={() => onChange('&&')}
        disabled={disabled}
      >
        AND
      </Button>
      <Button
        size="xs"
        variant={value === '||' ? 'default' : 'outline'}
        onClick={() => onChange('||')}
        disabled={disabled}
      >
        OR
      </Button>
    </ButtonGroup>
  )
}
