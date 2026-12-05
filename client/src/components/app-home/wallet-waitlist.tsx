import { useId, useState, type FormEvent } from 'react';

type Phase = 'idle' | 'sending' | 'subscribed' | 'already_subscribed' | 'invalid' | 'error';

/** Posts `{ email }` and surfaces the three waitlist outcomes inline. */
export function WalletWaitlist() {
  const fieldId = useId();
  const [email, setEmail] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [detail, setDetail] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === 'sending') return;
    const trimmed = email.trim();
    if (!trimmed) {
      setPhase('invalid');
      setDetail('Enter a valid email address.');
      return;
    }
    setPhase('sending');
    setDetail('');
    try {
      const response = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const body = await response.json().catch(() => null) as { status?: string; error?: string; message?: string } | null;
      if (response.status === 400 && body?.error === 'INVALID_EMAIL') {
        setPhase('invalid');
        setDetail(body.message || 'Enter a valid email address.');
        return;
      }
      if (response.ok && body?.status === 'subscribed') {
        setPhase('subscribed');
        setEmail('');
        return;
      }
      if (response.ok && body?.status === 'already_subscribed') {
        setPhase('already_subscribed');
        setEmail('');
        return;
      }
      setPhase('error');
      setDetail(body?.message || 'Could not join the list. Try again.');
    } catch {
      setPhase('error');
      setDetail('Could not join the list. Try again.');
    }
  }

  if (phase === 'subscribed' || phase === 'already_subscribed') {
    return (
      <section className="appx-card" aria-label="Get SkyHedge launch updates">
        <p className="appx-cardtitle" role="status">{phase === 'subscribed' ? "You're on the list." : 'This email is already on the list.'}</p>
        <p className="appx-kicker">{phase === 'subscribed' ? "We'll email you with launch updates." : "We'll email this address when there's something new."}</p>
      </section>
    );
  }

  return (
    <form className="appx-card appx-wait" aria-label="Get SkyHedge launch updates" onSubmit={(event) => void onSubmit(event)} noValidate>
      <p className="appx-cardtitle">Get launch updates</p>
      <label className="sr-only" htmlFor={fieldId}>Email</label>
      <div className="appx-waitrow">
        <input
          id={fieldId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          placeholder="Email address"
          value={email}
          aria-invalid={phase === 'invalid'}
          aria-describedby={detail ? `${fieldId}-msg` : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            if (phase === 'invalid' || phase === 'error') setPhase('idle');
          }}
        />
        <button type="submit" disabled={phase === 'sending'}>{phase === 'sending' ? 'Sending…' : 'Join'}</button>
      </div>
      {detail ? <p id={`${fieldId}-msg`} className="appx-waitmsg" role="alert">{detail}</p> : null}
    </form>
  );
}
