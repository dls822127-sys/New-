import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  Radio,
  RotateCcw,
  Shield,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Avatar } from '../components/Avatar.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../context/LanguageContext.tsx';
import { useRouter } from '../context/RouterContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatCompactNumber, formatRelativeDate } from '../lib/format.ts';
import type {
  AdminOverview,
  AdminReportRow,
  AdminUserRow,
  LiveStreamItem,
  UserRole,
  VideoItem,
} from '../types.ts';

type AdminTab = 'reports' | 'videos' | 'streams' | 'users';

export function AdminPage() {
  const { user, adminSetup, refreshUser } = useAuth();
  const { lang, t } = useLanguage();
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('reports');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [loading, setLoading] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const [ov, us, vs, rs, st] = await Promise.all([
        apiRequest<AdminOverview>('/api/admin/overview'),
        apiRequest<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiRequest<{ videos: VideoItem[] }>('/api/admin/videos'),
        apiRequest<{ reports: AdminReportRow[] }>('/api/admin/reports'),
        apiRequest<{ streams: LiveStreamItem[] }>('/api/admin/streams'),
      ]);
      setOverview(ov);
      setUsers(us.users);
      setVideos(vs.videos);
      setReports(rs.reports);
      setStreams(st.streams);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAdminData();
    }
  }, [user?.role, loadAdminData]);

  const handleUnlockAdmin = async (e: FormEvent) => {
    e.preventDefault();
    if (unlockBusy) return;
    setUnlockError(null);
    setUnlockBusy(true);
    const mode = !adminSetup.hasEnvPasscode && !adminSetup.isClaimed ? 'claim' : 'verify';
    try {
      await apiRequest('/api/auth/admin-access', {
        method: 'POST',
        body: JSON.stringify({ passcode, mode }),
      });
      setPasscode('');
      await refreshUser();
      showToast(
        mode === 'claim'
          ? 'Administrator passcode claimed and account promoted.'
          : 'Administrator access unlocked.',
        'success'
      );
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Could not verify passcode.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleUpdateUser = async (
    targetId: string,
    patch: { status?: 'active' | 'suspended'; role?: UserRole }
  ) => {
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      showToast('User account updated.', 'success');
      void loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update user.', 'error');
    }
  };

  const handleVideoStatus = async (
    videoId: string,
    status: 'published' | 'removed'
  ) => {
    try {
      await apiRequest(`/api/admin/videos/${encodeURIComponent(videoId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(
        status === 'removed' ? 'Video removed from public feed.' : 'Video restored.',
        'success'
      );
      void loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update video.', 'error');
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    try {
      await apiRequest(`/api/videos/${encodeURIComponent(videoId)}`, {
        method: 'DELETE',
      });
      showToast('Video permanently deleted.', 'success');
      void loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete video.', 'error');
    }
  };

  const handleReportAction = async (
    reportId: string,
    payload: { status: 'resolved' | 'dismissed'; removeVideo?: boolean }
  ) => {
    try {
      await apiRequest(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showToast(
        payload.removeVideo
          ? 'Report resolved and video removed.'
          : payload.status === 'resolved'
            ? 'Report marked resolved.'
            : 'Report dismissed.',
        'success'
      );
      void loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update report.', 'error');
    }
  };

  const handleStreamModeration = async (
    streamId: string,
    action: 'end' | 'remove'
  ) => {
    try {
      await apiRequest(`/api/admin/streams/${encodeURIComponent(streamId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      showToast(
        action === 'remove' ? 'Live stream removed.' : 'Live stream ended.',
        'success'
      );
      void loadAdminData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stream.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-[#171B24] text-zinc-700 dark:text-zinc-200">
          <Shield className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-zinc-950 dark:text-white">
          {t.admin.panelTitle}
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {t.admin.signInRequiredDesc}
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth?next=/admin')}
          className="mt-6 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
        >
          {t.admin.signInBtn}
        </button>
      </div>
    );
  }

  if (user.role !== 'admin') {
    const isFirstRunClaim = !adminSetup.hasEnvPasscode && !adminSetup.isClaimed;
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#12151C] p-6 sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 dark:bg-[#1B202C] text-zinc-800 dark:text-zinc-200">
            <Shield className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-zinc-950 dark:text-white">
            {isFirstRunClaim ? t.admin.claimTitle : t.admin.verifyTitle}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {isFirstRunClaim ? t.admin.claimDesc : t.admin.verifyDesc}
          </p>

          {unlockError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
            >
              {unlockError}
            </div>
          )}

          <form onSubmit={handleUnlockAdmin} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                {isFirstRunClaim ? t.admin.choosePasscode : t.admin.enterPasscode}
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={t.admin.passcodePlaceholder}
                className="mt-1.5 h-11 w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] px-3.5 text-sm text-zinc-950 dark:text-zinc-100"
              />
            </div>

            <button
              type="submit"
              disabled={unlockBusy}
              className="h-11 w-full rounded-xl bg-zinc-950 dark:bg-zinc-100 text-sm font-semibold text-white dark:text-zinc-950 hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {unlockBusy
                ? t.admin.verifying
                : isFirstRunClaim
                  ? t.admin.claimBtn
                  : t.admin.unlockBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 md:pt-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {t.admin.panelTitle}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t.admin.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAdminData()}
          disabled={loading}
          className="self-start sm:self-auto rounded-lg border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          {loading ? t.admin.refreshing : t.admin.refresh}
        </button>
      </div>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Platform statistics"
        className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#12151C] p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.admin.kpiUsers}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {overview ? overview.users.total.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {overview ? t.admin.kpiSuspended(overview.users.suspended) : ''}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#12151C] p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.admin.kpiPublished}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {overview ? overview.videos.published.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {overview ? t.admin.kpiRemoved(overview.videos.removed) : ''}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#12151C] p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.admin.kpiOpenReports}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {overview ? overview.reports.open.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {overview ? t.admin.kpiTotalReports(overview.reports.total) : ''}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#12151C] p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.admin.kpiTotalViews}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
            {overview ? formatCompactNumber(overview.videos.totalViews) : '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {overview ? t.admin.kpiComments(overview.comments.total) : ''}
          </p>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mt-8 flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800"
      >
        {(
          [
            { id: 'reports', label: t.admin.tabReports(overview?.reports.open ?? 0) },
            { id: 'videos', label: t.admin.tabVideos(videos.length) },
            { id: 'streams', label: t.admin.tabStreams(streams.length) },
            { id: 'users', label: t.admin.tabUsers(users.length) },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            role="tab"
            aria-selected={tab === item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`relative px-4 py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === item.id
                ? 'text-zinc-950 dark:text-white after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-rose-600'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Reports Tab */}
      {tab === 'reports' && (
        <div className="mt-6">
          {reports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 py-14 text-center">
              <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-2 font-display text-base font-semibold text-zinc-950 dark:text-white">
                {t.admin.noReportsTitle}
              </p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {t.admin.noReportsDesc}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 sm:p-5 bg-white dark:bg-[#12151C]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          r.status === 'open'
                            ? 'text-amber-700 dark:text-amber-400'
                            : r.status === 'resolved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {r.status === 'open' && <AlertTriangle className="h-3.5 w-3.5" />}
                        {r.status === 'resolved' && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {r.status === 'dismissed' && <XCircle className="h-3.5 w-3.5" />}
                        {r.status === 'open'
                          ? t.admin.statusOpen
                          : r.status === 'resolved'
                            ? t.admin.statusResolved
                            : t.admin.statusDismissed}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {t.reportReasons[r.reason] ?? r.reason}
                      </span>
                      <span aria-hidden="true" className="text-zinc-400">·</span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {formatRelativeDate(r.createdAt, lang)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${encodeURIComponent(r.videoSlug)}`)}
                      className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-zinc-950 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 text-left"
                    >
                      <span className="truncate">{r.videoTitle}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </button>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t.admin.creatorLabel} @{r.creatorUsername} · {t.admin.reportedByLabel}{' '}
                      {r.reporterUsername ? `@${r.reporterUsername}` : t.admin.unknown} ·{' '}
                      {t.admin.videoStatusLabel} {r.videoStatus}
                    </p>

                    {r.details && (
                      <p className="pt-1 text-sm text-zinc-700 dark:text-zinc-300">
                        "{r.details}"
                      </p>
                    )}
                  </div>

                  {r.status === 'open' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleReportAction(r.id, {
                            status: 'resolved',
                            removeVideo: true,
                          })
                        }
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
                      >
                        {t.admin.removeVideo}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleReportAction(r.id, { status: 'resolved' })
                        }
                        className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {t.admin.resolve}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleReportAction(r.id, { status: 'dismissed' })
                        }
                        className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        {t.admin.dismiss}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Videos Tab */}
      {tab === 'videos' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#12151C] text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">{t.admin.colVideo}</th>
                <th className="px-4 py-3">{t.admin.colCreator}</th>
                <th className="px-4 py-3 text-right">{t.admin.colViews}</th>
                <th className="px-4 py-3 text-right">{t.admin.colReports}</th>
                <th className="px-4 py-3">{t.admin.colStatus}</th>
                <th className="px-4 py-3 text-right">{t.admin.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-[#0E1117]">
              {videos.map((v) => (
                <tr key={v.id} className="hover:bg-zinc-50/70 dark:hover:bg-[#141821]">
                  <td className="px-4 py-3 max-w-xs">
                    <button
                      type="button"
                      onClick={() => navigate(`/watch/${encodeURIComponent(v.slug)}`)}
                      className="block truncate font-medium text-zinc-950 dark:text-zinc-100 hover:text-rose-600 dark:hover:text-rose-400 text-left"
                    >
                      {v.title}
                    </button>
                    <span className="text-xs text-zinc-500">
                      {t.categories[v.category] ?? v.category} · {formatRelativeDate(v.createdAt, lang)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-300">
                    @{v.creator.username}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                    {v.viewsCount.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                    {v.openReports ?? 0}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    {v.status === 'published' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t.admin.published}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <Ban className="h-3.5 w-3.5" />
                        {v.status === 'removed' ? t.admin.removed : t.admin.review}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {v.status === 'published' ? (
                        <button
                          type="button"
                          onClick={() => void handleVideoStatus(v.id, 'removed')}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          {t.admin.hide}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleVideoStatus(v.id, 'published')}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {t.admin.restore}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteVideo(v.id)}
                        aria-label={`Permanently delete ${v.title}`}
                        className="rounded-lg p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Live Streams Tab */}
      {tab === 'streams' && (
        <div className="mt-6">
          {streams.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 py-14 text-center">
              <Radio className="mx-auto h-6 w-6 text-zinc-400" />
              <p className="mt-2 font-display text-base font-semibold text-zinc-950 dark:text-white">
                {t.admin.noStreamsTitle}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-[#12151C]">
              {streams.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          s.status === 'live'
                            ? 'text-rose-600 dark:text-rose-400'
                            : s.status === 'ended'
                              ? 'text-zinc-600 dark:text-zinc-300'
                              : 'text-zinc-400'
                        }`}
                      >
                        {s.status === 'live'
                          ? t.admin.liveStatusLive
                          : s.status === 'ended'
                            ? t.admin.liveStatusEnded
                            : t.admin.liveStatusRemoved}
                      </span>
                      <span className="text-zinc-400">·</span>
                      <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {t.live.peakViewersCount(s.peakViewers)}
                      </span>
                      <span className="text-zinc-400">·</span>
                      <span className="text-zinc-500 dark:text-zinc-400">
                        {formatRelativeDate(s.startedAt, lang)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/live/${encodeURIComponent(s.slug)}`)}
                      className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-zinc-950 dark:text-white hover:text-rose-600 dark:hover:text-rose-400 text-left"
                    >
                      <span className="truncate">{s.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </button>

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      @{s.creator.username} · {t.categories[s.category] ?? s.category}
                    </p>
                  </div>

                  {s.status !== 'removed' && (
                    <div className="flex items-center gap-2 shrink-0">
                      {s.status === 'live' && (
                        <button
                          type="button"
                          onClick={() => void handleStreamModeration(s.id, 'end')}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <Square className="h-3 w-3" />
                          {t.admin.endStream}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleStreamModeration(s.id, 'remove')}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        {t.admin.removeStream}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="mt-6 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#12151C] text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">{t.admin.colUser}</th>
                <th className="px-4 py-3">{t.admin.colEmail}</th>
                <th className="px-4 py-3 text-right">{t.profile.videos}</th>
                <th className="px-4 py-3">{t.admin.colRole}</th>
                <th className="px-4 py-3">{t.admin.colStatus}</th>
                <th className="px-4 py-3 text-right">{t.admin.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-[#0E1117]">
              {users.map((u) => {
                const isSelf = u.id === user.id;
                return (
                  <tr key={u.id} className="hover:bg-zinc-50/70 dark:hover:bg-[#141821]">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/channel/${encodeURIComponent(u.username)}`)}
                        className="flex items-center gap-2.5 text-left group"
                      >
                        <Avatar src={u.avatarUrl} name={u.displayName} size="sm" />
                        <div>
                          <p className="font-medium text-zinc-950 dark:text-zinc-100 group-hover:text-rose-600 dark:group-hover:text-rose-400">
                            {u.displayName} {isSelf && t.admin.you}
                          </p>
                          <p className="text-xs text-zinc-500">@{u.username}</p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {u.email}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-300">
                      {u.videoCount}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Role for ${u.username}`}
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) =>
                          void handleUpdateUser(u.id, { role: e.target.value as UserRole })
                        }
                        className="h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-transparent px-2 text-xs text-zinc-800 dark:text-zinc-200 disabled:opacity-50"
                      >
                        <option value="user" className="dark:bg-zinc-900">{t.admin.roleUser}</option>
                        <option value="creator" className="dark:bg-zinc-900">{t.admin.roleCreator}</option>
                        <option value="admin" className="dark:bg-zinc-900">{t.admin.roleAdmin}</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {u.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t.admin.active}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                          <Ban className="h-3.5 w-3.5" />
                          {t.admin.suspended}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateUser(u.id, {
                              status: u.status === 'active' ? 'suspended' : 'active',
                            })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            u.status === 'active'
                              ? 'border-zinc-200 dark:border-zinc-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                              : 'border-zinc-200 dark:border-zinc-700 text-emerald-700 dark:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {u.status === 'active' ? t.admin.suspend : t.admin.reactivate}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
