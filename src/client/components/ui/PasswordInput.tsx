import { forwardRef, useState } from 'react'
import { Input, type InputProps } from './Input'

export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, 'type' | 'trailing'>>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false)
  return (
    <Input
      ref={ref}
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          className="min-h-11 rounded-ctl px-3 text-sm font-semibold text-accent-dark hover:bg-accent-light"
        >
          {visible ? 'Ukryj hasło' : 'Pokaż hasło'}
        </button>
      }
    />
  )
})
