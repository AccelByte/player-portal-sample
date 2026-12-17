import { XIcon } from '@phosphor-icons/react'
import { type ComponentProps, useState } from 'react'
import { cx } from './cx'

type Tone = 'info' | 'success' | 'warning' | 'error' | 'neutral'

const tones: Record<Tone, string> = {
  info: 'border-info bg-info-soft text-info-strong',
  success: 'border-success bg-success-soft text-success-strong',
  warning: 'border-warning bg-warning-soft text-warning-strong',
  error: 'border-danger bg-danger-soft text-danger-strong',
  neutral: 'border-border bg-canvas text-secondary'
}

/** A status message. Errors are announced to screen readers immediately and can be closed. */
export function Alert({
  tone = 'info',
  closable = tone === 'error',
  className,
  children,
  ...props
}: ComponentProps<'div'> & { tone?: Tone; closable?: boolean }) {
  const [closed, setClosed] = useState(false)

  if (closed) return null

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-3 rounded-(--ab-radius-8) border px-5 py-4 text-(length:--ab-font-size-14) [&_a]:font-bold [&_a]:text-current [&_a]:underline',
        tones[tone],
        className
      )}
      {...props}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {closable && (
        <button
          type="button"
          onClick={() => setClosed(true)}
          aria-label="Close"
          className="-my-1 -mr-2 grid size-7 shrink-0 cursor-pointer place-items-center rounded-control border-0 bg-transparent text-current opacity-70 hover:opacity-100 focus-visible:shadow-focus focus-visible:outline-none"
        >
          <XIcon aria-hidden size={16} />
        </button>
      )}
    </div>
  )
}
