import { describe, expect, it } from 'vitest'
import { isAllowedPushEndpoint, pushSubscribeSchema } from './push'

const keys = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' }

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://FCM.GoogleAPIs.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
    // `\` w specjalnym schemacie to separator ścieżki — host nadal jest prawdziwym hostem usługi.
    'https://fcm.googleapis.com\\.evil.com/x',
  ])('accepts %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true)
  })

  it.each([
    // sufiks / prefiks hosta
    'https://fcm.googleapis.com.evil.com/x',
    'https://evilfcm.googleapis.com/x',
    'https://evil-updates.push.services.mozilla.com/x',
    'https://x.push.apple.com.evil.com/x',
    'https://push.apple.com/x',
    'https://notify.windows.com/x',
    // dane uwierzytelniające (host to część po `@`)
    'https://fcm.googleapis.com@evil.com/x',
    'https://fcm.googleapis.com:443@evil.com/x',
    'https://user:pass@fcm.googleapis.com/x',
    'https://user@fcm.googleapis.com/x',
    // host w ścieżce, zapytaniu, fragmencie
    'https://evil.com/fcm.googleapis.com',
    'https://evil.com/?u=https://fcm.googleapis.com',
    'https://evil.com/#fcm.googleapis.com',
    'https://evil.com\\@fcm.googleapis.com',
    // port, schemat, adresy wewnętrzne
    'https://fcm.googleapis.com:8443/x',
    'http://fcm.googleapis.com/x',
    'ftp://fcm.googleapis.com/x',
    'javascript:alert(1)',
    '//fcm.googleapis.com/x',
    'https://localhost/x',
    'https://127.0.0.1/x',
    'https://[::1]/x',
    'https://169.254.169.254/latest/meta-data',
    'https://2130706433/x',
    // znaki sterujące i spacje wewnątrz hosta (parser je usuwa → host z doklejonym sufiksem)
    'https://fcm.googleapis.com\t.evil.com/x',
    'https://fcm.googleapis.com\n.evil.com/x',
    'https://fcm.googleapis.com .evil.com/x',
    // kropka na końcu i homoglify
    'https://fcm.googleapis.com./x',
    'https://fcm.googleapis.cοm/x',
    '',
    'nie-url',
  ])('rejects %j', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false)
  })
})

describe('pushSubscribeSchema', () => {
  it('rejects a disallowed endpoint even when everything else is valid', () => {
    const res = pushSubscribeSchema.safeParse({ endpoint: 'https://fcm.googleapis.com@evil.com/x', keys, deviceName: 'Telefon' })
    expect(res.success).toBe(false)
  })
  it('accepts an allowed endpoint', () => {
    expect(pushSubscribeSchema.safeParse({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys, deviceName: 'Telefon' }).success).toBe(true)
  })
})
