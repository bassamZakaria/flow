import { useEditor, EditorContent, Editor } from '@tiptap/react';
import { Icon } from '@/ui/atoms';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Highlight from '@tiptap/extension-highlight';
import { TextStyle, Color } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Mention from '@tiptap/extension-mention';
import CharacterCount from '@tiptap/extension-character-count';
import Dropcursor from '@tiptap/extension-dropcursor';
import Typography from '@tiptap/extension-typography';
import Youtube from '@tiptap/extension-youtube';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import { marked } from 'marked';
import TurndownService from 'turndown';
import { useEffect, useMemo, useRef } from 'react';
import { User } from '@/core/types/domain';
import { graphColors, richTextHighlightColors, richTextTextColors } from '@/ui/tokens';
import { escapeHtml, isSafeUrl, sanitizeHtml } from '@/core/utils/sanitize';
import { useUsers } from '@/core/hooks/use-users';
import { useUploadAttachment } from '@/core/hooks/use-attachments';
import { SlashCommand } from './rich-editor/slash-command';
import { buildMentionSuggestion } from './rich-editor/mention-suggestion';
import { usePrompt } from './confirm-dialog';

type PromptFn = ReturnType<typeof usePrompt>;

interface RichTextEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  minHeight?: number;
  dataCy?: string;
  /** If provided, image paste/drop uploads go to this task's attachments. */
  taskUuid?: string;
}

marked.setOptions({ gfm: true, breaks: true });

function createTurndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  });
  td.addRule('strikethrough', {
    filter: ['s', 'del', 'strike'] as any,
    replacement: (content) => `~~${content}~~`,
  });
  td.addRule('taskListItem', {
    filter: (node) =>
      node.nodeName === 'LI' &&
      (node as HTMLElement).getAttribute('data-type') === 'taskItem',
    replacement: (content, node) => {
      const checked = (node as HTMLElement).getAttribute('data-checked') === 'true';
      const trimmed = content.replace(/^\n+|\n+$/g, '').replace(/\n/g, ' ');
      return `- [${checked ? 'x' : ' '}] ${trimmed}\n`;
    },
  });
  td.addRule('taskList', {
    filter: (node) =>
      node.nodeName === 'UL' &&
      (node as HTMLElement).getAttribute('data-type') === 'taskList',
    replacement: (content) => `\n${content.trim()}\n\n`,
  });
  td.addRule('mention', {
    filter: (node) =>
      node.nodeName === 'SPAN' && (node as HTMLElement).getAttribute('data-type') === 'mention',
    replacement: (_content, node) => {
      const el = node as HTMLElement;
      const id = el.getAttribute('data-id') ?? '';
      const label = el.getAttribute('data-label') ?? el.textContent ?? '';
      return `@[${label}](user:${id})`;
    },
  });
  td.addRule('iframe', {
    filter: 'iframe' as any,
    replacement: (_content, node) => {
      const src = (node as HTMLElement).getAttribute('src') ?? '';
      return src ? `\n[embed](${src})\n` : '';
    },
  });
  return td;
}

/** Turn stored markdown-ish mention syntax back into TipTap mention HTML before parsing. */
function preprocessMarkdown(md: string): string {
  return md.replace(/@\[([^\]]+)\]\(user:([^)]+)\)/g, (_m, label: string, id: string) => {
    const safeLabel = escapeHtml(label);
    const safeId = escapeHtml(id);
    return `<span data-type="mention" data-id="${safeId}" data-label="${safeLabel}">@${safeLabel}</span>`;
  });
}

function markdownToHtml(md: string): string {
  if (!md) return '';
  const rendered = marked.parse(preprocessMarkdown(md), { async: false }) as string;
  return sanitizeHtml(rendered);
}

function htmlToMarkdown(html: string, td: TurndownService): string {
  if (!html || html === '<p></p>') return '';
  return td.turndown(html).trim();
}

