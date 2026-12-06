import { useState } from 'react';
import { Moon, Sun, Download, Share2, Check } from 'lucide-react';
import type { Book } from './BookDetailModal';

interface ToolbarActionsProps {
  books: Book[];
  darkMode: boolean;
  onToggleDark: () => void;
}

export function ToolbarActions({ books, darkMode, onToggleDark }: ToolbarActionsProps) {
  const [copied, setCopied] = useState(false);

  // 1. Exportation en fichier CSV (Excel / Google Sheets)
  function handleExportCSV() {
    const headers = ['Titre', 'Auteurs', 'Statut', 'Note'];
    const statusLabels: Record<string, string> = {
      to_read: 'À lire',
      reading: 'En cours',
      finished: 'Lu',
      wishlist: 'Envies',
    };

    const rows = books.map((b) => [
      `"${(b.title || '').replace(/"/g, '""')}"`,
      `"${(b.authors || []).join(', ').replace(/"/g, '""')}"`,
      `"${statusLabels[b.status] || b.status}"`,
      b.rating || 0,
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rayonnage-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // 2. Partage public par lien (lecture seule)
  function handleShare() {
    const minimalBooks = books.map((b) => ({
      t: b.title,
      a: b.authors,
      s: b.status,
      r: b.rating,
      c: b.cover_url,
      bg: b.dominant_color,
    }));

    try {
      const jsonStr = JSON.stringify(minimalBooks);
      const encoded = btoa(encodeURIComponent(jsonStr));
      const shareUrl = `${window.location.origin}${window.location.pathname}?share=${encoded}`;
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      alert('Impossible de générer le lien de partage.');
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={onToggleDark}
        title={darkMode ? 'Mode clair' : 'Mode sombre'}
        className={`p-2.5 rounded-full transition-colors ${
          darkMode
            ? 'text-amber-300 hover:bg-stone-800'
            : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/60'
        }`}
      >
        {darkMode ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <button
        onClick={handleExportCSV}
        title="Exporter en CSV (Excel)"
        className={`p-2.5 rounded-full transition-colors ${
          darkMode
            ? 'text-stone-400 hover:text-white hover:bg-stone-800'
            : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/60'
        }`}
      >
        <Download size={18} />
      </button>

      <button
        onClick={handleShare}
        title="Copier le lien de partage public"
        className={`flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium transition-colors ${
          copied
            ? 'bg-emerald-600 text-white'
            : darkMode
            ? 'bg-stone-800 text-stone-200 hover:bg-stone-700'
            : 'bg-stone-200/70 text-stone-700 hover:bg-stone-300/70'
        }`}
      >
        {copied ? <Check size={14} /> : <Share2 size={14} />}
        <span className="hidden sm:inline">{copied ? 'Lien copié !' : 'Partager'}</span>
      </button>
    </div>
  );
}
