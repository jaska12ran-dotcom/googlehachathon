import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import useApi from '../hooks/useApi';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import { GeminiLogo, InstagramLogo, FacebookLogo, WhatsAppLogo } from '../components/AppLogos';
import { safeExternalUrl } from '../utils/safeUrl';

const TONES = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'emotional', label: 'Emotional' },
  { value: 'festival', label: 'Festival' },
  { value: 'offer', label: 'Offer / urgency' },
  { value: 'premium', label: 'Premium' },
];

const LANGUAGES = [
  'English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Kannada',
  'Malayalam', 'Bengali', 'Gujarati', 'Punjabi',
];

const CAMPAIGN_TYPES = [
  { value: 'social_post', label: 'Social post' },
  { value: 'discount_banner', label: 'Discount banner' },
  { value: 'festival_campaign', label: 'Festival campaign' },
  { value: 'product_launch', label: 'Product launch' },
  { value: 'whatsapp_status', label: 'WhatsApp status' },
  { value: 'facebook_ad', label: 'Facebook ad' },
];

const TEMPLATES = [
  { value: 'instagram_square', label: 'Instagram square (1080 × 1080)' },
  { value: 'instagram_story', label: 'Instagram story (1080 × 1920)' },
  { value: 'facebook_post', label: 'Facebook post (1200 × 630)' },
  { value: 'whatsapp_status', label: 'WhatsApp status (1080 × 1920)' },
];

const SHARE_KINDS = [
  { value: 'whatsapp_promo', label: 'WhatsApp promo' },
  { value: 'share_link_message', label: 'Share link message' },
  { value: 'festival_greeting', label: 'Festival greeting' },
  { value: 'follow_up', label: 'Customer follow-up' },
  { value: 'repeat_reminder', label: 'Repeat purchase reminder' },
  { value: 'launch_announcement', label: 'Launch announcement' },
  { value: 'customer_thanks', label: 'Thank-you message' },
];

const CONTENT_FIELDS = [
  { key: 'title', label: 'Title', kind: 'text' },
  { key: 'short_description', label: 'Short description', kind: 'text' },
  { key: 'product_description', label: 'Full product description', kind: 'text' },
  { key: 'unique_selling_points', label: 'Unique selling points', kind: 'list' },
  { key: 'customer_benefits', label: 'Customer benefits', kind: 'list' },
  { key: 'instagram_caption', label: 'Instagram caption', kind: 'text' },
  { key: 'facebook_post', label: 'Facebook post', kind: 'text' },
  { key: 'whatsapp_message', label: 'WhatsApp message', kind: 'text' },
  { key: 'hashtags', label: 'Hashtags', kind: 'list', chips: true },
  { key: 'ad_headlines', label: 'Ad headlines', kind: 'list' },
  { key: 'call_to_action', label: 'Call to action', kind: 'text' },
];

const CANVAS_SIZE = {
  instagram_square: [1080, 1080],
  facebook_post: [1200, 630],
  instagram_story: [1080, 1920],
  whatsapp_status: [1080, 1920],
};

const TABS = [
  { id: 'sell', label: 'Selling assistant' },
  { id: 'poster', label: 'Poster studio' },
  { id: 'share', label: 'Share messages' },
  { id: 'saved', label: 'Saved content' },
];

async function copyToClipboard(text, toast) {
  if (!text || !String(text).trim()) {
    toast.warning('Nothing to copy yet');
    return;
  }
  try {
    await navigator.clipboard.writeText(String(text));
    toast.success('Copied to clipboard');
  } catch {
    toast.error('Copy failed — your browser blocked clipboard access');
  }
}

/* ---------------------------------------------------------- content field card */
function ContentFieldCard({ field, value, onChange }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const isList = field.kind === 'list';
  const text = isList
    ? (Array.isArray(value) ? value.join('\n') : '')
    : String(value ?? '');

  const handleCopy = () => copyToClipboard(text, toast);

  const handleSave = () => {
    if (isList) {
      onChange(draft.split('\n').map((s) => s.trim()).filter(Boolean));
    } else {
      onChange(draft);
    }
    setEditing(false);
    toast.success('Edit applied — press “Save content” to store it');
  };

  return (
    <section className="card">
      <div className="card__header">
        <h3 className="card__title">{field.label}</h3>
        <div className="flex-center gap-1">
          <button type="button" className="btn btn--ghost btn--sm" onClick={handleCopy}>
            Copy
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              if (editing) handleSave();
              else {
                setDraft(text);
                setEditing(true);
              }
            }}
          >
            {editing ? 'Apply edit' : 'Edit'}
          </button>
        </div>
      </div>

      {editing ? (
        <>
          <textarea
            className="textarea"
            rows={isList ? 4 : 5}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={isList ? 'One item per line' : 'Edit the text'}
          />
          <div className="flex gap-1 mt-1">
            <button type="button" className="btn btn--primary btn--sm" onClick={handleSave}>
              Apply
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : field.chips ? (
        <div className="flex gap-1 wrap">
          {(Array.isArray(value) && value.length ? value : []).map((h, i) => (
            <span key={`${h}-${i}`} className="badge badge--green">{h}</span>
          ))}
          {(!Array.isArray(value) || value.length === 0) && (
            <span className="muted small">Nothing yet.</span>
          )}
        </div>
      ) : isList ? (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {(Array.isArray(value) && value.length ? value : []).map((item, i) => (
            <li key={i} className="small">{item}</li>
          ))}
          {(!Array.isArray(value) || value.length === 0) && (
            <li className="small muted">Nothing yet.</li>
          )}
        </ul>
      ) : (
        <p className="small mb-0" style={{ whiteSpace: 'pre-wrap' }}>
          {text || <span className="muted">Nothing yet.</span>}
        </p>
      )}
    </section>
  );
}

