import { Toast, ToastDescription, ToastRegion, ToastTitle } from '@ui-sdk/react/toast'

export function AppToastRegion() {
  return (
    <ToastRegion className="fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {() => (
        <Toast className="rounded-md border border-border bg-background p-3 shadow-md">
          <ToastTitle className="text-sm font-medium" />
          <ToastDescription className="text-sm text-muted-foreground" />
        </Toast>
      )}
    </ToastRegion>
  )
}
