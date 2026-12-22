import { CheckCircle2, CircleAlert, Info, Loader2, TriangleAlert, X } from 'lucide-react'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`shimmer rounded-lg ${className}`} />
}

export function Spinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`animate-spin ${className}`} />
}

export function Alert({
  tone = 'bad',
  children,
  onDismiss,
  className = '',
}: {
  tone?: 'bad' | 'warn' | 'ok' | 'info'
  children: ReactNode
  onDismiss?: () => void
  className?: string
}) {
  const toneClass = tone === 'ok' ? 'alert-ok' : tone === 'warn' ? 'alert-warn' : tone === 'info' ? 'alert-info' : 'alert-bad'
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'warn' ? TriangleAlert : tone === 'info' ? Info : CircleAlert
  return (
    <div className={`alert ${toneClass} animate-toast-in ${className}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 text-sm leading-6">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 cursor-pointer rounded-md p-1 opacity-70 transition hover:opacity-100"
          aria-label="Dismiss"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-gradient-to-r from-[#7c3aed] to-[#a855f7]' : 'bg-soft'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  )
}

export function ProgressBar({
  value,
  tone = 'primary',
  className = '',
  animated = false,
}: {
  value: number
  tone?: 'primary' | 'ok' | 'warn'
  className?: string
  animated?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, value))
  const fill =
    tone === 'ok'
      ? 'linear-gradient(90deg, #059669, #34d399)'
      : tone === 'warn'
        ? 'linear-gradient(90deg, #d97706, #fbbf24)'
        : 'linear-gradient(90deg, #7c3aed, #c084fc)'
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-surface2 ${className}`}>
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out ${animated ? 'animated-gradient' : ''}`}
        style={{ width: `${clamped}%`, backgroundImage: fill, backgroundSize: animated ? '220% 220%' : undefined }}
      />
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  children,
  footer,
  size = 'lg',
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  icon?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg' | 'xl' | '2xl'
}) {
  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handler)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  const width = size === 'md' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : size === 'xl' ? 'max-w-4xl' : 'max-w-5xl'

  // Portaled so animated page wrappers (which create a containing block) cannot clip the overlay.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-[#070310]/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative z-10 flex max-h-[94vh] w-full ${width} animate-modal-in flex-col overflow-hidden rounded-t-3xl border border-soft bg-surface-solid shadow-2xl sm:rounded-3xl`}
      >
        <div className="flex items-start gap-3 border-b border-soft px-5 py-4 sm:px-6">
          {icon && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-ink sm:text-lg">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-muted sm:text-[13px]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-icon h-8 w-8 shrink-0"
            aria-label="Close dialog"
          >
            <X size={15} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <div className="border-t border-soft bg-surface2/60 px-5 py-3.5 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      icon={<TriangleAlert size={17} />}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy}>
            {busy && <Spinner size={14} />}
            {confirmLabel}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-6 text-muted">{message}</p>
    </Modal>
  )
}

export function Toast({
  message,
  tone = 'ok',
  onClose,
}: {
  message: string
  tone?: 'ok' | 'bad' | 'warn'
  onClose?: () => void
}) {
  const toneClass =
    tone === 'ok'
      ? 'border-ok-border bg-surface-solid text-ok'
      : tone === 'warn'
        ? 'border-warn-border bg-surface-solid text-warn'
        : 'border-bad-border bg-surface-solid text-bad'
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'warn' ? TriangleAlert : CircleAlert
  return (
    <div
      className={`fixed bottom-5 right-4 z-[60] flex max-w-sm animate-toast-in items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl sm:right-6 ${toneClass}`}
      role="status"
    >
      <Icon size={16} className="shrink-0" />
      <span className="text-ink">{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="ml-1 cursor-pointer opacity-60 hover:opacity-100" aria-label="Dismiss notification">
          <X size={13} />
        </button>
      )}
    </div>
  )
}
