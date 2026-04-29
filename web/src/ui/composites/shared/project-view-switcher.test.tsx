import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProjectViewSwitcher } from './project-view-switcher';

const PROJECT_UUID = '11111111-1111-1111-1111-111111111111';

function renderAt(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ProjectViewSwitcher projectUuid={PROJECT_UUID} />
    </MemoryRouter>,
  );
}

describe('ProjectViewSwitcher — accessible labels (D-010)', () => {
  const expected = ['Board', 'List', 'Calendar', 'Gantt', 'Mind Map'];

  it.each(expected)('every tab has an accessible name "%s" via aria-label (mobile-safe)', (label) => {
    renderAt(`/board/${PROJECT_UUID}`);
    expect(screen.getByRole('tab', { name: label })).toBeInTheDocument();
  });

  it('every tab also has a `title` attribute as a tooltip fallback', () => {
    renderAt(`/board/${PROJECT_UUID}`);
    for (const label of expected) {
      const tab = screen.getByRole('tab', { name: label });
      expect(tab).toHaveAttribute('title', label);
    }
  });

  it('the tab matching the current URL is marked aria-selected', () => {
    renderAt(`/list/${PROJECT_UUID}`);
    expect(screen.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Board' })).toHaveAttribute('aria-selected', 'false');
  });

  it('icons inside tabs are aria-hidden so they do not duplicate the accessible name', () => {
    const { container } = renderAt(`/board/${PROJECT_UUID}`);
    const svgs = container.querySelectorAll('a[role="tab"] svg');
    expect(svgs.length).toBeGreaterThan(0);
    svgs.forEach((svg) => expect(svg).toHaveAttribute('aria-hidden', 'true'));
  });

  it('every tab links to the same project under a different view path', () => {
    renderAt(`/board/${PROJECT_UUID}`);
    for (const [label, path] of [
      ['Board', 'board'],
      ['List', 'list'],
      ['Calendar', 'calendar'],
      ['Gantt', 'gantt'],
      ['Mind Map', 'mindmap'],
    ] as const) {
      const tab = screen.getByRole('tab', { name: label });
      expect(tab).toHaveAttribute('href', `/${path}/${PROJECT_UUID}`);
    }
  });

  it('renders 5 tabs (no duplicates, no missing entries)', () => {
    renderAt(`/board/${PROJECT_UUID}`);
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });
});
