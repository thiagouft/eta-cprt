import { useEffect, useState } from 'react';
import { fetchMediaBlobUrl } from '../../services/api';

export function AuthImage({
  mediaId,
  alt,
  className = '',
}: {
  mediaId: string | null | undefined;
  alt: string;
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!mediaId) return;
    let active = true;
    let objectUrl: string | null = null;

    fetchMediaBlobUrl(mediaId)
      .then((u) => {
        objectUrl = u;
        if (active) setUrl(u);
      })
      .catch(() => {
        if (active) setUrl(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId]);

  if (!mediaId || !url) {
    return (
      <div className="flex h-28 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-400">
        {mediaId ? 'Carregando imagem...' : 'Sem imagem'}
      </div>
    );
  }

  return <img src={url} alt={alt} className={className} />;
}