const editorClass =
  'tiptap px-3 py-2 focus:outline-none text-slate-700 dark:text-slate-200';

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Type / for commands, @ to mention...',
  autoFocus,
  minHeight = 140,
  dataCy,
  taskUuid,
}: RichTextEditorProps) {
  const turndown = useMemo(() => createTurndown(), []);
  const { data: usersData } = useUsers();
  const users = (usersData ?? []) as User[];
  const usersRef = useRef<User[]>(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const promptDialog = usePrompt();
  const promptRef = useRef(promptDialog);
  useEffect(() => {
    promptRef.current = promptDialog;
  }, [promptDialog]);
  const stablePrompt = useRef<PromptFn>(((options) => promptRef.current(options))).current;

  const uploadAttachment = useUploadAttachment();

  const initialHtml = useMemo(() => markdownToHtml(value), []);
  const lastValueRef = useRef<string>(value);

  const handleUpload = async (file: File): Promise<string | null> => {
    if (!taskUuid) {
      // Fallback: local object URL (not persisted across reload, but lets user preview)
      return URL.createObjectURL(file);
    }
    try {
      const att = await uploadAttachment.mutateAsync({ taskUuid, file });
      return (att as any).url ?? null;
    } catch {
      return null;
    }
  };

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Subscript,
      Superscript,
      Typography,
      Dropcursor.configure({ color: graphColors.brandFallback, width: 2 }),
      Highlight.configure({ multicolor: true }),
      TextStyle,
      Color,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        protocols: ['http', 'https', 'mailto', 'tel'],
        validate: (href) => isSafeUrl(href),
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === 'heading') return 'Heading';
          return placeholder;
        },
        includeChildren: true,
      }),
      Image.configure({ inline: false, allowBase64: false, HTMLAttributes: { class: 'rounded-md' } }),
      Table.configure({ resizable: true, HTMLAttributes: { class: 'tiptap-table' } }),
      TableRow,
      TableHeader,
      TableCell,
      Youtube.configure({ controls: true, nocookie: true, HTMLAttributes: { class: 'rounded-md' } }),
      Mention.configure({
        HTMLAttributes: { class: 'mention' },
        renderHTML: ({ options, node }) =>
          [
            'span',
            {
              'data-type': 'mention',
              'data-id': node.attrs.id,
              'data-label': node.attrs.label ?? node.attrs.id,
              class: options.HTMLAttributes.class,
            },
            `@${node.attrs.label ?? node.attrs.id}`,
          ] as any,
        suggestion: buildMentionSuggestion(() => usersRef.current),
      }),
      SlashCommand.configure({ prompt: stablePrompt }),
      CharacterCount,
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class: editorClass,
        'data-cy': dataCy ?? '',
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        files.forEach(async (file) => {
          const url = await handleUpload(file);
          if (!url) return;
          const { schema } = view.state;
          const node = schema.nodes.image.create({ src: url });
          const tr = view.state.tr.replaceSelectionWith(node);
          view.dispatch(tr);
        });
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        files.forEach(async (file) => {
          const url = await handleUpload(file);
          if (!url) return;
          const { schema } = view.state;
          const coordinates = view.posAtCoords({ left: event.clientX, top: event.clientY });
          if (!coordinates) return;
          const node = schema.nodes.image.create({ src: url });
          const tr = view.state.tr.insert(coordinates.pos, node);
          view.dispatch(tr);
        });
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const md = htmlToMarkdown(editor.getHTML(), turndown);
      lastValueRef.current = md;
      onChange(md);
    },
    autofocus: autoFocus ? 'end' : false,
  });

  useEffect(() => {
    if (!editor) return;
    if (value === lastValueRef.current) return;
    lastValueRef.current = value;
    editor.commands.setContent(markdownToHtml(value), { emitUpdate: false });
  }, [editor, value]);

  if (!editor) return null;

  return (
    <div className="rounded-md border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-800 focus-within:border-brand dark:focus-within:border-brand">
      <Toolbar editor={editor} onUpload={handleUpload} prompt={stablePrompt} />
      <BubbleMenu
        editor={editor}
        shouldShow={({ editor, from, to }: { editor: Editor; from: number; to: number }) =>
          from !== to && !editor.isActive('image') && !editor.isActive('codeBlock')
        }
      >
        <BubbleToolbar editor={editor} prompt={stablePrompt} />
      </BubbleMenu>
      <div style={{ minHeight }}>
        <EditorContent editor={editor} />
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-3 py-1 text-2xs text-slate-400 dark:border-slate-700 dark:text-slate-500">
        <span>{editor.storage.characterCount.words()} words</span>
        <span>{editor.storage.characterCount.characters()} chars</span>
      </div>
    </div>
  );
}

