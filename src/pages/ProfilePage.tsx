import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  LogOut,
  Pencil,
  Shield,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { VideoCard } from '../components/VideoCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatCompactNumber, formatRelativeDate } from '../lib/format.ts';
import type { CreatorProfile, User, VideoItem } from '../types.ts';

interface ProfilePageProps {
  username: string;
}

export function ProfilePage({ username }: ProfilePageProps) {
  const { user, setUser, logout } = useAuth();
  const { lang, t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [creator, setCreator] = useState<CreatorProfile | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);

  const [deletingVideo, setDeletingVideo] = useState<VideoItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ creator: CreatorProfile; videos: VideoItem[] }>(
        `/api/creators/${encodeURIComponent(username)}`
      );
      setCreator(data.creator);
      setVideos(data.videos);
      setEditName(data.creator.displayName);
      setEditBio(data.creator.bio);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load creator profile.');
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const isOwner = Boolean(user && creator && user.id === creator.id);

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast(t.profile.toastPhotoType, 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(t.profile.toastPhotoSize, 'error');
      return;
    }
    setAvatarFile(file);
    setAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (saveBusy) return;
    setSaveBusy(true);
    try {
      const formData = new FormData();
      formData.append('displayName', editName.trim());
      formData.append('bio', editBio.trim());
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      }

      const data = await apiRequest<{ user: User }>('/api/users/me', {
        method: 'PATCH',
        body: formData,
      });

      setUser(data.user);
      setCreator((prev) =>
        prev
          ? {
              ...prev,
              displayName: data.user.displayName,
              bio: data.user.bio,
              avatarUrl: data.user.avatarUrl,
            }
          : prev
      );
      setVideos((prev) =>
        prev.map((v) => ({
          ...v,
          creator: {
            ...v.creator,
            displayName: data.user.displayName,
            avatarUrl: data.user.avatarUrl,
          },
        }))
      );
      setAvatarFile(null);
      setEditOpen(false);
      showToast(t.profile.toastProfileUpdated, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDeleteVideo = async () => {
    if (!deletingVideo || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(deletingVideo.id)}`, {
        method: 'DELETE',
      });
      setVideos((prev) => prev.filter((v) => v.id !== deletingVideo.id));
      setCreator((prev) =>
        prev
          ? {
              ...prev,
              videoCount: Math.max(0, prev.videoCount - 1),
              totalViews: Math.max(0, prev.totalViews - deletingVideo.viewsCount),
              totalLikes: Math.max(0, prev.totalLikes - deletingVideo.likesCount),
            }
          : prev
      );
      setDeletingVideo(null);
      showToast(t.profile.toastVideoDeleted, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete video.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    showToast(t.profile.toastSignedOut, 'info');
    navigate('/');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 animate-pulse">
        <div className="flex items-center gap-5">
          <div className="h-24 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="space-y-2.5 flex-1 max-w-md">
            <div className="h-7 w-48 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-4 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !creator) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.profile.notFoundTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error ?? t.profile.notFoundDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-5 py-2.5 text-sm font-medium text-white dark:text-zinc-950"
        >
          {t.profile.returnHome}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 md:pt-10">
      <section className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-8 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <Avatar src={creator.avatarUrl} name={creator.displayName} size="xl" />
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-white truncate">
              {creator.displayName}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-500 dark:text-zinc-400 tabular-nums">
              <span>@{creator.username}</span>
              <span aria-hidden="true">·</span>
              <span>
                {creator.videoCount}{' '}
                {creator.videoCount === 1 ? t.home.videoSingular : t.home.videoPlural}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatCompactNumber(creator.totalViews)} {t.home.views}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatCompactNumber(creator.totalLikes)} {t.home.likes}
              </span>
            </p>
            {creator.bio && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                {creator.bio}
              </p>
            )}
            <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500">
              {t.profile.joined} {formatRelativeDate(creator.createdAt, lang)}
            </p>
          </div>
        </div>

        {isOwner && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/upload')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>{t.profile.upload}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="h-4 w-4" />
              <span>{t.profile.editProfile}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Shield className="h-4 w-4" />
              <span>{t.profile.admin}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span>{t.profile.signOut}</span>
            </button>
          </div>
        )}
      </section>

      <section aria-label="Uploaded videos" className="mt-8">
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
            {isOwner ? t.profile.yourVideos : t.profile.videos}
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {videos.length} {t.profile.total}
          </span>
        </div>

        {videos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-zinc-950 dark:text-white">
              {isOwner ? t.profile.emptyOwnerTitle : t.profile.emptyVisitorTitle}
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {isOwner ? t.profile.emptyOwnerDesc : t.profile.emptyVisitorDesc}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => navigate('/upload')}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <Upload className="h-4 w-4" />
                {t.profile.uploadVideo}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-9">
            {videos.map((v) => (
              <div key={v.id} className="flex flex-col">
                <VideoCard video={v} showCategory />
                {isOwner && (
                  <div className="mt-2.5 flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800/70 pt-2 text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {t.profile.statusLabel}{' '}
                      <span
                        className={
                          v.status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                            : 'text-amber-700 dark:text-amber-400 font-medium'
                        }
                      >
                        {v.status === 'published'
                          ? t.profile.statusPublished
                          : v.status === 'removed'
                            ? t.profile.statusRemoved
                            : t.profile.statusReview}
                      </span>
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/watch/${encodeURIComponent(v.slug)}`)}
                        className="font-medium text-zinc-700 dark:text-zinc-300 hover:underline"
                      >
                        {t.profile.manage}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingVideo(v)}
                        className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t.profile.delete}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3
                id="edit-profile-title"
                className="font-display text-lg font-bold text-zinc-950 dark:text-white"
              >
                {t.profile.editModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit profile dialog"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex items-center gap-4">
              <Avatar
                src={avatarPreview ?? creator.avatarUrl}
                name={editName || creator.displayName}
                size="xl"
              />
              <div>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Camera className="h-3.5 w-3.5" />
                  {t.profile.changePhoto}
                </button>
                <p className="mt-1 text-[11px] text-zinc-500">{t.profile.photoHint}</p>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.profile.displayNameLabel}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 text-sm text-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.profile.bioLabel}
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder={t.profile.bioPlaceholder}
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100"
                />
                <p className="mt-1 text-right text-[11px] text-zinc-400 tabular-nums">
                  {editBio.length}/400
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.profile.cancel}
              </button>
              <button
                type="submit"
                disabled={saveBusy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {saveBusy ? t.profile.saving : t.profile.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {deletingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setDeletingVideo(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
              {t.profile.deleteConfirmTitle(deletingVideo.title)}
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {t.profile.deleteConfirmDesc}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingVideo(null)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.profile.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteVideo()}
                disabled={deleteBusy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleteBusy ? t.profile.deleting : t.profile.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
