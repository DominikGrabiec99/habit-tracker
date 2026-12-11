import { useState } from 'react'
import { Button } from '@/client/components/atoms/Button'
import { FormField, type FormFieldProps } from './FormField'

export function PasswordInput(props: Omit<FormFieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false)
  return (
    <FormField
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <Button type="button" variant="ghost" aria-pressed={visible} onClick={() => setVisible((v) => !v)} className="px-3 text-sm">
          {visible ? 'Ukryj hasło' : 'Pokaż hasło'}
        </Button>
      }
    />
  )
}
