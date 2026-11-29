import { v4 as uuid } from 'uuid';
import { getProject, getProjectOwnerId, listPublishJobs, upsertPublishJob } from '../store.js';
import type { PublishJob } from '../types.js';
import { uploadToTiktok } from './tiktokService.js';
import { uploadToYoutube } from './youtubeService.js';

let schedulerTimer: NodeJS.Timeout | null = null;
const activeUploads = new Set<string>();

export async function executePublishJob(job: PublishJob): Promise<PublishJob> {
  if (activeUploads.has(job.id)) return job;
  activeUploads.add(job.id);

  const running = upsertPublishJob({ ...job, status: 'uploading', error: undefined });
  try {
    const project = getProject(job.projectId);
    if (!project) {
      throw new Error('Không tìm thấy dự án để đăng.');
    }
    const ownerId = job.ownerUserId || getProjectOwnerId(job.projectId) || '';
    if (!ownerId) {
      throw new Error('Không xác định được chủ sở hữu OAuth cho tác vụ đăng kênh này.');
    }

    if (job.platform === 'youtube') {
      const res = await uploadToYoutube(project, ownerId, {
        privacyStatus: job.privacyStatus,
        scheduledAt: job.scheduledAt,
      });
      return upsertPublishJob({
        ...running,
        status: 'published',
        remoteId: res.videoId,
        remoteUrl: res.url,
      });
    } else {
      const res = await uploadToTiktok(project, ownerId, {
        mode: job.tiktokMode || 'inbox_draft',
        privacyStatus: job.privacyStatus,
      });
      return upsertPublishJob({
        ...running,
        status: 'published',
        remoteId: res.publishId,
        remoteUrl: 'https://www.tiktok.com/creator-center/content',
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return upsertPublishJob({
      ...running,
      status: 'failed',
      error: message,
    });
  } finally {
    activeUploads.delete(job.id);
  }
}

export async function createAndMaybeRunPublishJob(input: {
  ownerUserId?: string;
  projectId: string;
  platform: 'youtube' | 'tiktok';
  mode: 'now' | 'schedule';
  scheduledAt?: string;
  privacyStatus: 'public' | 'unlisted' | 'private';
  tiktokMode?: 'inbox_draft' | 'direct_post';
}): Promise<PublishJob> {
  const project = getProject(input.projectId);
  if (!project) {
    throw new Error('Dự án không tồn tại.');
  }
  const resolvedOwner = input.ownerUserId || getProjectOwnerId(project.id) || undefined;
  const now = new Date().toISOString();
  const job: PublishJob = {
    id: uuid(),
    ownerUserId: resolvedOwner,
    projectId: project.id,
    projectTitle: project.seo?.youtubeTitle || project.title,
    platform: input.platform,
    mode: input.mode,
    scheduledAt: input.scheduledAt,
    status: 'scheduled',
    privacyStatus: input.privacyStatus,
    tiktokMode: input.tiktokMode,
    createdAt: now,
    updatedAt: now,
  };
  upsertPublishJob(job);

  if (input.mode === 'now') {
    return executePublishJob(job);
  }
  return job;
}

export function startPublishScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(async () => {
    const now = Date.now();
    const dueJobs = listPublishJobs().filter(
      (j) =>
        j.status === 'scheduled' &&
        j.scheduledAt &&
        new Date(j.scheduledAt).getTime() <= now &&
        !activeUploads.has(j.id),
    );
    for (const job of dueJobs) {
      await executePublishJob(job);
    }
  }, 30_000);
}
