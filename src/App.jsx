import { useEffect, useState } from 'react';

// Stage 1 shell: main screen loads with no keys and reports key status.
export default function App() {
  const [lang, setLang] = useState('hi');
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }));
  }, []);

  const hi = lang === 'hi';
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          Arzi <span className="deva">अर्ज़ी</span>
        </div>
        <div className="toggle" role="group" aria-label="Language">
          <button className={hi ? 'on' : ''} onClick={() => setLang('hi')}>हिन्दी</button>
          <button className={!hi ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        </div>
      </header>
      <main className="screen">
        <h1 className="hero">
          {hi
            ? 'Namaste, main Arzi hoon. Bank ya card ki samasya apne shabdon mein bataiye.'
            : "Namaste, I'm Arzi. Tell me your bank or card problem in your own words."}
        </h1>
        <p className="muted">{hi ? 'Ab aur features aa rahe hain.' : 'More coming in the next stage.'}</p>
        <p className="safety">
          🔒 {hi ? 'Arzi kabhi OTP, PIN ya password nahi maangti.' : 'Arzi never asks for your OTP, PIN or password.'}
        </p>
        <p className="keys">
          {health == null
            ? '…'
            : health.stt?.keySet
              ? `Voice: ${health.stt.provider} ✓`
              : hi
                ? 'Voice key set nahi hai: demo ya typing use karein.'
                : 'Voice key not set: use the demo or type instead.'}
        </p>
      </main>
      <footer className="disclaimer">
        {hi ? 'Prakriya ki jaankari, kanooni salah nahi.' : 'Procedural information, not legal advice.'}
      </footer>
    </div>
  );
}
