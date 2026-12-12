import { useMutation, useQueryClient } from '@tanstack/react-query'
import { guessDeviceName } from '@/client/lib/device'
import { clearPersistedCache } from '@/client/lib/persistence'
import { queryKeys } from '@/client/lib/queryKeys'
import type { SetupRequest } from '@/shared/schemas/auth'
import { authApi } from './api'
import { runAuthentication, runRegistration } from './passkey'

export function useSetupMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (values: Omit<SetupRequest, 'deviceName'>) => authApi.setup({ ...values, deviceName: guessDeviceName() }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: queryKeys.me })
      void qc.invalidateQueries({ queryKey: queryKeys.setupStatus })
    },
  })
}

export function usePasswordLoginMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (password: string) => authApi.login({ method: 'password', password, deviceName: guessDeviceName() }),
    onSuccess: () => qc.removeQueries({ queryKey: queryKeys.me }),
  })
}

/** Zwraca { cancelled: true }, gdy użytkownik anulował okno systemowe. */
export function usePasskeyLoginMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<{ cancelled: boolean }> => {
      const { challengeId, options } = await authApi.loginOptions()
      const result = await runAuthentication(options)
      if (result.cancelled) return { cancelled: true }
      await authApi.login({ method: 'passkey', challengeId, response: result.response, deviceName: guessDeviceName() })
      return { cancelled: false }
    },
    onSuccess: (r) => {
      if (!r.cancelled) qc.removeQueries({ queryKey: queryKeys.me })
    },
  })
}

export function usePasskeyRegistrationMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<{ cancelled: boolean }> => {
      const { challengeId, options } = await authApi.registerOptions()
      const result = await runRegistration(options)
      if (result.cancelled) return { cancelled: true }
      await authApi.registerVerify({ challengeId, response: result.response, deviceName: guessDeviceName() })
      return { cancelled: false }
    },
    onSuccess: (r) => {
      if (!r.cancelled) {
        void qc.invalidateQueries({ queryKey: queryKeys.me })
        void qc.invalidateQueries({ queryKey: queryKeys.setupStatus })
      }
    },
  })
}

export function useLogoutMutation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      qc.clear()
      void clearPersistedCache()
    },
  })
}
