import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import EmptyState from '../components/EmptyState';
import { InstagramLogo, FacebookLogo, WhatsAppLogo } from '../components/AppLogos';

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

const EMPTY = {
  name: '',
  description: '',
  category: CATEGORIES[0],
  location: '',
  contact_number: '',
  email: '',
  website: '',
  social_instagram: '',
  social_facebook: '',
  social_whatsapp: '',
  target_customer_group: '',
  marketing_language: LANGUAGES[0],
  currency: 'INR',
};

export default function BusinessProfile() {
  const { businesses, refreshMe, activeBusiness, profile, setProfile } = useAuth();
  const toast = useToast();
  const location = useLocation();

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [logoPreview, setLogoPreview] = useState('');

  // Prefill from registration wizard or existing business
  useEffect(() => {
    const prefill = location.state?.prefill;
    if (prefill && !activeBusiness) {
      setForm({ ...EMPTY, ...prefill });
      setIsNew(true);
      setLogoPreview('');
      return;
    }
    if (activeBusiness) {
      const merged = { ...EMPTY };
      Object.keys(EMPTY).forEach((k) => {
        if (activeBusiness[k] !== undefined && activeBusiness[k] !== null) {
          merged[k] = activeBusiness[k];
        }
      });
      setForm(merged);
      setIsNew(false);
      setLogoPreview(activeBusiness.logo_url || '');
    }
  }, [activeBusiness, location.state]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Business name is required';
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email';
    if (form.website && !/^https?:\/\//.test(form.website)) {
      e.website = 'Include http:// or https://';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setBusy(true);
    try {
      const payload = { ...form };
      Object.keys(payload).forEach((k) => {
        if (payload[k] === '') payload[k] = null;
      });

      if (activeBusiness) {
        await api.put(`/business/${activeBusiness.id}`, payload);
        toast.success('Business profile updated');
      } else {
        await api.post('/business', payload);
        toast.success('Business profile created');
      }
      await refreshMe();
      setIsNew(false);
    } catch (err) {
      toast.error(toast.fromError(err, 'Could not save the profile'));
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      await api.post('/auth/profile', {
        full_name: profile?.full_name || '',
        phone: profile?.phone || '',
        preferred_language: profile?.preferred_language || 'English',
      });
      toast.success('Personal profile saved');
    } catch (err) {
      toast.error(toast.fromError(err, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file || !activeBusiness) return;
    if (file.size > 6 * 1024 * 1024) {
      toast.error('Image must be under 6 MB');
      return;
    }
    setUploading(true);
    try {
      const res = await api.upload(`/business/${activeBusiness.id}/logo`, file);
      setLogoPreview(res.logo_url);
      toast.success('Logo uploaded');
      await refreshMe();
    } catch (err) {
      toast.error(toast.fromError(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const storeUrl = activeBusiness ? `${window.location.origin}/store/${activeBusiness.id}` : null;

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>Business Profile</h1>
          <p>This information appears on your storefront and in generated marketing content.</p>
        </div>
        {storeUrl && (
          <div className="page-head__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => window.open(storeUrl, '_blank', 'noopener')}
            >
              View storefront ↗
            </button>
          </div>
        )}
      </div>

      {businesses.length === 0 && !isNew && (
        <EmptyState
          icon="⌂"
          title="Create your business profile"
          message="Tell us about your business so the AI can write relevant marketing and so customers can find you."
        />
      )}

      <div className="grid grid--2">
        <form className="card" onSubmit={submit} noValidate>
          <div className="card__header">
            <h2 className="card__title">Business details</h2>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="bname">Business name *</label>
            <input
              id="bname"
              className={`input${errors.name ? ' input--error' : ''}`}
              value={form.name}
              onChange={set('name')}
              placeholder="Sharma's Homemade Kitchen"
            />
            {errors.name && <div className="field__error">{errors.name}</div>}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="bdesc">Business description</label>
            <textarea
              id="bdesc"
              className="textarea"
              value={form.description || ''}
              onChange={set('description')}
              placeholder="What do you make, and what makes it special?"
            />
            <div className="field__hint">Used by the AI to write on-brand content.</div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="bcat">Category</label>
              <select id="bcat" className="select" value={form.category || ''} onChange={set('category')}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="blang">Marketing language</label>
              <select id="blang" className="select" value={form.marketing_language || 'English'} onChange={set('marketing_language')}>
                {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="bloc">Location</label>
              <input id="bloc" className="input" value={form.location || ''} onChange={set('location')} placeholder="Hyderabad, Telangana" />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="bphone">Contact number</label>
              <input id="bphone" className="input" value={form.contact_number || ''} onChange={set('contact_number')} placeholder="+91 98765 43210" />
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label className="field__label" htmlFor="bemail">Email</label>
              <input
                id="bemail"
                type="email"
                className={`input${errors.email ? ' input--error' : ''}`}
                value={form.email || ''}
                onChange={set('email')}
                placeholder="hello@yourbrand.in"
              />
              {errors.email && <div className="field__error">{errors.email}</div>}
            </div>
            <div className="field">
              <label className="field__label" htmlFor="bweb">Website</label>
              <input
                id="bweb"
                className={`input${errors.website ? ' input--error' : ''}`}
                value={form.website || ''}
                onChange={set('website')}
                placeholder="https://yourbrand.in"
              />
              {errors.website && <div className="field__error">{errors.website}</div>}
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="btgt">Target customer group</label>
            <input
              id="btgt"
              className="input"
              value={form.target_customer_group || ''}
              onChange={set('target_customer_group')}
              placeholder="Health-conscious families, working professionals, NRIs"
            />
          </div>

          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <span className="btn__spinner" aria-hidden="true" />}
            {activeBusiness ? 'Save changes' : 'Create business'}
          </button>
        </form>

        <div className="grid" style={{ alignContent: 'start', gap: '1.15rem' }}>
          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Brand logo</h2>
            </div>
            <div className="flex-center gap-2">
              <div
                className="avatar"
                style={{
                  width: 76,
                  height: 76,
                  borderRadius: 16,
                  fontSize: '1.6rem',
                  overflow: 'hidden',
                  background: 'var(--green-100)',
                  color: 'var(--green-800)',
                }}
              >
                {logoPreview ? (
                  <img src={logoPreview} alt="Business logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  (form.name || 'M')[0].toUpperCase()
                )}
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label className="btn btn--secondary" style={{ cursor: 'pointer' }}>
                  {uploading ? 'Uploading…' : 'Upload logo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    hidden
                    disabled={!activeBusiness || uploading}
                    onChange={(e) => uploadLogo(e.target.files?.[0])}
                  />
                </label>
                <div className="field__hint">
                  PNG or JPG, up to 6 MB. {activeBusiness ? 'Saved to Supabase Storage.' : 'Create the business first.'}
                </div>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Social links</h2>
            </div>
            <div className="field">
              <label className="field__label flex-center gap-1" htmlFor="sig">
                <InstagramLogo size={16} /> Instagram
              </label>
              <input id="sig" className="input" value={form.social_instagram || ''} onChange={set('social_instagram')} placeholder="https://instagram.com/yourbrand" />
            </div>
            <div className="field">
              <label className="field__label flex-center gap-1" htmlFor="sfb">
                <FacebookLogo size={16} /> Facebook
              </label>
              <input id="sfb" className="input" value={form.social_facebook || ''} onChange={set('social_facebook')} placeholder="https://facebook.com/yourbrand" />
            </div>
            <div className="field mb-0">
              <label className="field__label flex-center gap-1" htmlFor="swa">
                <WhatsAppLogo size={16} /> WhatsApp
              </label>
              <input id="swa" className="input" value={form.social_whatsapp || ''} onChange={set('social_whatsapp')} placeholder="https://wa.me/919876543210" />
              <div className="field__hint">Used to build click-to-chat share links.</div>
            </div>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Your storefront</h2>
            </div>
            {storeUrl ? (
              <>
                <p className="small muted" style={{ marginTop: 0 }}>
                  Share this link so customers can browse and order from you.
                </p>
                <div className="flex-center gap-1">
                  <input className="input" readOnly value={storeUrl} onFocus={(e) => e.target.select()} />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => {
                      navigator.clipboard?.writeText(storeUrl);
                      toast.success('Store link copied');
                    }}
                  >
                    Copy
                  </button>
                </div>
              </>
            ) : (
              <p className="small muted mb-0">Available once your business is created.</p>
            )}
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Owner account</h2>
            </div>
            <form onSubmit={saveProfile}>
              <div className="field">
                <label className="field__label" htmlFor="oname">Display name</label>
                <input
                  id="oname"
                  className="input"
                  value={profile?.full_name || ''}
                  onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="ophone">Phone</label>
                <input
                  id="ophone"
                  className="input"
                  value={profile?.phone || ''}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn--secondary btn--sm" disabled={busy}>
                Save account details
              </button>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
