import { BookOpen, Star } from 'lucide-react';

interface SharedLibraryViewProps {
  encodedData: string;
  onExitShare: () => void;
}

export function SharedLibraryView({ encodedData, onExitShare }: SharedLibraryViewProps) {
  let sharedBooks: any[] = [];
  try {
    const decoded = decodeURIComponent(atob(encodedData));
    sharedBooks = JSON.parse(decoded);
  } catch {
    sharedBooks = [];
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-800">
      <header className="max-w-5xl mx-auto px-6 pt-10 pb-6 flex items-end justify-between border-b border-stone-200">
        <div>
          <p className="text-xs uppercase tracking-widest text-stone-400 mb-1">Bibliothèque partagée</p>
          <h1 className="text-4xl font-serif font-bold text-stone-900">Rayonnage</h1>
        </div>
        <button
          onClick={onExitShare}
          className="bg-stone-900 text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-stone-800"
        >
          Ouvrir mon espace
        </button>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {sharedBooks.length === 0 ? (
          <p className="text-stone-500 text-sm">Ce lien de partage est invalide ou la bibliothèque est vide.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-6">
            {sharedBooks.map((book, idx) => (
              <div key={idx} className="flex flex-col">
                <div
                  className="relative aspect-[2/3] rounded-lg overflow-hidden shadow-md"
                  style={{ backgroundColor: book.bg || '#e7e5e4' }}
                >
                  {book.c ? (
                    <img src={book.c} alt={book.t} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full p-3 flex flex-col justify-between text-white">
                      <BookOpen size={20} className="opacity-60" />
                      <span className="text-xs font-serif font-semibold line-clamp-3">{book.t}</span>
                    </div>
                  )}
                  {book.r > 0 && (
                    <div className="absolute bottom-1.5 right-1.5 bg-black/70 text-amber-400 text-[10px] px-1.5 py-0.5 rounded flex items-center gap-0.5">
                      <Star size={10} className="fill-amber-400" />
                      <span>{book.r}</span>
                    </div>
                  )}
                </div>
                <h3 className="mt-2.5 text-sm font-medium text-stone-900 line-clamp-1">{book.t}</h3>
                <p className="text-xs text-stone-500 line-clamp-1">{book.a?.join(', ')}</p>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
