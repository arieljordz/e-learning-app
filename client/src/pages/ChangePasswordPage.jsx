import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import ChangePasswordForm from '../features/auth/ChangePasswordForm.jsx';
import { selectCurrentUser, signOut } from '../features/auth/authSlice.js';
import { homePathFor } from '../features/auth/roles.js';

/** Required step for accounts with a temporary (admin-set) password. */
export default function ChangePasswordPage() {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">Choose a new password</h1>
      <p className="mt-1 text-ink-500">
        {user?.mustChangePassword
          ? 'Your account uses a temporary password. Set your own password to continue.'
          : 'Update your password.'}
      </p>
      <Card className="mt-6">
        <ChangePasswordForm
          currentPasswordLabel="Temporary password"
          onSuccess={(updated) => navigate(homePathFor(updated.role), { replace: true })}
        />
      </Card>
      <Button icon={LogOut} variant="ghost" className="mt-4" onClick={() => dispatch(signOut())}>
        Sign out instead
      </Button>
    </div>
  );
}