function Toolbar({ editor, onUpload, prompt }: { editor: Editor; onUpload: (f: File) => Promise<string | null>; prompt: PromptFn }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 px-1.5 py-1 dark:border-slate-600">
      <ToolButton label="Bold (⌘B)" onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} icon={<Icon name="Bold" className="h-3.5 w-3.5" />} />
      <ToolButton label="Italic (⌘I)" onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} icon={<Icon name="Italic" className="h-3.5 w-3.5" />} />
      <ToolButton label="Underline (⌘U)" onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} icon={<Icon name="Underline" className="h-3.5 w-3.5" />} />
      <ToolButton label="Strikethrough" onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} icon={<Icon name="Strikethrough" className="h-3.5 w-3.5" />} />
      <HighlightButton editor={editor} />
      <ColorButton editor={editor} />
      <Divider />
      <ToolButton label="Heading 1" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive('heading', { level: 1 })} icon={<Icon name="Heading1" className="h-3.5 w-3.5" />} />
      <ToolButton label="Heading 2" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} icon={<Icon name="Heading2" className="h-3.5 w-3.5" />} />
      <ToolButton label="Heading 3" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })} icon={<Icon name="Heading3" className="h-3.5 w-3.5" />} />
      <Divider />
      <ToolButton label="Align left" onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} icon={<Icon name="AlignLeft" className="h-3.5 w-3.5" />} />
      <ToolButton label="Align center" onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} icon={<Icon name="AlignCenter" className="h-3.5 w-3.5" />} />
      <ToolButton label="Align right" onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} icon={<Icon name="AlignRight" className="h-3.5 w-3.5" />} />
      <Divider />
      <ToolButton label="Bullet list" onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} icon={<Icon name="List" className="h-3.5 w-3.5" />} />
      <ToolButton label="Ordered list" onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} icon={<Icon name="ListOrdered" className="h-3.5 w-3.5" />} />
      <ToolButton label="Checklist" onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} icon={<Icon name="ListChecks" className="h-3.5 w-3.5" />} />
      <Divider />
      <ToolButton label="Quote" onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} icon={<Icon name="Quote" className="h-3.5 w-3.5" />} />
      <ToolButton label="Inline code" onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} icon={<Icon name="Code" className="h-3.5 w-3.5" />} />
      <ToolButton label="Code block" onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} icon={<Icon name="Code2" className="h-3.5 w-3.5" />} />
      <ToolButton label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()} icon={<Icon name="Minus" className="h-3.5 w-3.5" />} />
      <Divider />
      <ToolButton label="Link (⌘K)" onClick={() => promptLink(editor, prompt)} active={editor.isActive('link')} icon={<Icon name="Link" className="h-3.5 w-3.5" />} />
      <ToolButton
        label="Image"
        onClick={() => fileInputRef.current?.click()}
        icon={<Icon name="Image" className="h-3.5 w-3.5" />}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const url = await onUpload(file);
          if (url) editor.chain().focus().setImage({ src: url }).run();
          e.target.value = '';
        }}
      />
      <ToolButton
        label="Insert table"
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        icon={<Icon name="Table" className="h-3.5 w-3.5" />}
      />
      <div className="ml-auto flex items-center gap-0.5">
        <ToolButton label="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} icon={<Icon name="Undo2" className="h-3.5 w-3.5" />} />
        <ToolButton label="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} icon={<Icon name="Redo2" className="h-3.5 w-3.5" />} />
      </div>
    </div>
  );
}

