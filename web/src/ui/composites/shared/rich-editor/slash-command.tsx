import { Extension, Editor, Range } from '@tiptap/core';
import Suggestion from '@tiptap/suggestion';
import { ReactRenderer } from '@tiptap/react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code2,
  Minus,
  Table as TableIcon,
  Image as ImageIcon,
  Youtube,
  Pilcrow,
} from 'lucide-react';
import { SuggestionItem, SuggestionList } from './suggestion-list';

interface SlashItem {
  title: string;
  subtitle: string;
  keywords: string[];
  icon: React.ReactNode;
  command: (editor: Editor, range: Range) => void;
}

const items: SlashItem[] = [
  {
    title: 'Text',
    subtitle: 'Plain paragraph',
    keywords: ['paragraph', 'text', 'p'],
    icon: <Pilcrow className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setParagraph().run(),
  },
  {
    title: 'Heading 1',
    subtitle: 'Large section heading',
    keywords: ['h1', 'title', 'heading'],
    icon: <Heading1 className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 1 }).run(),
  },
  {
    title: 'Heading 2',
    subtitle: 'Medium section heading',
    keywords: ['h2', 'heading'],
    icon: <Heading2 className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 2 }).run(),
  },
  {
    title: 'Heading 3',
    subtitle: 'Small section heading',
    keywords: ['h3', 'heading'],
    icon: <Heading3 className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setNode('heading', { level: 3 }).run(),
  },
  {
    title: 'Bullet list',
    subtitle: 'Unordered list',
    keywords: ['bullet', 'ul', 'list'],
    icon: <List className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleBulletList().run(),
  },
  {
    title: 'Numbered list',
    subtitle: 'Ordered list',
    keywords: ['ordered', 'ol', 'numbered', 'list'],
    icon: <ListOrdered className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleOrderedList().run(),
  },
  {
    title: 'Checklist',
    subtitle: 'Tasks with checkboxes',
    keywords: ['todo', 'task', 'check', 'checklist'],
    icon: <ListChecks className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleTaskList().run(),
  },
  {
    title: 'Quote',
    subtitle: 'Blockquote',
    keywords: ['quote', 'blockquote'],
    icon: <Quote className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleBlockquote().run(),
  },
  {
    title: 'Code block',
    subtitle: 'Monospace block',
    keywords: ['code', 'pre', 'codeblock'],
    icon: <Code2 className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).toggleCodeBlock().run(),
  },
  {
    title: 'Divider',
    subtitle: 'Horizontal rule',
    keywords: ['divider', 'hr', 'line', 'separator'],
    icon: <Minus className="h-3.5 w-3.5" />,
    command: (editor, range) => editor.chain().focus().deleteRange(range).setHorizontalRule().run(),
  },
  {
    title: 'Table',
    subtitle: '3×3 table',
    keywords: ['table', 'grid'],
    icon: <TableIcon className="h-3.5 w-3.5" />,
    command: (editor, range) =>
      editor.chain().focus().deleteRange(range).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    title: 'Image',
    subtitle: 'Insert from URL',
    keywords: ['image', 'img', 'picture'],
    icon: <ImageIcon className="h-3.5 w-3.5" />,
    command: (editor, range) => {
      const url = window.prompt('Image URL');
      if (!url) return;
      editor.chain().focus().deleteRange(range).setImage({ src: url }).run();
    },
  },
  {
    title: 'YouTube',
    subtitle: 'Embed YouTube video',
    keywords: ['youtube', 'video', 'embed'],
    icon: <Youtube className="h-3.5 w-3.5" />,
    command: (editor, range) => {
      const url = window.prompt('YouTube URL');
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

export const SlashCommand = Extension.create({
  name: 'slashCommand',
  addOptions() {
    return {
      suggestion: {
        char: '/',
        startOfLine: false,
        command: ({ editor, range, props }: any) => {
          props.command(editor, range);
        },
      },
    };
  },
  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        items: ({ query }: { query: string }) => {
          const q = query.toLowerCase();
          return items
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
