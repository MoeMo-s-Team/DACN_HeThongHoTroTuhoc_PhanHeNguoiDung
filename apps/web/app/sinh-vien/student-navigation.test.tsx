import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudentNavigation } from './student-navigation';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('../auth/auth-context', () => ({ useAuth: () => ({ logout: vi.fn() }) }));

describe('StudentNavigation', () => {
  afterEach(cleanup);

  it('provides a keyboard-operable mobile disclosure and retains the active route', () => {
    render(<StudentNavigation currentPath="/sinh-vien/ke-hoach-hoc-tap" />);
    const toggle = screen.getByRole('button', { name: 'Mở menu học tập' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Thu gọn menu học tập' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Kế hoạch học tập' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Tổng quan' })).not.toHaveAttribute('aria-current');
  });

  it('provides a dedicated active link to Quiz history', () => {
    render(<StudentNavigation currentPath="/sinh-vien/lich-su-quiz" />);
    expect(screen.getByRole('link', { name: 'Lịch sử Quiz' })).toHaveAttribute('aria-current', 'page');
  });

  it('closes on Escape from the menu and returns focus to the toggle', () => {
    render(<StudentNavigation currentPath="/sinh-vien/ke-hoach-hoc-tap" />);
    const toggle = screen.getByRole('button', { name: 'Mở menu học tập' });
    fireEvent.click(toggle);
    const navigation = screen.getByRole('navigation', { name: 'Điều hướng Student' });
    fireEvent.keyDown(navigation, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Mở menu học tập' })).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Kế hoạch học tập' })).toHaveAttribute('aria-current', 'page');
  });
});
