import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { verifyPinConstantTime } from '../lib/crypto';
import { APP_NAME, APP_NAME_TA } from '../config/app';
import { Button } from './ui';

export function PinLockScreen() {
  const { state, setLocked } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
  }, [pin]);

  const handleUnlock = async () => {
    if (!state.settings.pinSalt || !state.settings.pinHash) {
      setLocked(false);
      return;
    }
    const ok = await verifyPinConstantTime(pin, state.settings.pinSalt, state.settings.pinHash);
    if (ok) {
      setLocked(false);
      setPin('');
    } else {
      setError(state.locale === 'ta' ? 'தவறான PIN எண்' : 'Incorrect PIN');
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-parchment flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-card border border-hairline rounded-3xl p-6 shadow-raised text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-zari text-white flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-ink">{APP_NAME}</h1>
          <div className="text-sm font-tamil text-muted">{APP_NAME_TA}</div>
        </div>
        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
          placeholder="Enter PIN"
          className="w-full min-h-[52px] text-center text-2xl tracking-[0.4em] rounded-xl border border-hairline bg-parchment font-bold"
          autoFocus
        />
        {error && <p className="text-sm text-red-700 font-medium">{error}</p>}
        <Button className="w-full" size="lg" onClick={handleUnlock}>
          Unlock Shop Ledger
        </Button>
      </div>
    </div>
  );
}
