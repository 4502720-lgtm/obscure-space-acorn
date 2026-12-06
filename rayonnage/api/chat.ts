declare const process: { env: { OPENROUTER_API_KEY?: string } };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  if (!process.env.OPENROUTER_API_KEY) {
    return res.status(200).json({
      reponse: "Erreur : La clé OPENROUTER_API_KEY est manquante sur Vercel.",
      action: "NONE"
    });
  }

  const { message, livres, historique } = req.body;
  const listeLivres = Array.isArray(livres) ? livres : [];

  const lus = listeLivres.filter((l: any) => l.status === 'finished');
  const notes = lus.filter((l: any) => l.rating > 0).map((l: any) => l.rating);
  const moyenne = notes.length > 0
    ? (notes.reduce((a: number, b: number) => a + b, 0) / notes.length).toFixed(1)
    : 'Aucune note';
  const coupsDeCoeur = listeLivres
    .filter((l: any) => l.rating >= 4)
    .map((l: any) => `${l.title} (${(l.authors || []).join(', ')})`);

  const stats = {
    total: listeLivres.length,
    lus: lus.length,
    enCours: listeLivres.filter((l: any) => l.status === 'reading').length,
    aLire: listeLivres.filter((l: any) => l.status === 'to_read').length,
    envies: listeLivres.filter((l: any) => l.status === 'wishlist').length,
    moyenneNotes: moyenne,
    coupsDeCoeur
  };

  const systemPrompt = `
Tu es l'assistant intelligent et passionné de lecture de "Rayonnage".
Statistiques actuelles de l'utilisateur : ${JSON.stringify(stats)}
Liste complète des livres : ${JSON.stringify(listeLivres)}

Les statuts possibles sont : "to_read" (À lire), "reading" (En cours), "finished" (Lu), "wishlist" (Envies).

Tes capacités :
1. Répondre aux questions sur les statistiques de lecture ou chercher un livre.
2. Faire des recommandations personnalisées basées sur ses coups de cœur (livres notés 4 ou 5 étoiles).
3. Te souvenir du contexte de la conversation (si l'utilisateur dit "ajoute le premier" ou "passe-le en lu", réfère-toi aux messages précédents).
4. Ajouter, modifier (statut ou note de 1 à 5), supprimer un livre ou filtrer les étagères.

Réponds UNIQUEMENT avec un objet JSON valide, sans texte ni balise autour :
{
  "reponse": "Ta réponse naturelle, chaleureuse et concise en français",
  "action": "NONE" | "AJOUTER" | "MODIFIER" | "SUPPRIMER" | "FILTRER",
  "donnees": {
    "id": "id exact du livre existant si MODIFIER ou SUPPRIMER",
    "title": "titre exact du livre",
    "authors": ["Auteur 1"],
    "status": "to_read" | "reading" | "finished" | "wishlist",
    "rating": 0,
    "filtre": "all" | "to_read" | "reading" | "finished" | "wishlist"
  }
}
`;

  // Conversion des 6 derniers messages pour la mémoire de conversation
  const conversationHistory = Array.isArray(historique)
    ? historique.slice(-6).map((m: any) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.text
      }))
    : [];

  try {
    const openrouterUrl = 'https://openrouter.ai' + '/api/v1/chat/completions';
    const response = await fetch(openrouterUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [
          { role: 'system', content: systemPrompt },
          ...conversationHistory,
          { role: 'user', content: message }
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok || data.error) {
      return res.status(200).json({
        reponse: `Erreur OpenRouter : ${data.error?.message || response.statusText}`,
        action: "NONE"
      });
    }

    let rawContent = data.choices?.[0]?.message?.content || '';
    rawContent = rawContent.replace(/```json/gi, '').replace(/```/g, '').trim();
    const resultat = JSON.parse(rawContent);

    // Enrichissement automatique via Google Books lors d'un ajout
    if (resultat.action === 'AJOUTER' && resultat.donnees?.title) {
      try {
        const query = encodeURIComponent(
          `${resultat.donnees.title} ${(resultat.donnees.authors || [])[0] || ''}`.trim()
        );
        const gbUrl = 'https://googleapis.com' + `/books/v1/volumes?q=${query}&maxResults=1`;
        const gbRes = await fetch(gbUrl);
        const gbData = await gbRes.json();
        const info = gbData.items?.[0]?.volumeInfo;

        if (info) {
          resultat.donnees.title = info.title || resultat.donnees.title;
          if (info.authors?.length) resultat.donnees.authors = info.authors;
          const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
          if (thumb) {
            resultat.donnees.cover_url = thumb.replace('http://', 'https://');
          }
        }
        const palette = ['#78350f', '#1e3a8a', '#14532d', '#581c87', '#881337', '#334155'];
        resultat.donnees.dominant_color = palette[Math.floor(Math.random() * palette.length)];
      } catch {
        // Ignore si Google Books ne répond pas
      }
    }

    res.status(200).json(resultat);
  } catch (error: any) {
    res.status(200).json({
      reponse: `Erreur technique : ${error.message || 'Problème inconnu'}`,
      action: "NONE"
    });
  }
}
