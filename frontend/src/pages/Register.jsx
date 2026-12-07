import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import './auth.css';

const CATEGORIES = [
  'Homemade Food & Snacks',
  'Pickles, Spices & Traditional Products',
  'Homemade Dairy Products',
  'Handmade Crafts & Decorations',
  'Natural Skincare Products',
  'Homemade Sweets & Bakery',
  'Organic & Locally Produced Products',
  'Other',
];

const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Marathi', 'Gujarati'];

export default function Register() {
  const { register, supabaseConfigured } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm: '',
    business_name: '',
    category: CATEGORIES[0],
    location: '',
    contact_number: '',
    marketing_language: LANGUAGES[0],
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validateStep1 = () => {
    const e = {};
    if (!form.full_name.trim()) e.full_name = 'Your name is required';
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Enter a valid email';
    if (form.password.length < 8) e.password = 'At least 8 characters';
    if (form.confirm !== form.password) e.confirm = 'Passwords do not match';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = () => {
    const e = {};
    if (!form.business_name.trim()) e.business_name = 'Business name is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = (ev) => {
    ev.preventDefault();
    setServerError('');
    if (!validateStep1()) return;
    setStep(2);
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setServerError('');
    if (!validateStep2()) return;
    setBusy(true);
    try {
      await register({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        full_name: form.full_name.trim(),
      });
      toast.success('Account created — let us set up your business');
      navigate('/app/business', {
        state: {
          prefill: {
            name: form.business_name.trim(),
            category: form.category,
            location: form.location.trim(),
            contact_number: form.contact_number.trim(),
            marketing_language: form.marketing_language,
          },
        },
      });
    } catch (err) {
      setServerError(toast.fromError(err, 'Registration failed'));
      setStep(1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-card auth-card--wide">
      <Link to="/" className="auth-brand">
        <span className="auth-brand__logo">M</span>
        MarketMate AI
      </Link>

      <div className="auth-steps" aria-hidden="true">
        <span className={step >= 1 ? 'on' : ''}>1 · Account</span>
        <span className={step >= 2 ? 'on' : ''}>2 · Business</span>
      </div>

      <h1 className="auth-title">Create your account</h1>
      <p className="auth-sub">Free to start. No card required.</p>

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
        <div className="alert alert--error" role="alert">{serverError}</div>
      )}

      {step === 1 && (
        <form onSubmit={next} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="full_name">Your name</label>
            <input
              id="full_name"
              className={`input${errors.full_name ? ' input--error' : ''}`}
              placeholder="Priya Sharma"
              value={form.full_name}
              onChange={set('full_name')}
              disabled={busy}
            />
            {errors.full_name && <div className="field__error">{errors.full_name}</div>}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              className={`input${errors.email ? ' input--error' : ''}`}
              placeholder="you@business.com"
              value={form.email}
              onChange={set('email')}
              autoComplete="email"
              disabled={busy}
            />
            {errors.email && <div className="field__error">{errors.email}</div>}
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className={`input${errors.password ? ' input--error' : ''}`}
                placeholder="At least 8 characters"
                value={form.password}
                onChange={set('password')}
                autoComplete="new-password"
                disabled={busy}
              />
              {errors.password && <div className="field__error">{errors.password}</div>}
            </div>
            <div className="field">
              <label className="field__label" htmlFor="confirm">Confirm password</label>
              <input
                id="confirm"
                type="password"
                className={`input${errors.confirm ? ' input--error' : ''}`}
                placeholder="Repeat password"
                value={form.confirm}
                onChange={set('confirm')}
                autoComplete="new-password"
                disabled={busy}
              />
              {errors.confirm && <div className="field__error">{errors.confirm}</div>}
            </div>
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--lg btn--block"
            disabled={busy || !supabaseConfigured}
          >
            Continue
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="business_name">Business name</label>
            <input
              id="business_name"
              className={`input${errors.business_name ? ' input--error' : ''}`}
              placeholder="Sharma's Homemade Kitchen"
              value={form.business_name}
              onChange={set('business_name')}
              disabled={busy}
            />
            {errors.business_name && <div className="field__error">{errors.business_name}</div>}
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="category">Business category</label>
              <select id="category" className="select" value={form.category} onChange={set('category')} disabled={busy}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="marketing_language">Marketing language</label>
              <select
                id="marketing_language"
                className="select"
                value={form.marketing_language}
                onChange={set('marketing_language')}
                disabled={busy}
              >
                {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="location">Location</label>
              <input
                id="location"
                className="input"
                placeholder="Hyderabad, Telangana"
                value={form.location}
                onChange={set('location')}
                disabled={busy}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="contact_number">Contact number</label>
              <input
                id="contact_number"
                className="input"
                placeholder="+91 98765 43210"
                value={form.contact_number}
                onChange={set('contact_number')}
                disabled={busy}
              />
            </div>
          </div>

          <div className="flex gap-1 mt-2">
            <button type="button" className="btn btn--ghost" onClick={() => setStep(1)} disabled={busy}>
              Back
            </button>
            <button
              type="submit"
              className="btn btn--primary btn--lg"
              style={{ flex: 1 }}
              disabled={busy}
            >
              {busy && <span className="btn__spinner" aria-hidden="true" />}
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </div>
        </form>
      )}

      <p className="auth-alt">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
