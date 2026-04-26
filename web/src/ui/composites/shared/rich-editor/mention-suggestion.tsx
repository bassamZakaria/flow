import { ReactRenderer } from '@tiptap/react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import { User } from '@/core/types/domain';
import { SuggestionItem, SuggestionList } from './suggestion-list';

export function buildMentionSuggestion(getUsers: () => User[]) {
  return {
    char: '@',
    items: ({ query }: { query: string }) => {
      const users = getUsers();
      const q = query.toLowerCase();
      return users
        .filter((u) => {
          const full = `${u.firstName} ${u.lastName}`.toLowerCase();
          return !q || full.includes(q) || u.email.toLowerCase().includes(q);
        })
        .slice(0, 8)
        .map((u) => ({
          id: u.uuid,
          label: `${u.firstName} ${u.lastName}`.trim() || u.email,
          email: u.email,
        }));
    },
    render: () => {
      let component: ReactRenderer | null = null;
      let popup: TippyInstance[] | null = null;

      return {
        onStart: (props: any) => {
          const items: SuggestionItem[] = props.items.map((it: any) => ({
            id: it.id,
            title: it.label,
            subtitle: it.email,
            onSelect: () => {},
          }));
          component = new ReactRenderer(SuggestionList, {
            props: {
              items,
              command: (item: SuggestionItem) => {
                const idx = items.findIndex((i) => i.id === item.id);
                props.command({ id: props.items[idx].id, label: props.items[idx].label });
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
          const items: SuggestionItem[] = props.items.map((it: any) => ({
            id: it.id,
            title: it.label,
            subtitle: it.email,
            onSelect: () => {},
          }));
          component?.updateProps({
            items,
            command: (item: SuggestionItem) => {
              const idx = items.findIndex((i) => i.id === item.id);
              props.command({ id: props.items[idx].id, label: props.items[idx].label });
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
    },
  };
}
