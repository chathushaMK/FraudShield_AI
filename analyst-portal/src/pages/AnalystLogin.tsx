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
  Radar,
  ShieldCheck,
} from 'lucide-react';
import Button from '@shared/components/common/Button';
import { useAuth } from '@shared/context/AuthContext';
import { useToast } from '@shared/context/ToastContext';
import { getErrorMessage } from '@shared/services';
import { cn } from '@shared/utils/cn';

const ADMIN_PORTAL_URL = import.meta.env.VITE_ADMIN_PORTAL_URL || 'http://localhost:5173';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid analyst email'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function AnalystLogin() {
  const { isAuthenticated, role, login, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const requestedPath = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (isAuthenticated && role === 'analyst') {
      navigate('/analyst/dashboard', { replace: true });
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

  const fillAnalystDemo = () => {
    setAuthError(null);
    setValue('email', 'analyst@fraudshield.ai', { shouldValidate: true });
    setValue('password', 'Analyst123!', { shouldValidate: true });
  };

  const onSubmit = async (values: LoginValues) => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const user = await login(values);
      if (user.role !== 'analyst') {
        await logout();
        setAuthError(
          `Access denied: ${user.email} is an Administrator account. Please sign in on the Admin Console (${ADMIN_PORTAL_URL}).`,
        );
        return;
      }
      toast({
        title: `Welcome, ${user.name}`,
        description: 'Signed in to the Fraud Analyst Operations Workspace.',
        variant: 'success',
      });
      const destination = requestedPath && requestedPath.startsWith('/analyst/') ? requestedPath : '/analyst/dashboard';
      navigate(destination, { replace: true });
    } catch (err) {
      setAuthError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Analyst Operations Panel */}
      <div className="hidden flex-col justify-between bg-navy-900 p-10 text-slate-200 lg:flex lg:w-[44%]">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-md">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-lg font-semibold tracking-tight text-white">FraudShield AI</p>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-sky-400">Analyst Workspace</p>
            </div>
          </div>

          <h1 className="mt-12 text-3xl font-bold leading-tight tracking-tight text-white">
            Real-Time Fraud Triage, SHAP Explainability &amp; Case Investigations.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
            Dedicated standalone portal for Fraud Analysts to inspect flagged transactions, simulate risk vectors, triage Isolation Forest anomalies,
            and resolve investigation cases.
          </p>

          <div className="mt-10 rounded-xl border border-sky-400/20 bg-sky-950/30 p-4 text-xs text-slate-300">
            <p className="font-semibold text-sky-300">Looking for the Admin Console?</p>
            <p className="mt-1 text-slate-400">
              RBAC user management, ML model lifecycle promotions, system thresholds, and audit logs live in the dedicated Admin app.
            </p>
            <a
              href={ADMIN_PORTAL_URL}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 font-medium text-sky-300 hover:text-sky-200"
            >
              Open Admin Console ({ADMIN_PORTAL_URL})
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <p className="text-xs text-slate-500">Fraud Analyst Portal · Dedicated Frontend App (port 5174) · FastAPI RBAC ready</p>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex flex-1 flex-col items-center justify-center bg-slate-50 px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-7 flex flex-col items-center text-center lg:hidden">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-sky-400 shadow-md">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">FraudShield Analyst</h1>
            <p className="mt-1 text-xs text-slate-500">Fraud Operations Workspace</p>
          </div>

          <div className="card p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-900">Fraud Analyst Sign In</h2>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-brand-700 ring-1 ring-inset ring-brand-600/20">
                Analyst Portal
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">Sign in with your Fraud Analyst account to access your triage queue.</p>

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
                <label htmlFor="analyst-email" className="label">
                  Analyst Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="analyst-email"
                    type="email"
                    autoComplete="email"
                    placeholder="analyst@fraudshield.ai"
                    {...register('email')}
                    className={cn('input pl-9', errors.email && 'input-error')}
                  />
                </div>
                {errors.email && <p className="field-error">{errors.email.message}</p>}
              </div>

              <div>
                <label htmlFor="analyst-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="analyst-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter analyst password"
                    {...register('password')}
                    className={cn('input pl-9', errors.password && 'input-error')}
                  />
                </div>
                {errors.password && <p className="field-error">{errors.password.message}</p>}
              </div>

              <Button type="submit" size="lg" loading={submitting} rightIcon={<ArrowRight className="h-4 w-4" />} className="w-full">
                Sign In to Analyst Workspace
              </Button>
            </form>

            {/* Demo Analyst Account Box */}
            <div className="mt-6 rounded-xl border border-amber-200/80 bg-amber-50/60 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
                Demo Fraud Analyst Account (Frontend Only)
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                For demonstration only. Do not store plaintext passwords in production.
              </p>
              <button
                type="button"
                onClick={fillAnalystDemo}
                className="mt-3 flex w-full items-center justify-between rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-brand-400 hover:bg-brand-50/40"
              >
                <div>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                    <Radar className="h-3.5 w-3.5" /> Fill Analyst Credentials
                  </span>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600">analyst@fraudshield.ai / Analyst123!</p>
                </div>
                <ArrowRight className="h-4 w-4 text-brand-500" />
              </button>
            </div>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            Platform Administrator?{' '}
            <a href={ADMIN_PORTAL_URL} className="font-medium text-indigo-600 hover:text-indigo-700">
              Open Admin Console ({ADMIN_PORTAL_URL})
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
