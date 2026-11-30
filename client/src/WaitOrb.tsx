import { ThinkingOrb } from 'thinking-orbs'
import { useMotionPreference } from './motionPreferenceContext'

export function WaitOrb({ composing = false }: { composing?: boolean }) {
  const { reduced } = useMotionPreference()
  return reduced ? null : <span aria-hidden="true" className="shelter-orb"><ThinkingOrb size={20} theme="light" state={composing ? 'composing' : 'searching'} /></span>
}
