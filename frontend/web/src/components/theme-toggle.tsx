import { Button } from '@/components/ui/button'
import { useThemeStore, type ThemePreference } from '@/stores/theme-store'

const labels: Record<ThemePreference, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色',
}

export function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)
  const next: ThemePreference =
    preference === 'system' ? 'light' : preference === 'light' ? 'dark' : 'system'
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => setPreference(next)}
      aria-label={`主题：${labels[preference]}`}
    >
      {labels[preference]}
    </Button>
  )
}
