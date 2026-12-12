import { useState } from 'react';
import { enablePush, isIOS, isStandalone, signIn } from '../firebase';
import { Icon } from '../ui';

/** Without uid: the sign-in screen. With uid: install + notification steps, then done(). */
export default function Onboarding({ uid, done }: { uid?: string; done?: () => void }) {
  const needsInstall = isIOS() && !isStandalone();
  const [step, setStep] = useState<'install' | 'notify'>(needsInstall ? 'install' : 'notify');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  if (!uid) {
    return (
      <div className="onboard">
        <div className="grow">
          <img src="/icon-192.png" alt="" width="72" height="72" style={{ borderRadius: 20 }} />
          <div className="section">
            <h1>Never lose track of an application again</h1>
            <p>Log every job you apply to. JobTracker tells you when to follow up, so nothing goes quiet without you noticing.</p>
          </div>
          <ul className="section" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {['A Today list of who to follow up with', 'Every stage from Applied to Offer', 'Paste a job link, details fill in'].map((t) => (
              <li key={t} style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 15 }}>
                <span style={{ width: 22, height: 22, borderRadius: 11, background: 'var(--accent-tint)', color: 'var(--accent)', display: 'grid', placeItems: 'center' }}><Icon.check /></span>{t}
              </li>
            ))}
          </ul>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn big" disabled={busy} onClick={() => run(signIn)}>{busy ? 'Opening Google…' : 'Continue with Google'}</button>
        <p className="small muted" style={{ textAlign: 'center' }}>Your jobs sync between your phone and laptop.</p>
      </div>
    );
  }

  if (step === 'install') {
    return (
      <div className="onboard">
        <div className="grow">
          <div className="section">
            <h1>Add JobTracker to your Home Screen</h1>
            <p>On iPhone, reminders only work once the app is on your Home Screen. It takes 10 seconds.</p>
          </div>
          <ol className="steps card list">
            <li><span>1</span><span style={{ flex: 1 }}>Tap <b>Share</b> in Safari’s toolbar</span><span style={{ color: 'var(--accent)' }}><Icon.share /></span></li>
            <li><span>2</span><span>Choose <b>Add to Home Screen</b></span></li>
            <li><span>3</span><span>Open JobTracker from your Home Screen</span></li>
          </ol>
        </div>
        <button className="btn big" onClick={() => setStep('notify')}>I’ll do it later</button>
      </div>
    );
  }

  return (
    <div className="onboard">
      <div className="grow">
        <div className="section">
          <h1>Get a nudge when it’s time to follow up</h1>
          <p>Once a day, if an application has gone quiet (7 days after applying, 3 days after an interview). You can change this in Settings.</p>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn big primary" disabled={busy} onClick={() => run(async () => { await enablePush(uid); done!(); })}>
        {busy ? 'Turning on…' : 'Allow notifications'}
      </button>
      <button className="link-btn" style={{ alignSelf: 'center' }} onClick={done}>Not now</button>
    </div>
  );
}