/* ---------------------------------------------------------- poster preview */
function posterBackground(style) {
  switch (style) {
    case 'green':
      return 'linear-gradient(160deg, #175c39, #37a266)';
    case 'warm':
      return '#f6e7cf';
    case 'festive':
      return 'linear-gradient(135deg, #ff8c42, #ffd166)';
    case 'minimal':
      return '#ffffff';
    case 'cream':
    default:
      return '#fdfaf3';
  }
}

function PosterPreview({ concept, template, photoUrl }) {
  const style = concept.background_style || 'cream';
  const light = style === 'green';
  const ink = light ? '#ffffff' : '#16211b';
  const sub = light ? 'rgba(255,255,255,0.85)' : '#5c6b63';
  const accent = concept.accent_color || '#2a8551';
  const story = template === 'instagram_story' || template === 'whatsapp_status';
  const layout = concept.layout || 'image_center';
  const row = layout === 'image_left' || layout === 'image_right';

  const photo = (
    <div
      style={{
        flex: row ? '0 0 42%' : '0 0 auto',
        height: row ? 'auto' : story ? 240 : 170,
        minHeight: row ? 160 : undefined,
        borderRadius: 14,
        border: `2px dashed ${light ? 'rgba(255,255,255,0.55)' : 'rgba(22,33,27,0.18)'}`,
        background: light ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt="Your product"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      ) : (
        <span className="small" style={{ color: sub, textAlign: 'center', padding: 12 }}>
          Your product photo
        </span>
      )}
    </div>
  );

  const head = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {concept.badge && (
        <span
          style={{
            alignSelf: 'flex-start',
            background: accent,
            color: '#fff',
            padding: '4px 14px',
            borderRadius: 999,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.03em',
          }}
        >
          {concept.badge}
        </span>
      )}
      <h3 style={{ margin: 0, color: ink, fontSize: story ? 30 : 26, lineHeight: 1.15 }}>
        {concept.headline}
      </h3>
      {concept.subheadline && (
        <p style={{ margin: 0, color: sub, fontSize: 15 }}>{concept.subheadline}</p>
      )}
    </div>
  );

  const rest = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {concept.offer && (
        <strong style={{ color: accent, fontSize: 17 }}>{concept.offer}</strong>
      )}
      <span
        style={{
          alignSelf: 'flex-start',
          background: accent,
          color: '#fff',
          padding: '10px 22px',
          borderRadius: 10,
          fontWeight: 700,
          fontSize: 15,
        }}
      >
        {concept.cta}
      </span>
    </div>
  );

  const textCol = (
    <div
      style={{
        flex: '1 1 auto',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        justifyContent: 'center',
      }}
    >
      {head}
      {rest}
    </div>
  );

  let body;
  if (row) {
    body = layout === 'image_right' ? <>{textCol}{photo}</> : <>{photo}{textCol}</>;
  } else if (layout === 'image_top') {
    body = <>{photo}{textCol}</>;
  } else {
    body = (
      <div style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {head}
        {photo}
        {rest}
      </div>
    );
  }

  return (
    <div
      style={{
        aspectRatio: story ? '9 / 16' : template === 'facebook_post' ? '1200 / 630' : '1 / 1',
        maxHeight: 560,
        width: '100%',
        background: posterBackground(style),
        border: '1px solid var(--cream-300)',
        borderRadius: 16,
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div
        style={{
          flex: '1 1 auto',
          minHeight: 0,
          display: 'flex',
          flexDirection: row ? 'row' : 'column',
          gap: 14,
        }}
      >
        {body}
      </div>
      <div
        style={{
          borderTop: `1px solid ${light ? 'rgba(255,255,255,0.25)' : 'rgba(22,33,27,0.12)'}`,
          paddingTop: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        <div className="tiny" style={{ color: sub }}>
          {(concept.hashtags || []).join(' ')}
        </div>
        <div className="tiny" style={{ color: sub }}>{concept.footer}</div>
      </div>
    </div>
  );
}

/* ============================================================ page */
export default function MarketingStudio() {
  const { activeBusiness, backendStatus } = useAuth();
  const toast = useToast();
  const bid = activeBusiness?.id;
  const aiReady = Boolean(backendStatus?.gemini_configured);

  const [tab, setTab] = useState('sell');

  const { data: products, loading: productsLoading } = useApi(
    bid ? '/products' : null,
    { business_id: bid, per_page: 100 },
    { enabled: Boolean(bid) }
  );

  const {
    data: saved,
    loading: savedLoading,
    error: savedError,
    refetch: refetchSaved,
  } = useApi(bid ? '/marketing/saved' : null, { business_id: bid }, { enabled: Boolean(bid) });

  /* ---------------------------------------------------- selling assistant */
  const [sell, setSell] = useState({
    product_id: '',
    product_name: '',
    product_details: '',
    tone: 'friendly',
    language: 'English',
  });
  const [gen, setGen] = useState(null);
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState(null);
  const [dirty, setDirty] = useState(false);

  const onPickProduct = (e) => {
    const id = e.target.value;
    const p = (products || []).find((x) => x.id === id);
    setSell((s) => ({
      ...s,
      product_id: id,
      product_name: id && p ? p.name : s.product_name,
      product_details:
        id && p ? (p.short_description || p.description || '') : s.product_details,
    }));
  };

  const runGenerate = async () => {
    if (!sell.product_name.trim()) {
      toast.error('Enter or select a product name first');
      return;
    }
    setGenBusy(true);
    setGenError(null);
    try {
      const res = await api.post('/marketing/generate', {
        business_id: bid,
        product_name: sell.product_name.trim(),
        product_details: sell.product_details || undefined,
        tone: sell.tone,
        language: sell.language,
        product_id: sell.product_id || undefined,
      });
      setGen(res);
      setDirty(false);
      if (res?.flagged_claims_removed > 0) {
        toast.info(`${res.flagged_claims_removed} risky claim(s) were removed from the draft`);
      }
    } catch (err) {
      setGenError(err);
      toast.fromError(err, 'Could not generate content');
    } finally {
      setGenBusy(false);
    }
  };

  const setField = (key, value) => {
    setGen((g) => ({ ...g, content: { ...g.content, [key]: value } }));
    setDirty(true);
  };

  const saveContent = async () => {
    if (!gen?.content) return;
    try {
      await api.post('/marketing/save', {
        business_id: bid,
        product_id: sell.product_id || undefined,
        content_type: 'full',
        tone: gen.tone || sell.tone,
        title: gen.content.title || sell.product_name || 'Untitled',
        content: gen.content,
        source: dirty ? 'edited' : 'ai',
        is_approved: false,
      });
      toast.success('Content saved to your library');
      refetchSaved();
    } catch (err) {
      toast.fromError(err, 'Could not save this content');
    }
  };

  /* ---------------------------------------------------------- poster studio */
  const [posterForm, setPosterForm] = useState({
    product_name: '',
    product_details: '',
    campaign_type: 'social_post',
    tone: 'friendly',
    template: 'instagram_square',
  });
  const [poster, setPoster] = useState(null);
  const [posterBusy, setPosterBusy] = useState(false);
  const [posterError, setPosterError] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const photoUrlRef = useRef(null);

  useEffect(
    () => () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    },
    []
  );

  const onPhoto = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    const url = URL.createObjectURL(file);
    photoUrlRef.current = url;
    setPhotoUrl(url);
  };

  const runPoster = async () => {
    if (!posterForm.product_name.trim()) {
      toast.error('Enter a product name first');
      return;
    }
    setPosterBusy(true);
    setPosterError(null);
    try {
      const res = await api.post('/marketing/poster', {
        business_id: bid,
        product_name: posterForm.product_name.trim(),
        product_details: posterForm.product_details || undefined,
        campaign_type: posterForm.campaign_type,
        tone: posterForm.tone,
        template: posterForm.template,
      });
      setPoster(res);
      if (res?.flagged_claims_removed > 0) {
        toast.info(`${res.flagged_claims_removed} risky claim(s) were removed from the concept`);
      }
    } catch (err) {
      setPosterError(err);
      toast.fromError(err, 'Could not generate the poster concept');
    } finally {
      setPosterBusy(false);
    }
  };

  /* Canvas export: draws background + the owner's real photo + copy, then PNG. */
  const downloadPoster = async () => {
    if (!poster?.concept) return;
    try {
      const c = poster.concept;
      const size = CANVAS_SIZE[poster.template] || [1080, 1080];
      const W = size[0];
      const H = size[1];
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const st = c.background_style || 'cream';
      if (st === 'green') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#175c39');
        g.addColorStop(1, '#37a266');
        ctx.fillStyle = g;
      } else if (st === 'festive') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#ff8c42');
        g.addColorStop(1, '#ffd166');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = st === 'warm' ? '#f6e7cf' : st === 'minimal' ? '#ffffff' : '#fdfaf3';
      }
      ctx.fillRect(0, 0, W, H);

      const light = st === 'green';
      const ink = light ? '#ffffff' : '#16211b';
      const subCol = light ? 'rgba(255,255,255,0.85)' : '#5c6b63';
      const accent = c.accent_color || '#2a8551';
      const pad = Math.round(W * 0.06);
      const font = 'Inter, system-ui, sans-serif';

      const roundRect = (x, y, w, h, r) => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
        else ctx.rect(x, y, w, h);
      };

      const wrap = (text, x, y, maxW, lineH) => {
        ctx.textAlign = 'left';
        const words = String(text || '').split(/\s+/).filter(Boolean);
        let line = '';
        words.forEach((w) => {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > maxW && line) {
            ctx.fillText(line, x, y);
            y += lineH;
            line = w;
          } else {
            line = test;
          }
        });
        if (line) {
          ctx.fillText(line, x, y);
          y += lineH;
        }
        return y;
      };

      let img = null;
      if (photoUrl) {
        img = new Image();
        img.src = photoUrl;
        try {
          await img.decode();
        } catch {
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
        }
      }

      const drawPhoto = (x, y, w, h) => {
        ctx.save();
        roundRect(x, y, w, h, 20);
        ctx.clip();
        if (img && img.width) {
          const ir = img.width / img.height;
          const br = w / h;
          let sw;
          let sh;
          let sx;
          let sy;
          if (ir > br) {
            sh = img.height;
            sw = sh * br;
            sx = (img.width - sw) / 2;
            sy = 0;
          } else {
            sw = img.width;
            sh = sw / br;
            sx = 0;
            sy = (img.height - sh) / 2;
          }
          ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
        } else {
          ctx.fillStyle = light ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.8)';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = subCol;
          ctx.textAlign = 'center';
          ctx.font = `600 ${Math.round(W * 0.03)}px ${font}`;
          ctx.fillText('Your product photo', x + w / 2, y + h / 2);
          ctx.textAlign = 'left';
        }
        ctx.restore();
      };

      const drawBadge = (x, y, maxW) => {
        if (!c.badge) return y;
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(W * 0.026)}px ${font}`;
        const bw = Math.min(maxW, ctx.measureText(c.badge).width + 44);
        const bh = Math.round(W * 0.05);
        ctx.fillStyle = accent;
        roundRect(x, y, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(c.badge, x + 22, y + bh * 0.68);
        return y + bh + Math.round(W * 0.025);
      };

      const drawCta = (x, y, maxW) => {
        if (!c.cta) return y;
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(W * 0.032)}px ${font}`;
        const bw = Math.min(maxW, ctx.measureText(c.cta).width + 64);
        const bh = Math.round(W * 0.075);
        ctx.fillStyle = accent;
        roundRect(x, y, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(c.cta, x + 32, y + bh * 0.66);
        return y + bh + Math.round(W * 0.03);
      };

      const layout = c.layout || 'image_center';
      const textW = W - pad * 2;
      const imgH = Math.round(H * (H > W ? 0.3 : 0.34));

      if (layout === 'image_left' || layout === 'image_right') {
        const colW = Math.round((W - pad * 2 - 40) * 0.45);
        const imgX = layout === 'image_left' ? pad : W - pad - colW;
        const tx = layout === 'image_left' ? pad + colW + 40 : pad;
        drawPhoto(imgX, pad, colW, H - pad * 2);
        let y = pad;
        y = drawBadge(tx, y, colW);
        ctx.font = `700 ${Math.round(W * 0.045)}px ${font}`;
        ctx.fillStyle = ink;
        y = wrap(c.headline, tx, y + Math.round(W * 0.05), colW, Math.round(W * 0.055));
        ctx.font = `400 ${Math.round(W * 0.026)}px ${font}`;
        ctx.fillStyle = subCol;
        if (c.subheadline) y = wrap(c.subheadline, tx, y + 6, colW, Math.round(W * 0.036));
        if (c.offer) {
          ctx.font = `700 ${Math.round(W * 0.03)}px ${font}`;
          ctx.fillStyle = accent;
          y = wrap(c.offer, tx, y + 14, colW, Math.round(W * 0.04));
        }
        y = drawCta(tx, y + 20, colW);
        ctx.font = `400 ${Math.round(W * 0.02)}px ${font}`;
        ctx.fillStyle = subCol;
        ctx.textAlign = 'left';
        if (c.footer) ctx.fillText(c.footer, tx, H - pad);
      } else if (layout === 'image_center') {
        let y = pad;
        y = drawBadge(pad, y, textW);
        ctx.font = `700 ${Math.round(W * 0.055)}px ${font}`;
        ctx.fillStyle = ink;
        y = wrap(c.headline, pad, y + Math.round(W * 0.06), textW, Math.round(W * 0.065));
        drawPhoto(pad, y + 10, textW, imgH);
        y = y + 10 + imgH + Math.round(W * 0.035);
        ctx.font = `400 ${Math.round(W * 0.028)}px ${font}`;
        ctx.fillStyle = subCol;
        if (c.subheadline) y = wrap(c.subheadline, pad, y, textW, Math.round(W * 0.038));
        if (c.offer) {
          ctx.font = `700 ${Math.round(W * 0.032)}px ${font}`;
          ctx.fillStyle = accent;
          y = wrap(c.offer, pad, y + 12, textW, Math.round(W * 0.042));
        }
        y = drawCta(pad, y + 16, textW);
        ctx.font = `400 ${Math.round(W * 0.02)}px ${font}`;
        ctx.fillStyle = subCol;
        ctx.textAlign = 'left';
        if (c.footer) ctx.fillText(c.footer, pad, H - pad);
      } else {
        let y = pad;
        drawPhoto(pad, y, textW, imgH);
        y = y + imgH + Math.round(W * 0.035);
        y = drawBadge(pad, y, textW);
        ctx.font = `700 ${Math.round(W * 0.05)}px ${font}`;
        ctx.fillStyle = ink;
        y = wrap(c.headline, pad, y + Math.round(W * 0.055), textW, Math.round(W * 0.06));
        ctx.font = `400 ${Math.round(W * 0.027)}px ${font}`;
        ctx.fillStyle = subCol;
        if (c.subheadline) y = wrap(c.subheadline, pad, y + 6, textW, Math.round(W * 0.037));
        if (c.offer) {
          ctx.font = `700 ${Math.round(W * 0.03)}px ${font}`;
          ctx.fillStyle = accent;
          y = wrap(c.offer, pad, y + 12, textW, Math.round(W * 0.04));
        }
        y = drawCta(pad, y + 16, textW);
        ctx.font = `400 ${Math.round(W * 0.02)}px ${font}`;
        ctx.fillStyle = subCol;
        ctx.textAlign = 'left';
        if (c.footer) ctx.fillText(c.footer, pad, H - pad);
      }

      canvas.toBlob((blob) => {
        if (!blob) {
          toast.error('Could not create the PNG in this browser');
          return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        const safe = String(c.headline || 'poster').replace(/[^\w\- ]+/g, '').trim().slice(0, 40);
        a.download = `${safe || 'poster'}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast.success('Poster downloaded as a PNG');
      }, 'image/png');
    } catch (err) {
      console.error(err);
      toast.error('Could not render the poster PNG — try again or take a screenshot');
    }
  };

  /* ------------------------------------------------------------ share messages */
  const [shareForm, setShareForm] = useState({
    share_kind: 'whatsapp_promo',
    product_name: '',
    context: '',
    tone: 'friendly',
    language: 'English',
  });
  const [shareRes, setShareRes] = useState(null);
  const [shareMsg, setShareMsg] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState(null);
  const [phone, setPhone] = useState('');

  const runShare = async () => {
    setShareBusy(true);
    setShareError(null);
    try {
      const res = await api.post('/marketing/share', {
        business_id: bid,
        share_kind: shareForm.share_kind,
        product_name: shareForm.product_name || undefined,
        context: shareForm.context || undefined,
        language: shareForm.language,
        tone: shareForm.tone,
      });
      setShareRes(res);
      setShareMsg(res?.message || '');
    } catch (err) {
      setShareError(err);
      toast.fromError(err, 'Could not write the share message');
    } finally {
      setShareBusy(false);
    }
  };

  const openWhatsApp = async () => {
    if (!phone.trim()) {
      toast.error('Enter a phone number with country code, e.g. 919876543210');
      return;
    }
    try {
      const res = await api.post('/marketing/whatsapp-link', {
        phone: phone.trim(),
        message: shareMsg,
      });
      const safeWaUrl = safeExternalUrl(res?.url);
      if (safeWaUrl) window.open(safeWaUrl, '_blank', 'noopener,noreferrer');
      else toast.error('The backend did not return a valid WhatsApp link');
    } catch (err) {
      toast.fromError(err, 'Could not build the WhatsApp link');
    }
  };

  /* -------------------------------------------------------------- saved content */
  const [expandedId, setExpandedId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  /* ------------------------------------------------------------------ guard */
  if (!bid) {
    return (
      <EmptyState
        icon="✎"
        title="Set up your business first"
        message="The marketing studio works from your business profile and product list."
        action={
          <Link to="/app/business" className="btn btn--primary">
            Create business profile
          </Link>
        }
      />
    );
  }

  const savedList = Array.isArray(saved) ? saved : [];

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h1>AI Marketing Studio</h1>
          <p>
            Write product copy, posters and share messages for {activeBusiness.name}.
            AI drafts are suggestions — you review and approve every word.
          </p>
        </div>
        <div className="page-head__actions">
          <Link to="/app/products" className="btn btn--secondary">Manage products</Link>
        </div>
      </div>

      {!aiReady && (
        <div className="alert alert--warning mb-3" role="alert">
          <div>
            <strong>AI features are paused</strong>
            Add <code>GEMINI_API_KEY</code> to your environment and restart the server
            to enable content, poster and share-message generation. The buttons that need AI are
            disabled until then; saving, viewing and deleting content still work.
          </div>
        </div>
      )}

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tab flex-center gap-1${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.id === 'sell' && <GeminiLogo size={16} />}
            {t.id === 'poster' && <InstagramLogo size={16} />}
            {t.id === 'share' && <WhatsAppLogo size={16} />}
            {t.id === 'saved' && <FacebookLogo size={16} />}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* ---------------------------------------------------- selling assistant */}
      {tab === 'sell' && (
        <>
          <section className="card mb-3">
            <div className="card__header">
              <div>
                <h2 className="card__title">Selling assistant</h2>
                <p className="card__subtitle">
                  Describe your product and get a full set of editable marketing copy.
                </p>
              </div>
            </div>

            <div className="form-row">
              <div className="field">
                <label className="field__label" htmlFor="sell-product">
                  Start from an existing product (optional)
                </label>
                <select
                  id="sell-product"
                  className="select"
                  value={sell.product_id}
                  onChange={onPickProduct}
                  disabled={productsLoading}
                >
                  <option value="">
                    {productsLoading ? 'Loading products…' : 'Type the details manually'}
                  </option>
                  {(products || []).map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="sell-name">Product name *</label>
                <input
                  id="sell-name"
                  className="input"
                  value={sell.product_name}
                  onChange={(e) => setSell({ ...sell, product_name: e.target.value })}
                  placeholder="e.g. Mango pickle 500g jar"
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="sell-tone">Tone</label>
                <select
                  id="sell-tone"
                  className="select"
                  value={sell.tone}
                  onChange={(e) => setSell({ ...sell, tone: e.target.value })}
                >
                  {TONES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="sell-lang">Language</label>
                <select
                  id="sell-lang"
                  className="select"
                  value={sell.language}
                  onChange={(e) => setSell({ ...sell, language: e.target.value })}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sell-details">Product details</label>
              <textarea
                id="sell-details"
                className="textarea"
                rows={4}
                value={sell.product_details}
                onChange={(e) => setSell({ ...sell, product_details: e.target.value })}
                placeholder="Ingredients, weight, shelf life, what makes it special, price…"
              />
              <p className="field__hint">
                The more real detail you give, the more accurate the draft. AI can make mistakes —
                check every claim before you post it.
              </p>
            </div>

            <div className="flex gap-1 wrap">
              <button
                type="button"
                className="btn btn--primary"
                onClick={runGenerate}
                disabled={genBusy || !aiReady}
              >
                {genBusy && <span className="btn__spinner" aria-hidden="true" />}
                {gen ? 'Regenerate' : 'Generate content'}
              </button>
              {gen && (
                <>
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={saveContent}
                    disabled={genBusy}
                  >
                    Save content
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => copyToClipboard(JSON.stringify(gen.content, null, 2), toast)}
                  >
                    Copy everything
                  </button>
                </>
              )}
            </div>

            {!aiReady && (
              <p className="field__hint">
                Generation is disabled until <code>GEMINI_API_KEY</code> is configured in your environment.
              </p>
            )}
          </section>

          {genError && (
            <div className="alert alert--error mb-3" role="alert">
              {genError.message}
            </div>
          )}

          {gen?.flagged_claims_removed > 0 && (
            <div className="alert alert--info mb-3" role="status">
              <div>
                <strong>{gen.flagged_claims_removed} claim(s) cleaned up</strong>
                The assistant automatically removed wording that could not be verified
                (for example guaranteed results or medical claims).
              </div>
            </div>
          )}

          {genBusy && (
            <div className="flex-center mb-3">
              <div className="spinner" aria-hidden="true" />
              <span className="muted small">Writing your content…</span>
            </div>
          )}

          {gen?.content && !genBusy && (
            <>
              <div className="grid grid--2">
                {CONTENT_FIELDS.map((f) => (
                  <ContentFieldCard
                    key={f.key}
                    field={f}
                    value={gen.content[f.key]}
                    onChange={(v) => setField(f.key, v)}
                  />
                ))}
              </div>
              <div className="flex-between mt-3">
                <span className="tiny muted">
                  Generated by {gen.generated_by || 'AI'} · tone: {gen.tone || sell.tone} ·{' '}
                  {gen.language || sell.language} · estimates and suggestions only, never
                  guaranteed results.
                </span>
                <button type="button" className="btn btn--primary" onClick={saveContent}>
                  Save content
                </button>
              </div>
            </>
          )}

          {!gen && !genBusy && (
            <p className="muted small">
              Your generated content will appear here, field by field, each with its own Copy
              and Edit button.
            </p>
          )}
        </>
      )}

      {/* --------------------------------------------------------- poster studio */}
      {tab === 'poster' && (
        <>
          <div className="grid grid--2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Poster studio</h2>
                  <p className="card__subtitle">
                    Get a poster concept, then drop in your own product photo.
                  </p>
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="post-name">Product name *</label>
                  <input
                    id="post-name"
                    className="input"
                    value={posterForm.product_name}
                    onChange={(e) => setPosterForm({ ...posterForm, product_name: e.target.value })}
                    placeholder="e.g. Diwali sweet hamper"
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="post-campaign">Campaign type</label>
                  <select
                    id="post-campaign"
                    className="select"
                    value={posterForm.campaign_type}
                    onChange={(e) => setPosterForm({ ...posterForm, campaign_type: e.target.value })}
                  >
                    {CAMPAIGN_TYPES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="post-tone">Tone</label>
                  <select
                    id="post-tone"
                    className="select"
                    value={posterForm.tone}
                    onChange={(e) => setPosterForm({ ...posterForm, tone: e.target.value })}
                  >
                    {TONES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="post-template">Template</label>
                  <select
                    id="post-template"
                    className="select"
                    value={posterForm.template}
                    onChange={(e) => setPosterForm({ ...posterForm, template: e.target.value })}
                  >
                    {TEMPLATES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="post-details">Product details</label>
                <textarea
                  id="post-details"
                  className="textarea"
                  rows={3}
                  value={posterForm.product_details}
                  onChange={(e) => setPosterForm({ ...posterForm, product_details: e.target.value })}
                  placeholder="What it is, price, offer, ingredients…"
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="post-photo">
                  Your product photo (used in the poster)
                </label>
                <input
                  id="post-photo"
                  className="input"
                  type="file"
                  accept="image/*"
                  onChange={onPhoto}
                />
                <p className="field__hint">
                  The preview and the PNG download use your real photo. No AI-generated product
                  image is ever shown.
                </p>
              </div>

              <div className="flex gap-1 wrap">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={runPoster}
                  disabled={posterBusy || !aiReady}
                >
                  {posterBusy && <span className="btn__spinner" aria-hidden="true" />}
                  {poster ? 'Regenerate concept' : 'Generate poster concept'}
                </button>
                {poster && (
                  <button type="button" className="btn btn--secondary" onClick={downloadPoster}>
                    Download PNG
                  </button>
                )}
              </div>

              {!aiReady && (
                <p className="field__hint">
                  Poster generation is disabled until <code>GEMINI_API_KEY</code> is configured in your environment.
                </p>
              )}

              {posterError && (
                <div className="alert alert--error mt-2" role="alert">
                  {posterError.message}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Live preview</h2>
                  <p className="card__subtitle">
                    {poster
                      ? `${TEMPLATES.find((t) => t.value === poster.template)?.label || poster.template} · ${poster.campaign_type}`
                      : 'Generate a concept to see the layout'}
                  </p>
                </div>
              </div>

              {posterBusy && (
                <div className="skeleton" style={{ height: 320, borderRadius: 14 }} />
              )}

              {!posterBusy && poster?.concept && (
                <>
                  <PosterPreview
                    concept={poster.concept}
                    template={poster.template}
                    photoUrl={photoUrl}
                  />
                  <div className="mt-2">
                    <div className="tiny muted mb-1">Copy in this concept</div>
                    <div className="small"><strong>Headline:</strong> {poster.concept.headline}</div>
                    {poster.concept.subheadline && (
                      <div className="small"><strong>Subheadline:</strong> {poster.concept.subheadline}</div>
                    )}
                    {poster.concept.offer && (
                      <div className="small"><strong>Offer:</strong> {poster.concept.offer}</div>
                    )}
                    <div className="small"><strong>CTA:</strong> {poster.concept.cta}</div>
                    {poster.concept.footer && (
                      <div className="small"><strong>Footer:</strong> {poster.concept.footer}</div>
                    )}
                  </div>
                  {poster.concept.image_note && (
                    <div className="alert alert--info mt-2" role="note">
                      <div>{poster.concept.image_note}</div>
                    </div>
                  )}
                  <p className="tiny muted mt-2 mb-0">
                    “Download PNG” renders this layout (background, your photo and the copy) on a
                    canvas at full resolution. Nothing here is a guaranteed result — always check
                    offers and claims before publishing.
                  </p>
                </>
              )}

              {!posterBusy && !poster && (
                <p className="muted small mb-0">
                  The poster preview appears here once you generate a concept. Add a photo to see
                  your real product in the layout.
                </p>
              )}
            </section>
          </div>
        </>
      )}

      {/* --------------------------------------------------------- share messages */}
      {tab === 'share' && (
        <>
          <div className="grid grid--2">
            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Share messages</h2>
                  <p className="card__subtitle">
                    Ready-to-send WhatsApp and social messages, written for your product.
                  </p>
                </div>
              </div>

              <div className="form-row">
                <div className="field">
                  <label className="field__label" htmlFor="sh-kind">Message type</label>
                  <select
                    id="sh-kind"
                    className="select"
                    value={shareForm.share_kind}
                    onChange={(e) => setShareForm({ ...shareForm, share_kind: e.target.value })}
                  >
                    {SHARE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>{k.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="sh-product">Product name</label>
                  <input
                    id="sh-product"
                    className="input"
                    value={shareForm.product_name}
                    onChange={(e) => setShareForm({ ...shareForm, product_name: e.target.value })}
                    placeholder="e.g. Amla murabba"
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="sh-tone">Tone</label>
                  <select
                    id="sh-tone"
                    className="select"
                    value={shareForm.tone}
                    onChange={(e) => setShareForm({ ...shareForm, tone: e.target.value })}
                  >
                    {TONES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="sh-lang">Language</label>
                  <select
                    id="sh-lang"
                    className="select"
                    value={shareForm.language}
                    onChange={(e) => setShareForm({ ...shareForm, language: e.target.value })}
                  >
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field__label" htmlFor="sh-context">Context (optional)</label>
                <textarea
                  id="sh-context"
                  className="textarea"
                  rows={3}
                  value={shareForm.context}
                  onChange={(e) => setShareForm({ ...shareForm, context: e.target.value })}
                  placeholder="e.g. New batch just made, 10% off for repeat customers this week"
                />
              </div>

              <button
                type="button"
                className="btn btn--primary"
                onClick={runShare}
                disabled={shareBusy || !aiReady}
              >
                {shareBusy && <span className="btn__spinner" aria-hidden="true" />}
                Write message
              </button>

              {!aiReady && (
                <p className="field__hint">
                  Message writing is disabled until <code>GEMINI_API_KEY</code> is configured in your environment.
                </p>
              )}

              {shareError && (
                <div className="alert alert--error mt-2" role="alert">
                  {shareError.message}
                </div>
              )}
            </section>

            <section className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Your message</h2>
                  <p className="card__subtitle">
                    Edit it freely, then copy or open it in WhatsApp.
                  </p>
                </div>
                {shareRes && (
                  <span className="badge badge--blue">{shareRes.share_kind}</span>
                )}
              </div>

              {shareBusy && <div className="skeleton" style={{ height: 140 }} />}

              {!shareBusy && shareRes && (
                <>
                  <div className="field">
                    <label className="field__label" htmlFor="sh-msg">Message</label>
                    <textarea
                      id="sh-msg"
                      className="textarea"
                      rows={6}
                      value={shareMsg}
                      onChange={(e) => setShareMsg(e.target.value)}
                    />
                  </div>

                  <div className="flex gap-1 wrap">
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => copyToClipboard(shareMsg, toast)}
                    >
                      Copy message
                    </button>
                  </div>

                  <div className="divider" />

                  {shareRes.cta_line && (
                    <div className="small mb-1">
                      <strong>Suggested CTA line:</strong> {shareRes.cta_line}
                    </div>
                  )}
                  {shareRes.suggested_time && (
                    <div className="small mb-1">
                      <strong>Best time to send:</strong> {shareRes.suggested_time}
                    </div>
                  )}
                  <div className="tiny muted mb-2">
                    Written by {shareRes.generated_by || 'AI'} — review before sending; no results
                    are guaranteed.
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="sh-phone">
                      WhatsApp number (with country code)
                    </label>
                    <input
                      id="sh-phone"
                      className="input"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="919876543210"
                      inputMode="tel"
                    />
                    <p className="field__hint">
                      Digits only, including country code. Opens wa.me in a new tab.
                    </p>
                  </div>

                  <button type="button" className="btn btn--primary" onClick={openWhatsApp}>
                    <WhatsAppLogo size={18} />
                    <span>Open WhatsApp</span>
                  </button>
                </>
              )}

              {!shareBusy && !shareRes && (
                <p className="muted small mb-0">
                  Pick a message type and press “Write message” to get a draft you can edit, copy
                  or send.
                </p>
              )}
            </section>
          </div>
        </>
      )}

      {/* ----------------------------------------------------------- saved content */}
      {tab === 'saved' && (
        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Saved content</h2>
              <p className="card__subtitle">
                Everything you saved from the selling assistant, newest first.
              </p>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => refetchSaved()}>
              Refresh
            </button>
          </div>

          {savedLoading && (
            <div className="grid" style={{ gap: '0.6rem' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton" style={{ height: 64 }} />
              ))}
            </div>
          )}

          {savedError && (
            <div className="alert alert--error" role="alert">
              {savedError.message}
            </div>
          )}

          {!savedLoading && !savedError && savedList.length === 0 && (
            <p className="muted small mb-0">
              Nothing saved yet. Generate content in the Selling assistant tab and press
              “Save content”.
            </p>
          )}

          {!savedLoading &&
            savedList.map((item) => {
              const open = expandedId === item.id;
              const content = item.content && typeof item.content === 'object' ? item.content : null;
              return (
                <div
                  key={item.id}
                  style={{
                    border: '1px solid var(--cream-300)',
                    borderRadius: 12,
                    padding: '0.85rem 1rem',
                    marginBottom: '0.75rem',
                  }}
                >
                  <div className="flex-between">
                    <div style={{ minWidth: 0 }}>
                      <div className="flex-center gap-1 wrap">
                        <strong className="small">{item.title || 'Untitled'}</strong>
                        <span className="badge badge--blue">{item.content_type}</span>
                        {item.tone && <span className="badge badge--grey">{item.tone}</span>}
                        <span className={`badge ${item.is_approved ? 'badge--green' : 'badge--amber'}`}>
                          {item.is_approved ? 'Approved' : 'Draft'}
                        </span>
                        <span className="badge badge--grey">{item.source}</span>
                      </div>
                      <div className="tiny muted">
                        {item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : ''}
                        {item.product_id ? ' · linked to a product' : ''}
                      </div>
                    </div>
                    <div className="flex-center gap-1">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => setExpandedId(open ? null : item.id)}
                      >
                        {open ? 'Hide' : 'View'}
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => copyToClipboard(JSON.stringify(item.content, null, 2), toast)}
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger btn--sm"
                        onClick={() => setDeleteTarget(item)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {open && (
                    <div className="mt-2">
                      {content ? (
                        <div className="grid" style={{ gap: '0.55rem' }}>
                          {Object.entries(content).map(([k, v]) => (
                            <div key={k}>
                              <div
                                className="tiny muted"
                                style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}
                              >
                                {k.replace(/_/g, ' ')}
                              </div>
                              <div className="small" style={{ whiteSpace: 'pre-wrap' }}>
                                {Array.isArray(v) ? v.join(', ') : String(v ?? '')}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="small mb-0" style={{ whiteSpace: 'pre-wrap' }}>
                          {String(item.content ?? '')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved content?"
        message={`“${deleteTarget?.title || 'Untitled'}” will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          try {
            await api.del(`/marketing/saved/${deleteTarget.id}`);
            toast.success('Content deleted');
            setDeleteTarget(null);
            setExpandedId(null);
            refetchSaved();
          } catch (err) {
            toast.fromError(err, 'Could not delete this content');
            throw err;
          }
        }}
      />
    </>
  );
}
