import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BulkActionBar } from './bulk-action-bar';

const handlers = () => ({
  onSetStatus: vi.fn(),
  onSetPriority: vi.fn(),
  onDelete: vi.fn(),
  onClear: vi.fn(),
});

describe('BulkActionBar', () => {
  it('renders nothing when count is 0', () => {
    const h = handlers();
    const { container } = render(
      <BulkActionBar count={0} pending={false} {...h} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('shows the selected count and a Clear button when count >= 1', () => {
    const h = handlers();
    render(<BulkActionBar count={3} pending={false} {...h} />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/selected/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /clear selection/i }));
    expect(h.onClear).toHaveBeenCalledTimes(1);
  });

  it('disables the Status / Priority triggers while pending', () => {
    const h = handlers();
    render(<BulkActionBar count={2} pending {...h} />);
    const statusButton = screen.getByRole('button', { name: /status/i });
    const priorityButton = screen.getByRole('button', { name: /priority/i });
    expect(statusButton).toBeDisabled();
    expect(priorityButton).toBeDisabled();
  });
});
