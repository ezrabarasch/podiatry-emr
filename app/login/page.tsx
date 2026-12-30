'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'

// "Remember me" keeps the username only. It does not lengthen the session.
const REMEMBER_KEY = 'remi.username'

const inputCls = 'w-full rounded-lg border border-white/15 bg-white/[0.08] py-[11px] pr-3 pl-[38px] text-sm text-white placeholder:text-white/30 outline-none focus:border-[rgba(11,123,232,0.6)] focus:bg-white/[0.12] autofill:[-webkit-text-fill-color:#fff] autofill:[transition:background-color_9999s] max-[480px]:text-base'
const labelCls = 'mb-1.5 block text-[13px] font-medium text-white/90'

function FieldIcon({ d }: { d: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/35">
      <path d={d} />
    </svg>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState('')
  const [showForgot, setShowForgot] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_KEY)
    const form = formRef.current
    if (!saved || !form) return
    ;(form.elements.namedItem('username') as HTMLInputElement).value = saved
    ;(form.elements.namedItem('remember') as HTMLInputElement).checked = true
  }, [])

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const username = String(form.get('username'))
    setError('')
    setLoading(true)

    const result = await signIn('credentials', {
      username,
      password: String(form.get('password')),
      redirect: false,
    })

    setLoading(false)

    if (result?.error) {
      // authorize() surfaces specific messages (e.g. "Account is locked") via error
      setError(result.error === 'CredentialsSignin' ? 'Invalid username or password.' : result.error)
    } else {
      if (form.get('remember')) localStorage.setItem(REMEMBER_KEY, username)
      else localStorage.removeItem(REMEMBER_KEY)
      router.push('/dashboard')
    }
  }

  return (
    <main
      className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-12 text-white [color-scheme:dark]"
      style={{ background: 'linear-gradient(160deg, #06254F 0%, #0A3372 50%, #0E3F87 100%)' }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-[480px]:hidden">
        <div className="absolute -top-20 -right-20 size-[260px] rounded-full bg-[rgba(30,158,108,0.08)]" />
        <div className="absolute -bottom-[60px] -left-[60px] size-[200px] rounded-full bg-[rgba(11,123,232,0.07)]" />
        <div className="absolute top-[40%] right-[10%] size-[140px] rounded-full bg-[rgba(30,158,108,0.05)]" />
      </div>

      <div className="relative w-full max-w-[360px] max-[480px]:max-w-full">
        <Image
          src="/images/remi-logo-white.png"
          alt="Remi by QMed"
          width={1065}
          height={583}
          preload
          className="mx-auto mb-10 h-auto w-full max-w-[280px] max-[480px]:max-w-[200px]"
        />

        <h1 className="mb-7 text-center text-xl font-medium">Sign in to your account</h1>

        {/* method="post": a submit before the page has loaded must not put the password in the URL */}
        <form ref={formRef} method="post" onSubmit={handleLogin}>
          <div className="space-y-5">
            <div>
              <label htmlFor="username" className={labelCls}>Username</label>
              <div className="relative">
                <FieldIcon d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
                <input id="username" name="username" type="text" required autoComplete="username" autoCapitalize="none" placeholder="Enter your username" className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="password" className={labelCls}>Password</label>
              <div className="relative">
                <FieldIcon d="M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4" />
                <input id="password" name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className={inputCls} />
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-[13px] text-white/45">
            <label className="flex items-center gap-1.5">
              {/* Drawn by hand to match the fields; a native checkbox ignores border and background. */}
              <span className="relative flex">
                <input type="checkbox" name="remember" className="peer size-4 cursor-pointer appearance-none rounded border border-white/15 bg-white/[0.08] checked:border-[#1E9E6C] checked:bg-[#1E9E6C] focus-visible:border-[rgba(11,123,232,0.6)] focus-visible:bg-white/[0.12] checked:focus-visible:bg-[#1E9E6C]" />
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="pointer-events-none absolute inset-0 m-auto size-3 opacity-0 peer-checked:opacity-100">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              Remember me
            </label>
            <button type="button" onClick={() => setShowForgot(true)} className="cursor-pointer hover:text-white/70">
              Forgot password?
            </button>
          </div>

          {showForgot && (
            <p role="status" className="mt-3 rounded-lg border border-white/15 bg-white/[0.08] px-3 py-2 text-[13px] text-white/80">
              Ask your administrator to reset your password.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-lg border border-red-300/40 bg-red-500/20 px-3 py-2 text-sm text-red-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-3 w-full cursor-pointer rounded-lg border-2 border-white bg-transparent p-3 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <ul className="mt-8 flex justify-center gap-2">
          {['Clinical', 'Billing', 'PCC integrated'].map(label => (
            <li key={label} className="rounded-xl bg-white/[0.06] px-3 py-1 text-[11px] text-white/35">{label}</li>
          ))}
        </ul>
      </div>
    </main>
  )
}
