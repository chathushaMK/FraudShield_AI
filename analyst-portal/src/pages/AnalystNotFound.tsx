import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldQuestion } from 'lucide-react';
import Button from '@shared/components/common/Button';
import { useAuth } from '@shared/context/AuthContext';

export default function AnalystNotFound() {
  const navigate = useNavigate();
  const { isAuthenticated, role } = useAuth();
  const target = isAuthenticated && role === 'analyst' ? '/analyst/dashboard' : '/login';

  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <ShieldQuestion className="h-7 w-7" />
      </div>
      <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-widest text-brand-600">Error 404</p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900">Analyst page not found</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        The requested route does not exist in the FraudShield Analyst Workspace.
      </p>
      <Button leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate(target)} className="mt-6">
        {target === '/login' ? 'Back to Analyst Sign In' : 'Back to Analyst Dashboard'}
      </Button>
    </div>
  );
}
