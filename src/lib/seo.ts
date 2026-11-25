import { useEffect } from 'react';

interface DocumentMetaOptions {
  title: string;
  description?: string;
  robots?: 'index, follow' | 'noindex, nofollow';
  ogImage?: string | null;
  faviconUrl?: string | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function useDocumentMeta({
  title,
  description,
  robots = 'index, follow',
  ogImage,
  faviconUrl,
}: DocumentMetaOptions) {
  useEffect(() => {
    document.title = title;
    upsertMeta('name', 'robots', robots);

    if (description) {
      upsertMeta('name', 'description', description);
      upsertMeta('property', 'og:description', description);
    }

    upsertMeta('property', 'og:title', title);
    if (ogImage) {
      upsertMeta('property', 'og:image', ogImage);
    }

    if (faviconUrl) {
      const icon = document.head.querySelector('link[rel="icon"]');
      if (icon) {
        icon.setAttribute('href', faviconUrl);
      }
    }
  }, [title, description, robots, ogImage, faviconUrl]);
}
