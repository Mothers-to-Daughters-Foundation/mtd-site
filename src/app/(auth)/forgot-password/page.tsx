import { redirect } from 'next/navigation';

// Sign-in uses emailed links now, so there are no passwords to reset. Old
// links to this page go to Sign in.
export default function PasswordPageGone() {
  redirect('/login');
}
