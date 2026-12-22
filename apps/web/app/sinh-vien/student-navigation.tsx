'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../auth/auth-context';

const navigation = [
  { label: 'Tổng quan', href: '/sinh-vien/tong-quan' },
  { label: 'Kết quả học tập', href: '/sinh-vien/ket-qua-hoc-tap' },
  { label: 'Mục tiêu học tập', href: '/sinh-vien/muc-tieu-hoc-tap' },
  { label: 'Kế hoạch học tập', href: '/sinh-vien/ke-hoach-hoc-tap' },
  { label: 'Phân tích AI', href: '/sinh-vien/phan-tich-ai' },
  { label: 'Nhiệm vụ', href: '/sinh-vien/nhiem-vu' },
  { label: 'Bài học', href: '/sinh-vien/bai-hoc' },
  { label: 'Lịch sử Quiz', href: '/sinh-vien/lich-su-quiz' },
  { label: 'Tiến độ', href: '/sinh-vien/tien-do' },
  { label: 'Gửi phản hồi', href: '/phan-hoi/gui' },
];

export function StudentNavigation({ currentPath }: Readonly<{ currentPath: string }>) {
  const router = useRouter();
  const { logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return <aside className="border-b border-ink pb-5 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
    <div className="flex items-center justify-between gap-3 lg:block">
      <p className="text-sm font-bold uppercase tracking-widest">Học tập</p>
      <button type="button" className="min-h-11 border border-ink bg-canvas px-3 py-2 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 lg:hidden"
        ref={toggleRef} aria-expanded={menuOpen} aria-controls="student-navigation-links" onClick={() => setMenuOpen((open) => !open)}>
        {menuOpen ? 'Thu gọn menu học tập' : 'Mở menu học tập'}
      </button>
    </div>
    <nav id="student-navigation-links" aria-label="Điều hướng Student" onKeyDown={(event) => {
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    }} className={`mt-4 grid grid-cols-2 gap-2 lg:flex lg:flex-col ${menuOpen ? 'grid' : 'hidden'}`}>
      {navigation.map((item) => {
        const isActive = currentPath === item.href || currentPath.startsWith(`${item.href}/`);
        return <Link key={item.href} href={item.href} aria-current={isActive ? 'page' : undefined}
          className={`min-h-11 border border-ink px-3 py-2 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 ${isActive ? 'bg-accent' : 'bg-canvas'}`}>
          {item.label}
        </Link>;
      })}
    </nav>
    <div className="mt-6 border-t border-ink/30 pt-4 lg:mt-8">
      <button
        type="button"
        className="min-h-11 w-full border border-ink bg-canvas px-3 py-2 text-left text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={async () => {
          await logout();
          router.replace('/dang-nhap');
        }}
      >
        Đăng xuất
      </button>
    </div>
  </aside>;
}
