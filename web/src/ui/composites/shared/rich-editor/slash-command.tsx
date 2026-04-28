import { Extension, Editor, Range } from '@tiptap/core';
import { Icon } from '@/ui/atoms';
import Suggestion from '@tiptap/suggestion';
import { ReactRenderer } from '@tiptap/react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import { SuggestionItem, SuggestionList } from './suggestion-list';
import type { PromptOptions } from '@/core/dialogs/confirm-context';

export type SlashCommandPromptFn = (options: PromptOptions) => Promise<string | null>;

interface SlashItem {
  title: string;
  subtitle: string;
  keywords: string[];
  icon: React.ReactNode;
  command: (editor: Editor, range: Range) => void;
}

function buildItems(prompt: SlashCommandPromptFn): SlashItem[] {
  return [
  {
    title: 'Text',
    subtitle: 'Plain paragraph',
    keywords: ['paragraph', 'text', 'p'],
    icon: <Icon name="Pilcrow" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setParagraph().run(),
  },
  {
    title: 'Heading 1',
    subtitle: 'Large section heading',
    keywords: ['h1', 'title', 'heading'],
    icon: <Icon name="Heading1" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 1 }).run(),
  },
  {
    title: 'Heading 2',
    subtitle: 'Medium section heading',
    keywords: ['h2', 'heading'],
    icon: <Icon name="Heading2" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 2 }).run(),
  },
  {
    title: 'Heading 3',
    subtitle: 'Small section heading',
    keywords: ['h3', 'heading'],
    icon: <Icon name="Heading3" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 3 }).run(),
  },
  {
    title: 'Bullet list',
    subtitle: 'Unordered list',
    keywords: ['bullet', 'ul', 'list'],
    icon: <Icon name="List" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    title: 'Numbered list',
    subtitle: 'Ordered list',
    keywords: ['ordered', 'ol', 'numbered', 'list'],
    icon: <Icon name="ListOrdered" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    title: 'Checklist',
    subtitle: 'Tasks with checkboxes',
    keywords: ['todo', 'task', 'check', 'checklist'],
    icon: <Icon name="ListChecks" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    title: 'Quote',
    subtitle: 'Blockquote',
    keywords: ['quote', 'blockquote'],
    icon: <Icon name="Quote" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    title: 'Code block',
    subtitle: 'Monospace block',
    keywords: ['code', 'pre', 'codeblock'],
    icon: <Icon name="Code2" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
  },
  {
    title: 'Divider',
    subtitle: 'Horizontal rule',
    keywords: ['divider', 'hr', 'line', 'separator'],
    icon: <Icon name="Minus" className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    title: 'Table',
    subtitle: '3×3 table',
    keywords: ['table', 'grid'],
    icon: <Icon name="Table" className="h-3.5 w-3.5" />,
    command: (editor, range) =>
      editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    title: 'Image',
    subtitle: 'Insert from URL',
    keywords: ['image', 'img', 'picture'],
    icon: <Icon name="Image" className="h-3.5 w-3.5" />,
    command: async (editor, range) => {
      const url = await prompt({
        title: 'Insert image',
        label: 'Image URL',
        placeholder: 'https://…',
        required: true,
      });
      if (!url) return;
      editor.chain().focus().deleteRange(range).setImage({ src: url }).run();
    },
  },
  {
    title: 'YouTube',
    subtitle: 'Embed YouTube video',
    keywords: ['youtube', 'video', 'embed'],
    icon: <Icon name="Youtube" className="h-3.5 w-3.5" />,
    command: async (editor, range) => {
      const url = await prompt({
        title: 'Embed YouTube video',
        label: 'YouTube URL',
        placeholder: 'https://www.youtube.com/watch?v=…',
        required: true,
      });
      if (!url) return;
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .setYoutubeVideo({ src: url, width: 560, height: 315 })
        .run();
    },
  },
  ];
}

export interface SlashCommandOptions {
  prompt: SlashCommandPromptFn;
  suggestion: {
    char: string;
    startOfLine: boolean;
    command: (args: { editor: Editor; range: Range; props: SlashItem }) => void;
  };
}

export const SlashCommand = Extension.create<SlashCommandOptions>({
  name: 'slashCommand',
  addOptions() {
    return {
      prompt: () =>
        Promise.reject(new Error('SlashCommand: configure with a prompt function')),
      suggestion: {
        char: '/',
        startOfLine: false,
        command: ({ editor, range, props }) => {
          props.command(editor, range);
        },
      },
    };
  },
  addProseMirrorPlugins() {
    const allItems = buildItems(this.options.prompt);
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        items: ({ query }: { query: string }) => {
          const q = query.toLowerCase();
          return allItems
            .filter((it) =>
              !q
                ? true
                : it.title.toLowerCase().includes(q) ||
                  it.keywords.some((k) => k.includes(q)),
            )
            .slice(0, 10);
        },
        render: renderSuggestion,
      }),
    ];
  },
});

function renderSuggestion() {
  let component: ReactRenderer | null = null;
  let popup: TippyInstance[] | null = null;

  return {
    onStart: (props: any) => {
      const suggestionItems: SuggestionItem[] = props.items.map((it: SlashItem, idx: number) => ({
        id: `${it.title}-${idx}`,
        title: it.title,
        subtitle: it.subtitle,
        icon: it.icon,
        onSelect: () => {},
      }));
      component = new ReactRenderer(SuggestionList, {
        props: {
          items: suggestionItems,
          command: (item: SuggestionItem) => {
            const idx = suggestionItems.findIndex((i) => i.id === item.id);
            props.command(props.items[idx]);
          },
        },
        editor: props.editor,
      });
      if (!props.clientRect) return;
      popup = tippy('body', {
        getReferenceClientRect: props.clientRect,
        appendTo: () => document.body,
        content: component.element,
        showOnCreate: true,
        interactive: true,
        trigger: 'manual',
        placement: 'bottom-start',
      });
    },
    onUpdate(props: any) {
      const suggestionItems: SuggestionItem[] = props.items.map((it: SlashItem, idx: number) => ({
        id: `${it.title}-${idx}`,
        title: it.title,
        subtitle: it.subtitle,
        icon: it.icon,
        onSelect: () => {},
      }));
      component?.updateProps({
        items: suggestionItems,
        command: (item: SuggestionItem) => {
          const idx = suggestionItems.findIndex((i) => i.id === item.id);
          props.command(props.items[idx]);
        },
      });
      if (!props.clientRect) return;
      popup?.[0]?.setProps({ getReferenceClientRect: props.clientRect });
    },
    onKeyDown(props: any) {
      if (props.event.key === 'Escape') {
        popup?.[0]?.hide();
        return true;
      }
      return (component?.ref as any)?.onKeyDown(props);
    },
    onExit() {
      popup?.[0]?.destroy();
      component?.destroy();
    },
  };
}
