import { WifiOff } from 'lucide-react'
import { Icon } from '@/client/components/atoms/Icon'

export function OfflineNotice() {
  return (
    <p role="status" className="mb-3 flex items-center gap-2 rounded-ctl bg-warning-bg px-3 py-2 text-sm text-warning">
      <Icon icon={WifiOff} size={16} />
      Jesteś offline — pokazuję ostatnio zapisane dane
    </p>
  )
}
