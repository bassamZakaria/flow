import { useRef, useState, DragEvent, ChangeEvent } from 'react';
import { Paperclip, Trash2, Upload } from 'lucide-react';
import { TaskAttachment } from '@/core/types/domain';
import {
  useAttachments,
  useUploadAttachment,
  useDeleteAttachment,
} from '@/core/hooks/use-attachments';
import { useUsers } from '@/core/hooks/use-users';
import { Button } from '@/ui/primitives/button';
import { Spinner } from '@/ui/components/shared/spinner';

interface Props {
  taskUuid: string;
}

const MAX_UPLOAD_MB = 25;
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

const API_ORIGIN = (() => {
  const raw = import.meta.env.VITE_API_URL ?? '/api/v1';
  if (raw.startsWith('http')) {
    try {
      return new URL(raw).origin;
    } catch {
      return '';
    }
  }
  return '';
})();

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

function validateFile(file: File): string | null {
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File exceeds ${MAX_UPLOAD_MB} MB limit`;
  }
  return null;
}

function buildDownloadHref(fileUrl: string): string {
  if (/^https?:\/\//i.test(fileUrl)) return fileUrl;
  if (!API_ORIGIN) return fileUrl;
  return `${API_ORIGIN}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
}

export function AttachmentsSection({ taskUuid }: Props) {
  const { data: attachments, isLoading } = useAttachments(taskUuid);
  const upload = useUploadAttachment();
  const remove = useDeleteAttachment();
  const { data: usersData } = useUsers();
  const firstUser = (usersData?.items ?? [])[0];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const file = files[0];
    const err = validateFile(file);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    upload.mutate({ taskUuid, file, uploaderUuid: firstUser?.uuid });
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    handleFiles(e.target.files);
    e.target.value = '';
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    handleFiles(e.dataTransfer.files);
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  }

  function onDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
  }

  const list = attachments ?? [];

  return (
    <div data-cy="attachments-section">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Paperclip size={12} />
          Attachments
          {list.length > 0 && (
            <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:bg-slate-600 dark:text-slate-300">
              {list.length}
            </span>
          )}
        </div>
      </div>

      {/* Drop zone / choose file */}
      <div
        data-cy="attachments-dropzone"
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        className={`mb-2 flex items-center justify-center gap-3 rounded-md border border-dashed p-3 text-xs transition-colors ${
          dragActive
            ? 'border-brand-400 bg-brand-50 dark:border-brand-500 dark:bg-brand-900/20'
            : 'border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-700/30'
        }`}
      >
        <Upload size={14} className="shrink-0 text-slate-400" />
        <span className="truncate text-slate-500 dark:text-slate-400">
          Drop a file here, or
        </span>
        <label>
          <input
            ref={fileInputRef}
            data-cy="attachments-file-input"
            type="file"
            className="hidden"
            onChange={onInputChange}
            disabled={upload.isPending}
          />
          <Button
            size="sm"
            variant="secondary"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={upload.isPending}
            className="shrink-0 whitespace-nowrap"
            data-cy="attachments-choose-file"
          >
            {upload.isPending ? 'Uploading…' : 'Choose file'}
          </Button>
        </label>
        <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
          up to {MAX_UPLOAD_MB} MB
        </span>
      </div>

      {validationError && (
        <div
          data-cy="attachments-error"
          className="mb-2 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
        >
          {validationError}
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="py-4"><Spinner size="sm" /></div>
      ) : list.length > 0 ? (
        <ul className="space-y-1" data-cy="attachments-list">
          {list.map((att) => (
            <AttachmentRow
              key={att.uuid}
              attachment={att}
              onDelete={() => remove.mutate({ uuid: att.uuid, taskUuid })}
              deleting={remove.isPending}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-md border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-600 dark:text-slate-500">
          No attachments yet
        </div>
      )}
    </div>
  );
}

function AttachmentRow({
  attachment,
  onDelete,
  deleting,
}: {
  attachment: TaskAttachment;
  onDelete: () => void;
  deleting: boolean;
}) {
  const uploaderName = attachment.uploadedBy
    ? `${attachment.uploadedBy.firstName} ${attachment.uploadedBy.lastName}`
    : 'Unknown';
  return (
    <li
      data-cy="attachment-row"
      className="group flex items-center gap-2 rounded-md border border-slate-100 px-2 py-1.5 text-sm hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
    >
      <Paperclip size={14} className="shrink-0 text-slate-400" />
      <a
        href={buildDownloadHref(attachment.fileUrl)}
        target="_blank"
        rel="noopener noreferrer"
        className="min-w-0 flex-1 truncate text-brand-600 hover:underline dark:text-brand-400"
        data-cy="attachment-link"
        title={attachment.fileName}
      >
        {attachment.fileName}
      </a>
      <span className="shrink-0 text-xs text-slate-400">{formatBytes(attachment.fileSize)}</span>
      <span className="shrink-0 text-xs text-slate-400">
        {uploaderName} · {timeAgo(attachment.createdAt)}
      </span>
      <button
        onClick={onDelete}
        disabled={deleting}
        aria-label={`Delete ${attachment.fileName}`}
        data-cy="attachment-delete"
        className="shrink-0 rounded p-1 text-slate-300 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
      >
        <Trash2 size={12} />
      </button>
    </li>
  );
}
