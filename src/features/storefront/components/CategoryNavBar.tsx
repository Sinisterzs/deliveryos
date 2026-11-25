import { useEffect } from 'react';
import type { Category } from '@/types/domain';

interface CategoryNavBarProps {
  categories: Category[];
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export function CategoryNavBar({
  categories,
  activeCategoryId,
  onSelectCategory,
}: CategoryNavBarProps) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('data-category-id');
            if (id) {
              onSelectCategory(id);
            }
          }
        }
      },
      { rootMargin: '-120px 0px -65% 0px', threshold: 0.05 },
    );

    const sections = document.querySelectorAll('[data-category-id]');
    sections.forEach((section) => observer.observe(section));

    return () => observer.disconnect();
  }, [categories, onSelectCategory]);

  const handleClick = (categoryId: string) => {
    onSelectCategory(categoryId);
    const target = document.getElementById(`categoria-${categoryId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      aria-label="Categorias do cardápio"
      className="sticky top-16 z-30 -mx-4 border-y border-[var(--tenant-border)] bg-[var(--tenant-bg)]/95 px-4 backdrop-blur-sm"
    >
      <div className="no-scrollbar flex items-center gap-1 overflow-x-auto py-2">
        {categories.map((category) => {
          const isActive = category.id === activeCategoryId;
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => handleClick(category.id)}
              aria-current={isActive ? 'true' : undefined}
              className={`min-h-[40px] shrink-0 rounded-md px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition ${
                isActive
                  ? 'bg-[var(--tenant-primary)] text-white'
                  : 'text-[var(--tenant-text-muted)] hover:bg-[var(--tenant-surface)] hover:text-[var(--tenant-text)]'
              }`}
            >
              {category.name}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
