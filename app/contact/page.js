'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/contexts/LanguageContext';
import '../projects/stage.css';
import { upper } from '@/lib/text';

export default function ContactPage() {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t('contact.form.error'));
      }

      setSubmitted(true);
      setFormData({ name: '', email: '', subject: '', message: '' });

      // Reset success message after 5 seconds
      setTimeout(() => {
        setSubmitted(false);
      }, 5000);
    } catch (err) {
      setError(err.message || t('contact.form.error'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sfa">
      <div className="inner-wide">
        {/* Header */}
        <h1>{t('contact.title')}<span>.</span></h1>
        <p className="hint">{t('contact.subtitle')}</p>

        <div className="cols">
          {/* Contact Form */}
          <div>
            {submitted && <div className="alert-ok">{t('contact.form.success')}</div>}
            {error && <div className="alert-err">{error}</div>}

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="name" className="flabel">{upper(t('contact.form.name'))} *</label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={t('contact.form.namePlaceholder')}
                />
              </div>

              <div className="field">
                <label htmlFor="email" className="flabel">{upper(t('contact.form.email'))} *</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder={t('contact.form.emailPlaceholder')}
                />
              </div>

              <div className="field">
                <label htmlFor="subject" className="flabel">{upper(t('contact.form.subject'))} *</label>
                <input
                  id="subject"
                  name="subject"
                  type="text"
                  required
                  value={formData.subject}
                  onChange={handleChange}
                  placeholder={t('contact.form.subjectPlaceholder')}
                />
              </div>

              <div className="field">
                <label htmlFor="message" className="flabel">{upper(t('contact.form.message'))} *</label>
                <textarea
                  id="message"
                  name="message"
                  rows="6"
                  required
                  value={formData.message}
                  onChange={handleChange}
                  placeholder={t('contact.form.messagePlaceholder')}
                />
              </div>

              <button type="submit" disabled={loading} className="btn-main">
                {loading ? t('contact.form.sending') : t('contact.form.send')}
              </button>
            </form>
          </div>

          {/* Contact Info */}
          <aside>
            <div className="info-item">
              <p className="flabel">{upper(t('contact.info.email'))}</p>
              <p><a href="mailto:factanonverba2002@gmail.com">factanonverba2002@gmail.com</a></p>
            </div>

            <div className="info-item">
              <p className="flabel">{upper(t('contact.info.community'))}</p>
              <p>{t('contact.info.communityText')}</p>
            </div>

            <div className="info-item">
              <p className="flabel">{upper(t('contact.info.support'))}</p>
              <p>{t('contact.info.supportText')}</p>
            </div>

            {/* Quick Links */}
            <div className="info-item" style={{ marginTop: '36px' }}>
              <p className="flabel">{upper(t('contact.quickLinks.title'))}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start', marginTop: '12px' }}>
                <Link href="/projects" className="pill-link">{t('contact.quickLinks.browseProjects')}</Link>
                <Link href="/toolkits" className="pill-link">{t('contact.quickLinks.discoverToolkits')}</Link>
                <Link href="/news" className="pill-link">{t('contact.quickLinks.latestNews')}</Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
