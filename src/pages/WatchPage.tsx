import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Pencil,
  Send,
  Share2,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { VideoCard } from '../components/VideoCard.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatCompactNumber,
  formatRelativeDate,
  isSafeMediaUrl,
} from '../lib/format.ts';
import {
  REPORT_REASONS,
  VIDEO_CATEGORIES,
  type CommentItem,
  type VideoItem,
} from '../types.ts';

interface WatchPageProps {
  idOrSlug: string;
}

export function WatchPage({ idOrSlug }: WatchPageProps) {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const countedViewRef = useRef<string | null>(null);

  const [video, setVideo] = useState<VideoItem | null>(null);
  const [related, setRelated] = useState<VideoItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [descExpanded, setDescExpanded] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCategory, setEditCategory] = useState('General');
  const [editBusy, setEditBusy] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadVideo = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDescExpanded(false);
    try {
      const data = await apiRequest<{ video: VideoItem; related: VideoItem[] }>(
        `/api/videos/${encodeURIComponent(idOrSlug)}`
      );
      setVideo(data.video);
      setRelated(data.related);
      setEditTitle(data.video.title);
      setEditDesc(data.video.description);
      setEditCategory(data.video.category);

      const commentData = await apiRequest<{ comments: CommentItem[] }>(
        `/api/videos/${encodeURIComponent(data.video.id)}/comments`
      );
      setComments(commentData.comments);

      if (countedViewRef.current !== data.video.id && data.video.status === 'published') {
        countedViewRef.current = data.video.id;
        void apiRequest<{ viewsCount: number }>(
          `/api/videos/${encodeURIComponent(data.video.id)}/view`,
          { method: 'POST' }
        )
          .then((res) => {
            setVideo((prev) =>
              prev && prev.id === data.video.id ? { ...prev, viewsCount: res.viewsCount } : prev
            );
          })
          .catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load video.');
    } finally {
      setLoading(false);
    }
  }, [idOrSlug]);

  useEffect(() => {
    void loadVideo();
  }, [loadVideo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const el = videoRef.current;
      if (!el) return;

      if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        if (el.paused) void el.play();
        else el.pause();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        el.muted = !el.muted;
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void el.requestFullscreen?.();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const shareUrl = video
    ? `${window.location.origin}/watch/${encodeURIComponent(video.slug)}`
    : window.location.href;

  const canManage = Boolean(
    user && video && (user.id === video.creator.id || user.role === 'admin')
  );

  const handleToggleLike = async () => {
    if (!video || likeBusy) return;
    if (!user) {
      showToast(t.watch.toastSignInLike, 'info');
      navigate('/auth');
      return;
    }
    setLikeBusy(true);
    try {
      const res = await apiRequest<{ liked: boolean; likesCount: number }>(
        `/api/videos/${encodeURIComponent(video.id)}/like`,
        { method: 'POST' }
      );
      setVideo((prev) =>
        prev ? { ...prev, likedByMe: res.liked, likesCount: res.likesCount } : prev
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update like.', 'error');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast(t.watch.toastCopied, 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast(t.watch.toastCopyFallback, 'info');
    }
  };

  const handleShareClick = async () => {
    if (video && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: video.title, url: shareUrl });
        return;
      } catch {
        // Fallback to dialog
      }
    }
    setShareOpen(true);
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!video || commentBusy) return;
    if (!user) {
      showToast(t.watch.toastSignInComment, 'info');
      navigate('/auth');
      return;
    }
    const body = commentText.trim();
    if (!body) return;
    setCommentBusy(true);
    try {
      const res = await apiRequest<{ comment: CommentItem }>(
        `/api/videos/${encodeURIComponent(video.id)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({ body }),
        }
      );
      setComments((prev) => [res.comment, ...prev]);
      setVideo((prev) =>
        prev ? { ...prev, commentsCount: prev.commentsCount + 1 } : prev
      );
      setCommentText('');
      showToast(t.watch.toastCommentPosted, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not post comment.', 'error');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await apiRequest(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
      });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setVideo((prev) =>
        prev ? { ...prev, commentsCount: Math.max(0, prev.commentsCount - 1) } : prev
      );
      showToast(t.watch.toastCommentRemoved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete comment.', 'error');
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!video || reportBusy) return;
    if (!user) {
      showToast(t.watch.toastSignInReport, 'info');
      navigate('/auth');
      return;
    }
    setReportBusy(true);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          videoId: video.id,
          reason: reportReason,
          details: reportDetails.trim(),
        }),
      });
      setReportOpen(false);
      setReportDetails('');
      showToast(t.watch.toastReportSubmitted, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit report.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!video || editBusy) return;
    setEditBusy(true);
    try {
      const res = await apiRequest<{ video: VideoItem }>(
        `/api/videos/${encodeURIComponent(video.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title: editTitle.trim(),
            description: editDesc.trim(),
            category: editCategory,
          }),
        }
      );
      setVideo((prev) =>
        prev
          ? {
              ...prev,
              title: res.video.title,
              description: res.video.description,
              category: res.video.category,
            }
          : prev
      );
      setEditOpen(false);
      showToast(t.watch.toastVideoUpdated, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update video.', 'error');
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeleteVideo = async () => {
    if (!video || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(video.id)}`, {
        method: 'DELETE',
      });
      showToast(t.watch.toastVideoDeleted, 'success');
      navigate(`/channel/${encodeURIComponent(video.creator.username)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete video.', 'error');
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            <div className="aspect-video w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="mt-4 h-7 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="mt-3 h-4 w-1/3 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
          <div className="lg:col-span-4 space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <div className="w-40 aspect-video rounded-lg bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3.5 w-full rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-2/3 rounded bg-zinc-200 dark:bg-zinc-800" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.watch.unavailableTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {error ?? t.watch.unavailableDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-zinc-950 dark:bg-zinc-100 px-4 py-2.5 text-sm font-medium text-white dark:text-zinc-950"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.watch.backToHome}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-4 md:pt-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 min-w-0">
          {video.status !== 'published' && (
            <div className="mb-4 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              {video.status === 'removed' ? t.watch.removedNotice : t.watch.reviewNotice}
            </div>
          )}

          <div className="overflow-hidden rounded-2xl bg-black aspect-video shadow-sm">
            {isSafeMediaUrl(video.videoUrl) ? (
              <video
                ref={videoRef}
                key={video.id}
                src={video.videoUrl}
                poster={isSafeMediaUrl(video.thumbnailUrl) ? video.thumbnailUrl : undefined}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full object-contain bg-black"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-zinc-400">
                {t.watch.sourceUnavailable}
              </div>
            )}
          </div>

          <h1 className="mt-4 font-display text-xl sm:text-2xl font-bold leading-snug tracking-tight text-zinc-950 dark:text-white">
            {video.title}
          </h1>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <a
              href={`/channel/${encodeURIComponent(video.creator.username)}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/channel/${encodeURIComponent(video.creator.username)}`);
              }}
              className="group flex items-center gap-3 min-w-0"
            >
              <Avatar
                src={video.creator.avatarUrl}
                name={video.creator.displayName}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-zinc-950 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                  {video.creator.displayName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  @{video.creator.username}
                  {typeof video.creator.videoCount === 'number' && (
                    <>
                      {' · '}
                      <span className="tabular-nums">
                        {video.creator.videoCount}{' '}
                        {video.creator.videoCount === 1
                          ? t.home.videoSingular
                          : t.home.videoPlural}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </a>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={likeBusy}
                aria-pressed={video.likedByMe}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  video.likedByMe
                    ? 'bg-rose-600 text-white hover:bg-rose-700'
                    : 'bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-[#171B24] dark:text-zinc-100 dark:hover:bg-[#222836]'
                }`}
              >
                <ThumbsUp
                  className={`h-4 w-4 ${video.likedByMe ? 'fill-current' : ''}`}
                />
                <span>{formatCompactNumber(video.likesCount)}</span>
              </button>

              <button
                type="button"
                onClick={handleShareClick}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-zinc-100 dark:bg-[#171B24] px-4 py-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#222836] transition-colors whitespace-nowrap shrink-0"
              >
                <Share2 className="h-4 w-4" />
                <span>{t.watch.share}</span>
              </button>

              {canManage ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>{t.watch.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{t.watch.delete}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      showToast(t.watch.toastSignInReport, 'info');
                      navigate('/auth');
                      return;
                    }
                    setReportOpen(true);
                  }}
                  aria-label={t.watch.report}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Flag className="h-4 w-4" />
                  <span>{t.watch.report}</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-zinc-50 dark:bg-[#12151C] p-4">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
              <span>{video.viewsCount.toLocaleString()} {t.home.views}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeDate(video.createdAt, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>{t.categories[video.category] ?? video.category}</span>
            </p>
            {video.description ? (
              <div className="mt-2.5">
                <p
                  className={`whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 ${
                    descExpanded ? '' : 'line-clamp-3'
                  }`}
                >
                  {video.description}
                </p>
                {video.description.length > 180 && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded((prev) => !prev)}
                    className="mt-1.5 text-xs font-semibold text-zinc-950 dark:text-white hover:underline"
                  >
                    {descExpanded ? t.watch.showLess : t.watch.showMore}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
                {t.watch.noDescription}
              </p>
            )}
          </div>

          <section aria-label="Comments" className="mt-8">
            <h2 className="font-display text-base font-bold text-zinc-950 dark:text-white tabular-nums">
              {comments.length}{' '}
              {comments.length === 1 ? t.watch.commentSingular : t.watch.commentPlural}
            </h2>

            <form onSubmit={handlePostComment} className="mt-4 flex gap-3">
              <Avatar
                src={user?.avatarUrl}
                name={user?.displayName ?? 'Guest'}
                size="md"
                className="mt-0.5"
              />
              <div className="flex-1">
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={
                    user
                      ? t.watch.addCommentPlaceholder
                      : t.watch.signInCommentPlaceholder
                  }
                  onFocus={() => {
                    if (!user) {
                      showToast(t.watch.toastSignInComment, 'info');
                    }
                  }}
                  className="w-full resize-none rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-zinc-600 transition-colors"
                />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400 tabular-nums">
                    {commentText.length}/1200
                  </span>
                  <div className="flex items-center gap-2">
                    {commentText.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCommentText('')}
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {t.watch.cancel}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={commentBusy || !commentText.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{commentBusy ? t.watch.posting : t.watch.commentAction}</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>

            <div className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {comments.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {t.watch.noComments}
                </p>
              ) : (
                comments.map((c) => {
                  const canRemove =
                    user && (user.id === c.author.id || user.role === 'admin');
                  return (
                    <div key={c.id} className="flex gap-3 py-4">
                      <a
                        href={`/channel/${encodeURIComponent(c.author.username)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/channel/${encodeURIComponent(c.author.username)}`);
                        }}
                        className="shrink-0 mt-0.5"
                      >
                        <Avatar
                          src={c.author.avatarUrl}
                          name={c.author.displayName}
                          size="sm"
                        />
                      </a>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs min-w-0">
                            <a
                              href={`/channel/${encodeURIComponent(c.author.username)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                navigate(
                                  `/channel/${encodeURIComponent(c.author.username)}`
                                );
                              }}
                              className="truncate font-semibold text-zinc-950 dark:text-zinc-100 hover:underline"
                            >
                              {c.author.displayName}
                            </a>
                            <span aria-hidden="true" className="text-zinc-400">
                              ·
                            </span>
                            <span className="shrink-0 text-zinc-500 dark:text-zinc-400">
                              {formatRelativeDate(c.createdAt, lang)}
                            </span>
                          </div>
                          {canRemove && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteComment(c.id)}
                              aria-label="Delete comment"
                              className="p-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                          {c.body}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        <aside aria-label={t.watch.upNext} className="lg:col-span-4">
          <h2 className="mb-4 font-display text-sm font-bold text-zinc-950 dark:text-white">
            {t.watch.upNext}
          </h2>
          <div className="flex flex-col gap-4">
            {related.map((item) => (
              <VideoCard key={item.id} video={item} layout="compact" />
            ))}
            {related.length === 0 && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t.watch.noOtherVideos}
              </p>
            )}
          </div>
        </aside>
      </div>

      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3
                id="share-dialog-title"
                className="font-display text-lg font-bold text-zinc-950 dark:text-white"
              >
                {t.watch.shareTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {t.watch.shareSubtitle}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 font-mono text-xs text-zinc-800 dark:text-zinc-200"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? t.watch.copied : t.watch.copy}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setReportOpen(false)}
        >
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3
                id="report-dialog-title"
                className="font-display text-lg font-bold text-zinc-950 dark:text-white"
              >
                {t.watch.reportTitle}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report dialog"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {t.watch.selectReason}
              </p>
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-[#191D27]"
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={reason}
                    checked={reportReason === reason}
                    onChange={() => setReportReason(reason)}
                    className="accent-rose-600"
                  />
                  <span>{t.reportReasons[reason] ?? reason}</span>
                </label>
              ))}
            </div>

            <div className="mt-4">
              <label
                htmlFor="report-details"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                {t.watch.additionalDetails}
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={1000}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder={t.watch.reportPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.watch.cancel}
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {reportBusy ? t.watch.submitting : t.watch.submitReport}
              </button>
            </div>
          </form>
        </div>
      )}

      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3
                id="edit-dialog-title"
                className="font-display text-lg font-bold text-zinc-950 dark:text-white"
              >
                {t.watch.editTitle}
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Close edit dialog"
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.watch.titleLabel}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 text-sm text-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.watch.categoryLabel}
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 text-sm text-zinc-950 dark:text-zinc-100"
                >
                  {VIDEO_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {t.categories[c] ?? c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.watch.descriptionLabel}
                </label>
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3 py-2 text-sm text-zinc-950 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.watch.cancel}
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {editBusy ? t.watch.saving : t.watch.saveChanges}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setDeleteOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#13161D] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="delete-dialog-title"
              className="font-display text-lg font-bold text-zinc-950 dark:text-white"
            >
              {t.watch.deleteTitle}
            </h3>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {t.watch.deleteDesc}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {t.watch.cancel}
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteVideo()}
                disabled={deleteBusy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deleteBusy ? t.watch.deleting : t.watch.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
