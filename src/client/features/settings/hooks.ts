import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { guessDeviceName } from '@/client/lib/device'
import { queryKeys } from '@/client/lib/queryKeys'
import { optimisticMutation } from '@/client/lib/optimisticMutation'
import type { NotificationSettings } from '@/shared/notifications'
import { icsApi, notificationSettingsApi, passkeysApi, passwordApi, pushApi, sessionsApi } from './api'
import { getLocalEndpoint, subscribeThisDevice, unsubscribeThisDevice, type PermissionState } from './push'

export const icsLinkQueryOptions = queryOptions({
  queryKey: queryKeys.icsLink,
  queryFn: icsApi.get,
  staleTime: 0,
})

export function useRotateIcsLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: icsApi.rotate,
    onSuccess: (data) => qc.setQueryData(queryKeys.icsLink, data),
  })
}

export const pushStateQueryOptions = queryOptions({ queryKey: queryKeys.pushState, queryFn: pushApi.state, staleTime: 0 })
export const notificationSettingsQueryOptions = queryOptions({
  queryKey: queryKeys.notificationSettings,
  queryFn: notificationSettingsApi.get,
  staleTime: 0,
})
export const localPushQueryOptions = queryOptions({
  queryKey: queryKeys.browserPush,
  queryFn: getLocalEndpoint,
  staleTime: Infinity,
  networkMode: 'always',
})

/** Włącza powiadomienia na tym urządzeniu: zgoda → subskrypcja w przeglądarce → zapis na serwerze. */
export function useEnablePush(publicKey: string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<{ permission: PermissionState }> => {
      if (!publicKey) throw new Error('Brak klucza VAPID.')
      const { permission, subscription } = await subscribeThisDevice(publicKey)
      if (!subscription) return { permission }
      try {
        await pushApi.subscribe({ endpoint: subscription.endpoint, keys: subscription.keys, deviceName: guessDeviceName() })
      } catch (error) {
        await subscription.unsubscribe().catch(() => false)
        throw error
      }
      return { permission }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.pushState })
      void qc.invalidateQueries({ queryKey: queryKeys.browserPush })
    },
  })
}

export function useDisablePush() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (endpoint: string) => {
      await pushApi.unsubscribe(endpoint)
      await unsubscribeThisDevice()
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.pushState })
      void qc.invalidateQueries({ queryKey: queryKeys.browserPush })
    },
  })
}

export function useSendTestPush() {
  return useMutation({ mutationFn: pushApi.test })
}

/** Zapis ustawień z optymistyczną aktualizacją i wycofaniem przy błędzie. */
export function useSaveNotificationSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: notificationSettingsApi.save,
    ...optimisticMutation<NotificationSettings, NotificationSettings>({
      queryClient: qc,
      cancel: [queryKeys.notificationSettings],
      snapshot: () => qc.getQueryData<NotificationSettings>(queryKeys.notificationSettings),
      apply: (next) => qc.setQueryData(queryKeys.notificationSettings, next),
      rollback: (_next, previous) => qc.setQueryData(queryKeys.notificationSettings, previous),
      invalidate: () => qc.invalidateQueries({ queryKey: queryKeys.notificationSettings }),
    }),
  })
}

export const sessionsQueryOptions = queryOptions({ queryKey: queryKeys.sessions, queryFn: sessionsApi.list, staleTime: 0 })
export const passkeysQueryOptions = queryOptions({ queryKey: queryKeys.passkeys, queryFn: passkeysApi.list, staleTime: 0 })

export function useRevokeSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: sessionsApi.revoke,
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.sessions }),
  })
}

export function useRevokeOtherSessions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: sessionsApi.revokeOthers,
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.sessions }),
  })
}

export function useRemovePasskey() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: passkeysApi.remove,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.passkeys })
      // `hasPasskey` w danych sesji decyduje o karcie „Klucz dostępu”.
      void qc.invalidateQueries({ queryKey: queryKeys.me })
    },
  })
}

/** Zmiana hasła unieważnia inne sesje — odświeżamy ich listę. */
export function useChangePassword() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: passwordApi.change,
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.sessions }),
  })
}
