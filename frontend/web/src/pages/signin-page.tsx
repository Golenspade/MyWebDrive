import { OTPInput, OTPInputGroup, OTPInputSlot } from '@ui-sdk/react/otp-input'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { defaultPathForRole, useAuthStore } from '@/stores/auth-store'

export function SignInPage() {
  const navigate = useNavigate()
  const { requestEmailCode, verifyEmailCode, isLoading, isAuthenticated, role, hasHydrated } =
    useAuthStore()
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challengeId, setChallengeId] = useState<string | null>(null)
  const [resendAfterSeconds, setResendAfterSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (resendAfterSeconds <= 0) return
    const timer = window.setInterval(() => {
      setResendAfterSeconds((current) => Math.max(0, current - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendAfterSeconds])

  useEffect(() => {
    if (!hasHydrated || !isAuthenticated) return
    void navigate(defaultPathForRole(role), { replace: true })
  }, [hasHydrated, isAuthenticated, role, navigate])

  async function requestCode() {
    const normalizedEmail = email.trim().toLowerCase()
    const challenge = await requestEmailCode(normalizedEmail)
    setEmail(normalizedEmail)
    setChallengeId(challenge.challengeId)
    setResendAfterSeconds(challenge.resendAfterSeconds)
    setCode('')
    setStep('code')
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      if (step === 'email') {
        await requestCode()
        return
      }
      if (!challengeId || !/^\d{6}$/.test(code)) {
        setError('请输入 6 位数字验证码')
        return
      }
      await verifyEmailCode({ challengeId, email, code })
      void navigate(defaultPathForRole(useAuthStore.getState().role))
    } catch (err) {
      const message = err instanceof Error ? err.message : null
      setError(message || (step === 'email' ? '验证码发送失败' : '验证码校验失败'))
    }
  }

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-6">
      <h1 className="mb-2 text-2xl font-semibold">
        {step === 'email' ? '使用邮箱登录' : '输入验证码'}
      </h1>
      {step === 'code' ? (
        <p className="mb-6 text-sm text-muted-foreground">验证码已发送至 {email}</p>
      ) : (
        <p className="mb-6 text-sm text-muted-foreground">首次验证成功后会创建账户。</p>
      )}
      {error ? (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {error}
        </div>
      ) : null}
      <form onSubmit={onSubmit} className="space-y-4">
        {step === 'email' ? (
          <div className="space-y-2">
            <Label htmlFor="email">邮箱</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              placeholder="请输入邮箱"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="code">6 位验证码</Label>
            <OTPInput
              id="code"
              maxLength={6}
              value={code}
              onValueChange={setCode}
              aria-label="6 位验证码"
              autoFocus
              className="flex gap-2"
            >
              <OTPInputGroup className="flex gap-2">
                {[0, 1, 2, 3, 4, 5].map((index) => (
                  <OTPInputSlot
                    key={index}
                    index={index}
                    className="flex size-10 items-center justify-center rounded-md border border-border font-mono"
                  />
                ))}
              </OTPInputGroup>
            </OTPInput>
          </div>
        )}
        <Button
          type="submit"
          className="w-full"
          disabled={isLoading || (step === 'code' && code.length !== 6)}
        >
          {isLoading ? '处理中…' : step === 'email' ? '发送验证码' : '验证并登录'}
        </Button>
      </form>
      {step === 'code' ? (
        <div className="mt-4 flex justify-between text-sm">
          <button
            type="button"
            className="text-muted-foreground"
            onClick={() => {
              setStep('email')
              setChallengeId(null)
              setCode('')
            }}
          >
            更换邮箱
          </button>
          <button
            type="button"
            className="text-muted-foreground disabled:opacity-50"
            disabled={resendAfterSeconds > 0 || isLoading}
            onClick={() => {
              void requestCode().catch((err: unknown) =>
                setError(err instanceof Error ? err.message : '验证码发送失败'),
              )
            }}
          >
            {resendAfterSeconds > 0 ? `${resendAfterSeconds} 秒后重发` : '重新发送'}
          </button>
        </div>
      ) : null}
    </main>
  )
}