function BubbleToolbar({ editor, prompt }: { editor: Editor; prompt: PromptFn }) {
  if (editor.isActive('table')) {
    return (
      <div className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-600 dark:bg-slate-800">
        <MiniBtn label="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>+Row</MiniBtn>
        <MiniBtn label="Add col" onClick={() => editor.chain().focus().addColumnAfter().run()}>+Col</MiniBtn>
        <MiniBtn label="Del row" onClick={() => editor.chain().focus().deleteRow().run()}>−Row</MiniBtn>
        <MiniBtn label="Del col" onClick={() => editor.chain().focus().deleteColumn().run()}>−Col</MiniBtn>
        <MiniBtn label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
          <Icon name="Trash2" className="h-3 w-3" />
        </MiniBtn>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-600 dark:bg-slate-800">
      <ToolButton label="Bold" onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} icon={<Icon name="Bold" className="h-3.5 w-3.5" />} />
      <ToolButton label="Italic" onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} icon={<Icon name="Italic" className="h-3.5 w-3.5" />} />
      <ToolButton label="Underline" onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} icon={<Icon name="Underline" className="h-3.5 w-3.5" />} />
      <ToolButton label="Strike" onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} icon={<Icon name="Strikethrough" className="h-3.5 w-3.5" />} />
      <ToolButton label="Code" onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} icon={<Icon name="Code" className="h-3.5 w-3.5" />} />
      <ToolButton label="Link" onClick={() => promptLink(editor, prompt)} active={editor.isActive('link')} icon={<Icon name="Link" className="h-3.5 w-3.5" />} />
      <ToolButton label="Highlight" onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive('highlight')} icon={<Icon name="Highlighter" className="h-3.5 w-3.5" />} />
    </div>
  );
}

function MiniBtn({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded px-1.5 py-0.5 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
    >
      {children}
    </button>
  );
}

function HighlightButton({ editor }: { editor: Editor }) {
  const colors = richTextHighlightColors;
  return (
    <div className="relative group">
      <ToolButton
        label="Highlight"
        onClick={() => editor.chain().focus().toggleHighlight().run()}
        active={editor.isActive('highlight')}
        icon={<Icon name="Highlighter" className="h-3.5 w-3.5" />}
      />
      <div className="absolute left-0 top-full z-10 mt-1 hidden gap-1 rounded-md border border-slate-200 bg-white p-1 shadow-lg group-hover:flex dark:border-slate-600 dark:bg-slate-800">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Highlight ${c}`}
            onClick={() => editor.chain().focus().toggleHighlight({ color: c }).run()}
            className="h-5 w-5 shrink-0 rounded border border-slate-200 dark:border-slate-600"
            style={{ background: c }}
          />
        ))}
        <button
          type="button"
          aria-label="Clear highlight"
          onClick={() => editor.chain().focus().unsetHighlight().run()}
          className="rounded px-1 text-xs text-slate-500"
        >
          ×
        </button>
      </div>
    </div>
  );
}

function ColorButton({ editor }: { editor: Editor }) {
  const colors = richTextTextColors;
  return (
    <div className="relative group">
      <button
        type="button"
        aria-label="Text color"
        title="Text color"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
      >
        <span className="font-bold text-xs">A</span>
      </button>
      <div className="absolute left-0 top-full z-10 mt-1 hidden gap-1 rounded-md border border-slate-200 bg-white p-1 shadow-lg group-hover:flex dark:border-slate-600 dark:bg-slate-800">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Color ${c}`}
            onClick={() => editor.chain().focus().setColor(c).run()}
            className="h-5 w-5 shrink-0 rounded border border-slate-200 dark:border-slate-600"
            style={{ background: c }}
          />
        ))}
        <button
          type="button"
          aria-label="Clear color"
          onClick={() => editor.chain().focus().unsetColor().run()}
          className="rounded px-1 text-xs text-slate-500"
        >
          ×
        </button>
      </div>
    </div>
  );
}

async function promptLink(editor: Editor, prompt: PromptFn) {
  const prev = editor.getAttributes('link').href as string | undefined;
  const url = await prompt({
    title: prev ? 'Edit link' : 'Insert link',
    label: 'URL',
    placeholder: 'https://…',
    defaultValue: prev ?? 'https://',
    confirmLabel: 'Save',
  });
  if (url === null) return;
  if (url === '') {
    editor.chain().focus().unsetLink().run();
    return;
  }
  if (!isSafeUrl(url)) return;
  editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
}

interface ToolButtonProps {
  label: string;
  onClick: () => void;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}

function ToolButton({ label, onClick, icon, active, disabled }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-600 transition-colors dark:text-slate-300 ${
        active
          ? 'bg-brand/10 text-brand dark:bg-brand/20'
          : 'hover:bg-slate-100 dark:hover:bg-slate-700'
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {icon}
    </button>
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-600" aria-hidden />;
}
