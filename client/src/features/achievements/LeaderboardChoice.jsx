import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Alert from '../../components/ui/Alert.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import { updateProfile } from '../../services/authService.js';
import { selectCurrentUser, userUpdated } from '../auth/authSlice.js';

/** A student's choice to be on the leaderboards. Saved at once. */
export default function LeaderboardChoice({ onChanged }) {
  const dispatch = useDispatch();
  const isShown = useSelector(selectCurrentUser).showOnLeaderboards ?? false;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function change(event) {
    setSaving(true);
    setError(null);
    try {
      dispatch(userUpdated(await updateProfile({ showOnLeaderboards: event.target.checked })));
      onChanged?.();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <CheckboxField
        label="Show my name and points on class leaderboards"
        checked={isShown}
        disabled={saving}
        onChange={change}
      />
      <p className="pl-8 text-sm text-ink-500">
        Classmates who are shown too, and your teacher, can see them. You see the others only while
        you are shown. You can change this at any time.
      </p>
      {error && (
        <Alert tone="error" className="mt-2">
          {error}
        </Alert>
      )}
    </div>
  );
}
