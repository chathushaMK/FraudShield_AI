import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  FlaskConical,
  Lock,
  Mail,
  Shield,
  UserCog,
} from 'lucide-react';
import Button from '@shared/components/common/Button';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { getErrorMessage } from '@shared/services';
import { cn } from '@shared/utils/cn';

const ANALYST_PORTAL_URL = import.meta.env.VITE_ANALYST_PORTAL_URL || 'http://localhost:5174';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid administrator email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function AdminLogin() {
  const { isAuthenticated, role, login, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requestedPath = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (isAuthenticated && role === 'admin') {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [isAuthenticated, role, navigate]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const fillAdminDemo = () => {
    setAuthError(null);
    setValue('email', 'admin@fraudshield.ai', { shouldValidate: true });
    setValue('password', 'Admin123!', { shouldValidate: true });
  };

  const onSubmit = async (values: LoginValues) => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const user = await login(values);
      if (user.role !== 'admin') {
        await logout();
        setAuthError(
          `Access denied: ${user.email} is a Fraud Analyst account. Please sign in on the Fraud Analyst Portal (${ANALYST_PORTAL_URL}).`,
        );
        return;
      }
      toast({
        title: `Welcome, ${user.name}`,
        description: 'Signed in to the FraudShield Admin Console.',
        variant: 'success',
      });
      const destination = requestedPath && requestedPath.startsWith('/admin/') ? requestedPath : '/admin/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      setAuthError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Admin Governance Panel */}
      <div className="hidden flex-col justify-between bg-slate-950 p-10 text-slate-200 lg:flex lg:w-[44%]">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-semibold tracking-tight text-white">FraudShield AI</p>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-400">Admin Console</p>
            </div>
          </div>

          <h1 className="mt-12 text-3xl font-bold leading-tight tracking-tight text-white">
            Platform Governance &amp; ML Lifecycle Control.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
            Dedicated standalone portal for FraudShield administrators to manage RBAC user access, ML model deployments, global risk thresholds,
            compliance reports, and security audit logs.
          </p>

          <div className="mt-10 rounded-xl border border-indigo-500/20 bg-indigo-950/30 p-4 text-xs text-slate-300">
            <p className="font-semibold text-indigo-300">Looking for the Fraud Analyst Portal?</p>
            <p className="mt-1 text-slate-400">
              Investigations, SHAP explainability, anomaly triage, and live transaction reviews run in the dedicated Analyst app.
            </p>
            <a
              href={ANALYST_PORTAL_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 font-medium text-indigo-300 hover:text-indigo-200"
            >
              Open Fraud Analyst Portal ({ANALYST_PORTAL_URL})
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <p className="text-xs text-slate-500">Admin Portal · Dedicated Frontend App (port 5173) · FastAPI RBAC ready</p>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-7 flex flex-col items-center text-center lg:hidden">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-950 text-indigo-400 shadow-md">
              <Shield className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">FraudShield Admin</h1>
            <p className="mt-1 text-xs text-slate-500">Platform Administration Console</p>
          </div>

          <div className="card p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Admin Sign In</h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                Admin Only
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Authenticate with an Administrator account to enter the console.</p>

            {authError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
              <div>
                <label htmlFor="admin-email" className="label">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@fraudshield.ai"
                    {...register('email')}
                    className={cn('input pl-9', errors.email && 'input-error')}
                  />
                </div>
                {errors.email && <p className="field-error">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="admin-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter admin password"
                    {...register('password')}
                    className={cn('input pl-9', errors.password && 'input-error')}
                  />
                </div>
                {errors.password && <p className="field-error">{errors.password.message}</p>}
              </div>

              <Button type="submit" size="lg" loading={submitting} rightIcon={<ArrowRight className="h-4 w-4" />} className="w-full">
                Sign In to Admin Console
              </Button>
            </form>

            {/* Demo Admin Account Box */}
            <div className="mt-6 rounded-xl border border-amber-200/80 bg-amber-50/60 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
                Demo Admin Account (Frontend Only)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                For demonstration only. Do not store plaintext passwords in production.
              </p>
              <button
                type="button"
                onClick={fillAdminDemo}
                className="mt-3 flex w-full items-center justify-between rounded-lg border border-indigo-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <div>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                    <UserCog className="h-3.5 w-3.5" /> Fill Admin Credentials
                  </span>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600">admin@fraudshield.ai / Admin123!</p>
                </div>
                <ArrowRight className="h-4 w-4 text-indigo-500" />
              </button>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Fraud Analyst?{' '}
            <a href={ANALYST_PORTAL_URL} className="font-medium text-brand-600 hover:text-brand-700">
              Open Fraud Analyst Portal ({ANALYST_PORTAL_URL})
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
