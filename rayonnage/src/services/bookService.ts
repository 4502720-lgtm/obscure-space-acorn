export interface BookMetadata {
  isbn: string;
  title: string;
  authors: string[];
  cover_url: string;
  page_count: number;
  description: string;
  dominant_color: string;
}

export function cleanISBN(rawIsbn: string): string {
  return rawIsbn.replace(/[^0-9X]/gi, '').toUpperCase();
}

// Extraction native de la couleur dominante via Canvas (100% compatible TypeScript)
export async function extractDominantColor(imageUrl: string): Promise<string> {
  if (!imageUrl) return '#475569';
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imageUrl;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('#475569');
        canvas.width = 1;
        canvas.height = 1;
        ctx.drawImage(img, 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        resolve('#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join(''));
      } catch {
        resolve('#475569');
      }
    };
    img.onerror = () => resolve('#475569');
  });
}

// 1. Recherche exacte par ISBN sur Open Library
export async function fetchBookByISBN(rawIsbn: string): Promise<BookMetadata | null> {
  const isbn = cleanISBN(rawIsbn);
  if (isbn.length !== 10 && isbn.length !== 13) return null;

  try {
    const olUrl = `https://openlibrary.org{isbn}&format=json&jscmd=data`;
    const response = await fetch(olUrl);
    const data = await response.json();
    const bookKey = `ISBN:${isbn}`;

    if (data[bookKey]) {
      const info = data[bookKey];
      const coverUrl = info.cover?.large || `https://openlibrary.org{isbn}-L.jpg?default=false`;

      let validCoverUrl = '';
      try {
        const imgCheck = await fetch(coverUrl, { method: 'HEAD' });
        if (imgCheck.ok) validCoverUrl = coverUrl;
      } catch {
        validCoverUrl = info.cover?.medium || '';
      }

      return {
        isbn,
        title: info.title || 'Titre inconnu',
        authors: info.authors ? info.authors.map((a: any) => a.name) : ['Auteur inconnu'],
        cover_url: validCoverUrl,
        page_count: info.number_of_pages || 0,
        description: typeof info.notes === 'string' ? info.notes : info.excerpts?.[0]?.text || '',
        dominant_color: await extractDominantColor(validCoverUrl),
      };
    }
  } catch (err) {
    console.error('Erreur Open Library ISBN :', err);
  }

  return null;
}

// 2. Recherche par Titre ou Auteur sur Open Library
export async function searchBooksByQuery(query: string): Promise<BookMetadata[]> {
  if (!query.trim()) return [];
  try {
    const url = `https://openlibrary.org{encodeURIComponent(query)}&limit=8&fields=title,author_name,isbn,cover_i,number_of_pages_median`;
    const res = await fetch(url);
    const data = await res.json();

    if (!data.docs) return [];

    return data.docs.map((doc: any) => {
      const isbn13 = doc.isbn?.find((id: string) => id.length === 13);
      const validIsbn = isbn13 || doc.isbn?.[0] || `OL-${doc.cover_i || Math.random().toString(36).substring(2, 9)}`;
      const coverUrl = doc.cover_i ? `https://openlibrary.org{doc.cover_i}-L.jpg` : '';

      return {
        isbn: validIsbn,
        title: doc.title || 'Titre inconnu',
        authors: doc.author_name || ['Auteur inconnu'],
        cover_url: coverUrl,
        page_count: doc.number_of_pages_median || 0,
        description: '',
        dominant_color: '#64748b',
      };
    });
  } catch (err) {
    console.error('Erreur recherche Open Library :', err);
    return [];
  }
}
