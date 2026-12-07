import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import './auth.css';

export default function Login() {
  const { login, supabaseConfigured } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');

  const validate = () => {
    const e = {};
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email';
    if (!form.password) e.password = 'Password is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setServerError('');
    if (!validate()) return;
    setBusy(true);
    try {
      await login({ email: form.email.trim().toLowerCase(), password: form.password });
      toast.success('Welcome back!');
      navigate(location.state?.from || '/app/dashboard', { replace: true });
    } catch (err) {
      setServerError(toast.fromError(err, 'Sign in failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-card">
      <Link to="/" className="auth-brand">
        <span className="auth-brand__logo">M</span>
        MarketMate AI
      </Link>

      <h1 className="auth-title">Welcome back</h1>
      <p className="auth-sub">Sign in to manage your business.</p>

      {!supabaseConfigured && (
        <div className="alert alert--warning" role="alert">
          <div>
            <strong>Supabase is not configured</strong>
            Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{' '}
            <code>frontend/.env</code>, then restart the dev server.
          </div>
        </div>
      )}

      {serverError && (
        <div className="alert alert--error" role="alert">
          {serverError}
        </div>
      )}

      <form onSubmit={submit} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            className={`input${errors.email ? ' input--error' : ''}`}
            placeholder="you@business.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            autoComplete="email"
            disabled={busy}
          />
          {errors.email && <div className="field__error">{errors.email}</div>}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            className={`input${errors.password ? ' input--error' : ''}`}
            placeholder="••••••••"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            autoComplete="current-password"
            disabled={busy}
          />
          {errors.password && <div className="field__error">{errors.password}</div>}
        </div>

        <button
          type="submit"
          className="btn btn--primary btn--lg btn--block"
          disabled={busy || !supabaseConfigured}
        >
          {busy && <span className="btn__spinner" aria-hidden="true" />}
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="auth-alt">
        New to MarketMate AI? <Link to="/register">Create an account</Link>
      </p>

      <div className="auth-demo">
        <strong>Demo account</strong>
        <code>owner@marketmate.test</code>
        <code>password123</code>
        <span className="tiny muted">Available after running supabase/seed.sql</span>
      </div>
    </div>
  );
}
