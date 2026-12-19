'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/contexts/LanguageContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { collection, query, where, orderBy, getDocs, writeBatch, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { upper } from '@/lib/text';
import '../projects/stage.css';

const pad = (n) => String(n).padStart(2, '0');

export default function MyProjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMyProjects = async () => {
      if (!user) return;

      try {
        const projectsRef = collection(db, 'projects');
        const q = query(
          projectsRef,
          where('ownerId', '==', user.uid),
          orderBy('createdAt', 'desc')
        );
        const querySnapshot = await getDocs(q);

        const projectsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        setProjects(projectsData);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching projects:', error);
        setLoading(false);
      }
    };

    fetchMyProjects();
  }, [user]);

  const handleDelete = async (projectId) => {
    if (!confirm(t('myProjects.deleteConfirm'))) return;

    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'projects', projectId));
      batch.delete(doc(db, 'projectPrivate', projectId));
      await batch.commit();
      setProjects(projects.filter((p) => p.id !== projectId));
    } catch (error) {
      console.error('Error deleting project:', error);
      alert('Failed to delete project');
    }
  };

  const stats = {
    total: projects.length,
    withImages: projects.filter((p) => p.images?.length > 0).length,
    tags: projects.reduce((acc, p) => acc + (p.tags?.length || 0), 0),
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50">
        <main className="sf">
          {/* Header */}
          <div className="head">
            <h1>{t('myProjects.title')}<span>.</span></h1>
            <dl className="stats">
              <div><dt>{upper(t('myProjects.stats.totalProjects'))}</dt><dd>{pad(stats.total)}</dd></div>
              <div><dt>{upper(t('myProjects.stats.withImages'))}</dt><dd>{pad(stats.withImages)}</dd></div>
              <div><dt>{upper(t('myProjects.stats.totalTags'))}</dt><dd>{pad(stats.tags)}</dd></div>
            </dl>
          </div>

          {/* Subtitle + new project */}
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '28px' }}>
            <p className="intro" style={{ margin: 0 }}>{t('myProjects.subtitle')}</p>
            <Link href="/projects/create" className="sf-btn whitespace-nowrap">
              {t('myProjects.newProject')}
            </Link>
          </div>

          {/* Loading */}
          {loading && (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">{t('myProjects.loading')}</p>
            </div>
          )}

          {/* Stage frame */}
          {!loading && (
            <section className="frame" aria-label={t('myProjects.title')}>
              <div className="frame-bar">
                <span>{pad(projects.length)} {t('projects.results')}</span>
                <span>{t('projects.hoverHint')}</span>
              </div>
              <ol className="list">
                {projects.map((project, i) => (
                  <li key={project.id} className="no-img">
                    <div
                      className="row"
                      role="button"
                      tabIndex={0}
                      onClick={() => router.push(`/projects/${project.id}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter') router.push(`/projects/${project.id}`); }}
                    >
                      <span className="row-in">
                        <span className="num">{pad(i + 1)}</span>
                        <span className="row-main">
                          <span className="row-title">{project.name}</span>
                          <span className="sub">{project.description}</span>
                        </span>
                        <span className="meta">
                          <span className="author">
                            {[project.kindOfProject, project.location, project.images?.length > 0 ? `${project.images.length} 📷` : null]
                              .filter(Boolean).join(' · ')}
                          </span>
                          <span style={{ display: 'flex', gap: '8px' }}>
                            <Link
                              href={`/projects/${project.id}/edit`}
                              onClick={(e) => e.stopPropagation()}
                              className="bg-blue-600 text-white px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-blue-700 transition"
                            >
                              {t('myProjects.edit')}
                            </Link>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDelete(project.id); }}
                              className="border border-red-500 text-red-400 px-4 py-1.5 rounded-full text-xs font-semibold hover:bg-red-600 hover:text-white transition"
                            >
                              {t('myProjects.delete')}
                            </button>
                          </span>
                        </span>
                        <span className="chev" aria-hidden="true">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                        </span>
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
              {projects.length === 0 && (
                <p className="empty">
                  {t('myProjects.noProjectsYet')} — {t('myProjects.createFirst')}{' '}
                  <Link href="/projects/create" style={{ color: 'var(--blue-soft)', textDecoration: 'underline' }}>
                    {t('myProjects.createFirstProject')}
                  </Link>
                </p>
              )}
            </section>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
