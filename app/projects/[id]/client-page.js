'use client';

import { useEffect, useState } from 'react';
import {useRouter} from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useRouteParams } from '@/hooks/useRouteParams';
import { loadImage } from '@/lib/imageStore';
import MessageProjectButton from '@/components/MessageProjectButton';
import Linkify from '@/components/Linkify';
import { useTranslation } from '@/contexts/LanguageContext';
import { useContentTranslation } from '@/hooks/useContentTranslation';
import Link from 'next/link';
import '../stage.css';
import { upper } from '@/lib/text';

const firstSentence = (s) => {
  const m = String(s || '').match(/^[^.;·?!]{20,160}[.;?!]/);
  return (m ? m[0] : String(s || '').slice(0, 140) + '…').replace(/[.;]$/, '');
};

export default function ProjectDetailPage() {
  const params = useRouteParams('projects');
  const router = useRouter();
  const { t, language } = useTranslation();
  const { translateContent, isTranslating } = useContentTranslation();
  const [project, setProject] = useState(null);
  const [displayProject, setDisplayProject] = useState(null);
  const [owner, setOwner] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [heroImage, setHeroImage] = useState('');

  useEffect(() => {
    const fetchProject = async () => {
      try {
        // Fetch project
        const projectDoc = await getDoc(doc(db, 'projects', params.id));

        if (!projectDoc.exists()) {
          setError(t('projectDetail.projectNotFound'));
          setLoading(false);
          return;
        }

        const projectData = { id: projectDoc.id, ...projectDoc.data() };
        setProject(projectData);

        // Fetch owner profile
        if (projectData.ownerId) {
          const ownerDoc = await getDoc(doc(db, 'users', projectData.ownerId));
          if (ownerDoc.exists()) {
            setOwner({ uid: ownerDoc.id, ...ownerDoc.data() });
          }
        }

        setLoading(false);
      } catch (err) {
        console.error('Error fetching project:', err);
        setError(t('projectDetail.failedToLoadProject'));
        setLoading(false);
      }
    };

    if (params.id) {
      fetchProject();
    }
  }, [params.id]);

  // Resolve the hero image: prefer the full-size image stored in the `images`
  // collection (lazy-loaded by id), fall back to the inline thumbnail, then to
  // the legacy thumbnailUrl string for projects created before the migration.
  useEffect(() => {
    if (!project) {
      setHeroImage('');
      return;
    }
    const first = project.images?.[0];
    if (first && typeof first === 'object' && first.id) {
      setHeroImage(first.thumbnail || project.thumbnailUrl || '');
      loadImage(first.id).then((full) => {
        if (full) setHeroImage(full);
      });
    } else if (typeof first === 'string' && first) {
      setHeroImage(first);
    } else if (project.thumbnailUrl) {
      setHeroImage(project.thumbnailUrl);
    } else {
      setHeroImage('');
    }
  }, [project]);

  // Translate content when language is English
  useEffect(() => {
    const translateProjectContent = async () => {
      if (!project) {
        setDisplayProject(null);
        return;
      }

      if (language === 'el') {
        setDisplayProject(project);
      } else {
        const translated = await translateContent(project, ['name', 'description']);
        setDisplayProject(translated);
      }
    };

    translateProjectContent();
  }, [project, language, translateContent]);

  const handleProfileClick = () => {
    if (owner) {
      // Store current project ID in session storage for back navigation
      sessionStorage.setItem('returnToProject', params.id);
      router.push(`/profile?uid=${owner.uid}`);
    }
  };

  if (loading || isTranslating) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4" style={{ color: 'var(--stage-muted)' }}>{isTranslating ? t('projectDetail.translating') || 'Translating...' : t('projectDetail.loadingProject')}</p>
        </div>
      </div>
    );
  }

  if (error || !project || !displayProject) {
    return (
      <div className="sfd flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 text-lg">{error || t('projectDetail.projectNotFound')}</p>
          <Link href="/projects" className="mt-4 inline-block text-blue-400 hover:text-blue-300">
            ← {t('projectDetail.backToProjects')}
          </Link>
        </div>
      </div>
    );
  }

  const catLabel = project.category === 'educational' ? t('projectDetail.educational') : t('projectDetail.performative');
  const year = project.createdAt?.toDate?.().getFullYear?.();
  const links = project.links && [
    ['website', t('projectDetail.website')],
    ['googleDrive', t('projectDetail.googleDrive')],
    ['trello', t('projectDetail.trelloMiro')],
    ['moreInfo', t('projectDetail.moreInfo')],
  ].filter(([k]) => project.links[k]);
  const meta = [
    [t('projectDetail.typeOfSharingUpper'), project.typeOfSharing],
    [t('projectDetail.kindOfProjectUpper'), project.kindOfProject],
    [t('projectDetail.sizeUpper'), project.size],
    [t('projectDetail.locationUpper'), project.location],
  ].filter(([, v]) => v);

  return (
    <div className="sfd">
      {/* Top bar — same monospace vocabulary as the listing frame */}
      <div className="bar">
        <Link href="/projects" className="back">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {t('projectDetail.backToProjects')}
        </Link>
        <span className="cat">
          {project.category ? upper(catLabel) : ''}{year ? ` · ${year}` : ''}
        </span>
      </div>

      {/* Hero — graded cover: blue tint, grain, vignette, slight softening.
          Portrait images keep their orientation over a blurred backdrop. */}
      {heroImage && (
        <div className="hero">
          <img className="bg" src={heroImage} alt="" aria-hidden="true" />
          <img
            className="fg"
            src={heroImage}
            alt={project.name}
            onLoad={(e) => {
              const i = e.currentTarget;
              if (i.naturalHeight > i.naturalWidth) i.closest('.hero')?.classList.add('portrait');
            }}
          />
        </div>
      )}

      {/* Title overlapping the hero's fade */}
      <div className={`title-block ${heroImage ? '' : 'no-hero'}`}>
        <h1>{displayProject.name}<span>.</span></h1>
        <div className="byline">
          {project.category && (
            <span className={`badge ${project.category === 'educational' ? 'badge-edu' : 'badge-per'}`}>{catLabel}</span>
          )}
          {owner && (
            <button className="author-link" onClick={handleProfileClick}>
              {owner.displayName}
            </button>
          )}
        </div>
      </div>

      {/* No image: the blue serif quote carries the opening instead */}
      {!heroImage && displayProject.description && (
        <blockquote className="quote">“{firstSentence(displayProject.description)}”</blockquote>
      )}

      <div className="body">
        <div className="desc"><Linkify text={displayProject.description} /></div>

        <aside>
          {meta.length > 0 && (
            <div className="meta">
              <dl>
                {meta.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </div>
          )}

          {project.tags && project.tags.length > 0 && (
            <div className="tags">
              {project.tags.map((tag, index) => <span key={index}>#{tag}</span>)}
            </div>
          )}

          {links && links.length > 0 && (
            <div>
              <p className="label">{upper(t('projectDetail.links'))}</p>
              <div className="links">
                {links.map(([k, label]) => (
                  <a key={k} href={project.links[k]} target="_blank" rel="noopener noreferrer">{label}</a>
                ))}
              </div>
            </div>
          )}

          {owner && (
            <div className="owner">
              <p className="label">{t('projectDetail.createdByUpper')}</p>
              <button onClick={handleProfileClick} className="who">
                {(owner.avatarThumbnail || owner.avatarUrl) ? (
                  <img className="ava" src={owner.avatarThumbnail || owner.avatarUrl} alt={owner.displayName} />
                ) : (
                  <span className="ava-fb">{owner.displayName?.charAt(0).toUpperCase() || 'U'}</span>
                )}
                <span>
                  <span className="name">{owner.displayName}</span>
                  {owner.bio && <span className="bio">{owner.bio}</span>}
                </span>
              </button>
              <div className="act">
                <MessageProjectButton
                  ownerId={project.ownerId}
                  ownerData={owner}
                  showAvatar={false}
                  buttonText={t('messages.title')}
                  className="bg-blue-600 text-white px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
