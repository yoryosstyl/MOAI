'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, getDocs, doc, getDoc, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useTranslation } from '@/contexts/LanguageContext';
import { useContentTranslation } from '@/hooks/useContentTranslation';
import Link from 'next/link';

export default function ProjectsPage() {
  const router = useRouter();
  const { t, language } = useTranslation();
  const { translateItems, isTranslating } = useContentTranslation();
  const [projects, setProjects] = useState([]);
  const [projectOwners, setProjectOwners] = useState({});
  const [loading, setLoading] = useState(true);
  const [displayProjects, setDisplayProjects] = useState([]);
  const [searchTitle, setSearchTitle] = useState('');
  const [searchTags, setSearchTags] = useState('');
  const [searchLocation, setSearchLocation] = useState('');
  const [searchAuthor, setSearchAuthor] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all'); // 'all', 'educational', 'performative'

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const q = query(collection(db, 'projects'), orderBy('createdAt', 'desc'));
        const querySnapshot = await getDocs(q);
        const projectsData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));

        setProjects(projectsData);

        // Fetch owner info for each project
        const owners = {};
        for (const project of projectsData) {
          if (project.ownerId && !owners[project.ownerId]) {
            try {
              const ownerDoc = await getDoc(doc(db, 'users', project.ownerId));
              if (ownerDoc.exists()) {
                owners[project.ownerId] = { uid: ownerDoc.id, ...ownerDoc.data() };
              }
            } catch (err) {
              console.error(`Error fetching owner ${project.ownerId}:`, err);
            }
          }
        }
        setProjectOwners(owners);
        setLoading(false);
      } catch (error) {
        console.error('Error fetching projects:', error);
        setLoading(false);
      }
    };

    fetchProjects();
  }, []);

  const handleProfileClick = (ownerId, projectId, e) => {
    e.stopPropagation();
    // Store the current project ID for back navigation
    sessionStorage.setItem('returnToProject', projectId);
    router.push(`/profile?uid=${ownerId}`);
  };

  const handleProjectClick = (projectId) => {
    router.push(`/projects/${projectId}`);
  };

  const filteredProjects = projects.filter(project => {
    const matchesTitle = !searchTitle ||
      project.name?.toLowerCase().includes(searchTitle.toLowerCase());

    const matchesTags = !searchTags ||
      project.tags?.some(tag => tag.toLowerCase().includes(searchTags.toLowerCase()));

    const matchesLocation = !searchLocation ||
      project.location?.toLowerCase().includes(searchLocation.toLowerCase());

    const matchesAuthor = !searchAuthor ||
      project.ownerName?.toLowerCase().includes(searchAuthor.toLowerCase());

    const matchesCategory = categoryFilter === 'all' ||
      (categoryFilter === 'educational' && project.category === 'educational') ||
      (categoryFilter === 'performative' && project.category === 'performative');

    return matchesTitle && matchesTags && matchesLocation && matchesAuthor && matchesCategory;
  });

  // Translate content when language is English
  useEffect(() => {
    const translateContent = async () => {
      if (filteredProjects.length === 0) {
        setDisplayProjects([]);
        return;
      }

      if (language === 'el') {
        // Greek selected - show original content
        setDisplayProjects(filteredProjects);
      } else {
        // English selected - translate Greek content to English
        const translated = await translateItems(filteredProjects, ['name', 'description']);
        setDisplayProjects(translated);
      }
    };

    translateContent();
  }, [filteredProjects.length, language, projects, searchTitle, searchTags, searchLocation, searchAuthor, categoryFilter]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">{t('projects.title')}</h1>
          <p className="text-lg text-gray-600">
            {t('projects.subtitle')}
          </p>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-4">
          <div className="grid md:grid-cols-5 gap-4">
            <input
              type="text"
              placeholder={t('projects.searchByTitle')}
              value={searchTitle}
              onChange={(e) => setSearchTitle(e.target.value)}
              className="border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              placeholder={t('projects.searchByTags')}
              value={searchTags}
              onChange={(e) => setSearchTags(e.target.value)}
              className="border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              placeholder={t('projects.searchByLocation')}
              value={searchLocation}
              onChange={(e) => setSearchLocation(e.target.value)}
              className="border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              placeholder={t('projects.searchByAuthor')}
              value={searchAuthor}
              onChange={(e) => setSearchAuthor(e.target.value)}
              className="border border-gray-300 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={() => {
                setSearchTitle('');
                setSearchTags('');
                setSearchLocation('');
                setSearchAuthor('');
                setCategoryFilter('all');
              }}
              className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition"
            >
              {t('projects.clearFilters')}
            </button>
          </div>
        </div>

        {/* Category Filter */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => setCategoryFilter('all')}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${
                categoryFilter === 'all'
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('projects.allProjects')}
            </button>
            <button
              onClick={() => setCategoryFilter('educational')}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${
                categoryFilter === 'educational'
                  ? 'bg-green-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('projects.educationalOnly')}
            </button>
            <button
              onClick={() => setCategoryFilter('performative')}
              className={`px-6 py-2 rounded-lg font-medium transition-all ${
                categoryFilter === 'performative'
                  ? 'bg-purple-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {t('projects.performativeOnly')}
            </button>
          </div>
        </div>

        {/* Loading state */}
        {(loading || isTranslating) && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">{isTranslating ? t('projects.translating') || 'Translating...' : t('projects.loading')}</p>
          </div>
        )}

        {/* No projects state */}
        {!loading && !isTranslating && displayProjects.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-600 text-lg">
              {projects.length === 0 ? t('projects.noProjectsYet') : t('projects.noMatchingProjects')}
            </p>
          </div>
        )}

        {/* Projects Grid */}
        {!loading && !isTranslating && displayProjects.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayProjects.map((project) => {
              const owner = projectOwners[project.ownerId];

              return (
                <div
                  key={project.id}
                  onClick={() => handleProjectClick(project.id)}
                  className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition cursor-pointer"
                >
                  {/* Project Image */}
                  <div className="relative h-48 bg-gray-200">
                    {project.thumbnailUrl ? (
                      <img
                        src={project.thumbnailUrl}
                        alt={project.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-gray-400">{t('projects.noImage')}</span>
                      </div>
                    )}

                    {/* Author profile image - top right corner */}
                    {owner && (
                      <button
                        onClick={(e) => handleProfileClick(project.ownerId, project.id, e)}
                        className="absolute top-3 right-3 group"
                        title={`View ${owner.displayName}'s profile`}
                      >
                        {(owner.avatarThumbnail || owner.avatarUrl) ? (
                          <img
                            src={owner.avatarThumbnail || owner.avatarUrl}
                            alt={owner.displayName}
                            className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-md hover:border-blue-500 transition-all group-hover:scale-110"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-blue-600 border-2 border-white shadow-md flex items-center justify-center text-white font-semibold hover:border-blue-500 transition-all group-hover:scale-110">
                            {owner.displayName?.charAt(0).toUpperCase() || 'U'}
                          </div>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Project Info */}
                  <div className="p-6">
                    <h3 className="text-xl font-semibold text-gray-900 mb-2 line-clamp-1">
                      {project.name || t('projects.untitledProject')}
                    </h3>
                    <p className="text-gray-600 mb-4 line-clamp-2">
                      {project.description || t('projects.noDescription')}
                    </p>

                    {/* Category Badge */}
                    {project.category && (
                      <div className="mb-3">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                          project.category === 'educational'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {project.category === 'educational' ? t('projects.educational') : t('projects.performative')}
                        </span>
                      </div>
                    )}

                    {/* Tags */}
                    {project.tags && project.tags.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {project.tags.slice(0, 3).map((tag, index) => (
                          <span
                            key={index}
                            className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded"
                          >
                            {tag}
                          </span>
                        ))}
                        {project.tags.length > 3 && (
                          <span className="text-xs text-gray-500">
                            +{project.tags.length - 3} {t('projects.more')}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-blue-600 hover:text-blue-800 font-medium">
                        {t('projects.viewDetailsArrow')}
                      </span>
                      {owner && (
                        <span className="text-sm text-gray-500">
                          {t('projects.by')} {owner.displayName}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Project Button (fixed bottom right) */}
        <Link
          href="/projects/create"
          className="fixed bottom-8 right-8 bg-blue-600 text-white p-4 rounded-full shadow-lg hover:bg-blue-700 transition"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4v16m8-8H4"
            />
          </svg>
        </Link>

        {/* Support Section */}
        <div className="mt-16 pb-8">
          <div className="bg-white rounded-lg shadow-sm p-6 flex items-center justify-center gap-6 flex-wrap">
            {/* Light theme logo (visible on white background) */}
            <img
              src="/support_lightTheme.png"
              alt="Ministry of Culture Support"
              className="h-16 w-auto object-contain dark:hidden"
            />
            {/* Dark theme logo (visible on dark background) */}
            <img
              src="/support_darkTheme.png"
              alt="Ministry of Culture Support"
              className="h-16 w-auto object-contain hidden dark:block"
            />
            <p className="text-gray-600 text-sm text-center max-w-md">
              {t('landing.euFunding.text')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
