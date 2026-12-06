declare const process: { env: { OPENROUTER_API_KEY?: string } };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  if (!process.env.OPENROUTER_API_KEY) {
    return res.status(200).json({
      reponse: "Erreur : La clé OPENROUTER_API_KEY est manquante sur Vercel (pense à redéployer après l'avoir ajoutée).",
      action: "NONE"
    });
  }

  const { message, livres } = req.body;

  const systemPrompt = `
Tu es l'assistant intelligent de "Rayonnage", une application de bibliothèque personnelle.
Voici la liste actuelle des livres de l'utilisateur (id, title, authors, status, rating) :
${JSON.stringify(livres)}

Les statuts possibles sont : "to_read" (À lire), "reading" (En cours), "finished" (Lu), "wishlist" (Envies).

Tu peux aider l'utilisateur à chercher des infos, ajouter un livre, changer le statut/note d'un livre, supprimer un livre ou filtrer l'affichage.
Réponds UNIQUEMENT avec un objet JSON valide, sans texte ni balise autour :
{
  "reponse": "Ta réponse naturelle, chaleureuse et concise en français",
  "action": "NONE" | "AJOUTER" | "MODIFIER" | "SUPPRIMER" | "FILTRER",
  "donnees": {
    "id": "id exact du livre existant si MODIFIER ou SUPPRIMER",
    "title": "titre du livre",
    "authors": ["Auteur 1"],
    "status": "to_read" | "reading" | "finished" | "wishlist",
    "rating": 0,
    "filtre": "all" | "to_read" | "reading" | "finished" | "wishlist"
  }
}
`;

  try {
    const url = 'https://openrouter.ai' + '/api/v1/chat/completions';
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [
          { role: 'system', content: systemPrompt },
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
    // Nettoie d'éventuels blocs ```json ... ```
    rawContent = rawContent.replace(/```json/gi, '').replace(/```/g, '').trim();

    const resultat = JSON.parse(rawContent);
    res.status(200).json(resultat);
  } catch (error: any) {
    res.status(200).json({
      reponse: `Erreur technique : ${error.message || 'Problème inconnu'}`,
      action: "NONE"
    });
  }
}
