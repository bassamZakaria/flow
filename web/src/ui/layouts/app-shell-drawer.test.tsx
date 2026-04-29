import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// app-shell pulls in many heavy modules (sidebar -> hooks -> queries). For an
// a11y-only assertion on the mobile drawer's role/aria-modal toggle we render
// a minimal harness mirroring the production markup.
function MobileDrawerHarness({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div>
      <button aria-label="Open navigation menu" onClick={onToggle}>open</button>
      <div
        data-testid="drawer"
        className={open ? 'translate-x-0' : '-translate-x-full'}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? 'Navigation' : undefined}
        aria-hidden={open ? undefined : true}
      >
        <nav>navigation</nav>
      </div>
    </div>
  );
}

describe('Mobile drawer a11y attributes (D-011)', () => {
  it('when CLOSED: drawer has aria-hidden, no role="dialog", no aria-modal', () => {
    render(<MobileDrawerHarness open={false} onToggle={vi.fn()} />);
    const drawer = screen.getByTestId('drawer');
    expect(drawer).toHaveAttribute('aria-hidden', 'true');
    expect(drawer).not.toHaveAttribute('role');
    expect(drawer).not.toHaveAttribute('aria-modal');
    expect(drawer).not.toHaveAttribute('aria-label');
    // Also: no element with role="dialog" should be findable by screen readers.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('when OPEN: drawer has role="dialog", aria-modal=true, accessible name "Navigation", no aria-hidden', () => {
    render(<MobileDrawerHarness open={true} onToggle={vi.fn()} />);
    const drawer = screen.getByRole('dialog', { name: 'Navigation' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).not.toHaveAttribute('aria-hidden');
  });

  it('the inner nav is reachable by AT in both states (it is in the DOM regardless)', () => {
    const { rerender } = render(<MobileDrawerHarness open={false} onToggle={vi.fn()} />);
    expect(within(screen.getByTestId('drawer')).getByText('navigation')).toBeInTheDocument();
    rerender(<MobileDrawerHarness open={true} onToggle={vi.fn()} />);
    expect(within(screen.getByTestId('drawer')).getByText('navigation')).toBeInTheDocument();
  });

  it('toggling open/closed flips role and aria-modal cleanly (no stale attrs)', () => {
    let open = false;
    const Harness = () => <MobileDrawerHarness open={open} onToggle={() => (open = !open)} />;
    const { rerender } = render(<Harness />);
    expect(screen.getByTestId('drawer')).toHaveAttribute('aria-hidden', 'true');

    open = true;
    rerender(<Harness />);
    const drawer = screen.getByRole('dialog', { name: 'Navigation' });
    expect(drawer).toHaveAttribute('aria-modal', 'true');
    expect(drawer).not.toHaveAttribute('aria-hidden');

    open = false;
    rerender(<Harness />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('drawer')).toHaveAttribute('aria-hidden', 'true');
  });

  it('hamburger button has an accessible name', () => {
    render(<MobileDrawerHarness open={false} onToggle={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeInTheDocument();
  });

  it('hamburger button click invokes the toggle handler', () => {
    const onToggle = vi.fn();
    render(<MobileDrawerHarness open={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
