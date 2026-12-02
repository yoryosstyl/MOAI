'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { formatPhoneNumber } from '@/utils/phoneUtils';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { loadImage } from '@/lib/imageStore';
import { upper } from '@/lib/text';
import '../projects/stage.css';

export default function ProfilePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, userProfile } = useAuth();
  const { t } = useTranslation();
  const [viewedProfile, setViewedProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [returnToProjectId, setReturnToProjectId] = useState(null);
  const [fullAvatar, setFullAvatar] = useState('');

  const viewedUid = searchParams.get('uid');
  const isViewingOtherProfile = viewedUid && (!user || viewedUid !== user.uid);
  const isOwnProfile = !viewedUid || viewedUid === user?.uid;
  const displayProfile = isOwnProfile ? userProfile : viewedProfile;

  useEffect(() => {
    // Check if we should show a back to project button
    const projectId = sessionStorage.getItem('returnToProject');
    if (projectId) {
      setReturnToProjectId(projectId);
    }
  }, []);

  useEffect(() => {
    const fetchViewedProfile = async () => {
      if (viewedUid && viewedUid !== user?.uid) {
        setLoading(true);
        try {
          const userDoc = await getDoc(doc(db, 'users', viewedUid));
          if (userDoc.exists()) {
            setViewedProfile({ uid: userDoc.id, ...userDoc.data() });
          }
        } catch (error) {
          console.error('Error fetching profile:', error);
        }
        setLoading(false);
      }
    };

    fetchViewedProfile();
  }, [viewedUid, user]);

  // Show inline thumbnail right away; upgrade to the full avatar once it loads.
  useEffect(() => {
    if (!displayProfile) {
      setFullAvatar('');
      return;
    }
    setFullAvatar(displayProfile.avatarThumbnail || displayProfile.avatarUrl || '');
    if (displayProfile.avatarId) {
      loadImage(displayProfile.avatarId).then((full) => {
        if (full) setFullAvatar(full);
      });
    }
  }, [displayProfile]);

  const handleBackToProject = () => {
    if (returnToProjectId) {
      sessionStorage.removeItem('returnToProject');
      router.push(`/projects/${returnToProjectId}`);
    }
  };

  const hasPhone = displayProfile?.telephone?.number;
  const hasLocation = displayProfile?.location?.address;
  const hasWebsite = displayProfile?.website;
  const hasSocialMedia = displayProfile?.socialMedia?.linkedin ||
                         displayProfile?.socialMedia?.instagram ||
                         displayProfile?.socialMedia?.facebook;

  // Show email only if it's own profile or if email is public
  const showEmail = isOwnProfile || displayProfile?.privacy?.emailPublic;
  // Show phone only if it's own profile or if phone is public
  const showPhone = isOwnProfile || displayProfile?.privacy?.telephonePublic;
  // Show location only if it's own profile or if location is public
  const showLocation = isOwnProfile || displayProfile?.privacy?.locationPublic;
  // Show website only if it's own profile or if website is public
  const showWebsite = isOwnProfile || displayProfile?.privacy?.websitePublic;

  if (loading) {
    const loadingContent = (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4" style={{ color: 'var(--stage-muted)' }}>{t('profile.loading')}</p>
        </div>
      </div>
    );

    return isViewingOtherProfile ? loadingContent : <ProtectedRoute>{loadingContent}</ProtectedRoute>;
  }

  const interests = displayProfile?.interests || [];
  const competencies = displayProfile?.competencies || [];
  const socials = [
    ['LinkedIn', displayProfile?.socialMedia?.linkedin],
    ['Instagram', displayProfile?.socialMedia?.instagram],
    ['Facebook', displayProfile?.socialMedia?.facebook],
  ].filter(([, url]) => url);
  const privacyRows = [
    [t('profile.emailVisibility'), displayProfile?.privacy?.emailPublic],
    [t('profile.telephoneVisibility'), displayProfile?.privacy?.telephonePublic],
    [t('profile.locationVisibility'), displayProfile?.privacy?.locationPublic],
  ];

  const profileContent = (
    <div className="sfd">
      {/* Top bar */}
      <div className="bar">
        {returnToProjectId && (
          <button onClick={handleBackToProject} className="back" style={{ font: 'inherit', cursor: 'pointer' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            {t('profile.backToProject')}
          </button>
        )}
        <span className="cat">{upper(t('nav.profile'))}</span>
      </div>

      {/* Header: avatar beside the name */}
      <div className="title-block no-hero tk-head">
        {fullAvatar ? (
          <img className="pf-avatar" src={fullAvatar} alt="Avatar" />
        ) : (
          <span className="pf-avatar-fb">{displayProfile?.displayName?.charAt(0).toUpperCase() || 'U'}</span>
        )}
        <div className="tk-main">
          <h1>{displayProfile?.displayName || t('profile.artist')}<span>.</span></h1>
          <p className="bio">
            {displayProfile?.bio || (isOwnProfile ? t('profile.noBioOwn') : t('profile.noBioOther'))}
          </p>
          {isOwnProfile && (
            <div className="byline" style={{ marginTop: '18px' }}>
              <Link href="/profile/edit" className="visit">{t('profile.editProfile')}</Link>
            </div>
          )}
        </div>
      </div>

      <div className="body">
        <div className="desc">
          {/* Interests & Competencies */}
          {(interests.length > 0 || competencies.length > 0) && (
            <>
              {interests.length > 0 && (
                <>
                  <p className="label">{upper(t('profile.interests'))}</p>
                  <div className="tags tb">{interests.map((x, i) => <span key={i}>{x}</span>)}</div>
                </>
              )}
              {competencies.length > 0 && (
                <>
                  <p className="label">{upper(t('profile.competencies'))}</p>
                  <div className="tags green tb">{competencies.map((x, i) => <span key={i}>{x}</span>)}</div>
                </>
              )}
            </>
          )}

          {/* Social Media */}
          {socials.length > 0 && (
            <>
              <p className="label">{upper(t('profile.socialMedia'))}</p>
              <div className="links tb">
                {socials.map(([name, url]) => (
                  <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name}</a>
                ))}
              </div>
            </>
          )}

          {!isOwnProfile && interests.length === 0 && competencies.length === 0 && socials.length === 0 && (
            <p style={{ color: 'var(--stage-muted)' }}>{t('profile.noContactInfo')}</p>
          )}
        </div>

        <aside>
          {/* Contact Information */}
          <div className="meta">
            <p className="label">{upper(t('profile.contactInformation'))}</p>
            <dl>
              {showEmail && (
                <div><dt>{upper(t('profile.email'))}</dt><dd>{displayProfile?.email || t('profile.notProvided')}</dd></div>
              )}
              {showPhone && hasPhone && (
                <div><dt>{upper(t('profile.telephone'))}</dt><dd>{formatPhoneNumber(displayProfile.telephone.countryCode, displayProfile.telephone.number)}</dd></div>
              )}
              {showLocation && hasLocation && (
                <div><dt>{upper(t('profile.location'))}</dt><dd>{displayProfile.location.address}{displayProfile.location.isVerified ? ' ✓' : ''}</dd></div>
              )}
              {showWebsite && hasWebsite && (
                <div><dt>{upper(t('profile.website'))}</dt><dd><a href={displayProfile.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blue-soft)' }}>{displayProfile.website}</a></dd></div>
              )}
            </dl>
            {!isOwnProfile && !showEmail && !(showPhone && hasPhone) && !(showLocation && hasLocation) && !(showWebsite && hasWebsite) && (
              <p style={{ color: 'var(--stage-muted)', fontSize: '14px' }}>{t('profile.noContactInfo')}</p>
            )}
          </div>

          {/* Privacy Settings — own profile only */}
          {isOwnProfile && (
            <div>
              <p className="label">{upper(t('profile.privacySettings'))}
                {' '}· <Link href="/profile/edit" style={{ color: 'var(--blue-soft)' }}>{t('profile.editPrivacy')}</Link>
              </p>
              {privacyRows.map(([label, isPublic]) => (
                <div key={label} className="privrow">
                  <span>{label}</span>
                  <span className={`badge ${isPublic ? 'badge-free' : 'badge-paid'}`}>
                    {isPublic ? t('profile.public') : t('profile.private')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );

  return isViewingOtherProfile ? profileContent : <ProtectedRoute>{profileContent}</ProtectedRoute>;
}
