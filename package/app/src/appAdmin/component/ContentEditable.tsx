import React, { useCallback, useEffect, useRef } from 'react'

// Plain text only: `value` is survey content that other users wrote, so it is
// never assigned as HTML.
interface ContentEditableProps {
  disabled?: boolean
  id?: string
  testId?: string
  value?: string
  placeholder?: string
  onBlur?: () => void
  onClick?: (e?: Event) => void
  onFocus?: () => void
  onChange?: (content: string) => void
}

export const ContentEditable: React.FC<ContentEditableProps> = ({
  disabled = false,
  id,
  testId,
  value = '',
  placeholder,
  onBlur = () => {},
  onClick = () => {},
  onFocus = () => {},
  onChange = () => {},
}) => {
  const divRef = useRef<HTMLDivElement>(null)

  // Sync content from props only when value changes and element is not focused
  useEffect(() => {
    const element = divRef.current
    if (!element) return

    if (document.activeElement === element) return

    if (element.textContent !== value) {
      element.textContent = value
    }
  }, [value])

  const handleInput = useCallback(
    (e: React.FormEvent<HTMLDivElement>) => {
      onChange(e.currentTarget.textContent || '')
    },
    [onChange],
  )

  const handleBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      const content = e.currentTarget.textContent || ''
      if (content !== value) {
        onChange(content)
      }
      onBlur()
    },
    [onBlur, onChange, value],
  )

  const handleFocus = useCallback(() => {
    onFocus()
  }, [onFocus])

  const isEmpty = !value || value.trim() === ''
  const showPlaceholder = isEmpty && placeholder

  return (
    <div className="relative w-full">
      {showPlaceholder && (
        <div
          className="absolute inset-0 pointer-events-none text-muted-foreground"
          style={{ minHeight: '1em' }}
        >
          {placeholder}
        </div>
      )}
      <div
        ref={divRef}
        id={id}
        contentEditable={disabled ? false : 'plaintext-only'}
        data-testid={testId}
        onInput={handleInput}
        onBlur={handleBlur}
        onClick={(e) => onClick(e.nativeEvent)}
        onFocus={handleFocus}
        className="block w-full p-0 focus:outline-none focus:ring-0 relative"
        style={{
          color: 'inherit',
          backgroundColor: 'transparent',
          minHeight: '1em',
        }}
        suppressContentEditableWarning
      />
    </div>
  )
}
