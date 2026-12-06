declare const process: { env: { OPENROUTER_API_KEY?: string } };

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const { message, livres } = req.body;

  const systemPrompt = `
Tu es l'assistant intelligent de "Rayonnage", une application de bibliothèque personnelle.
Voici la liste actuelle des livres de l'utilisateur (id, title, authors, status, rating) :
${JSON.stringify(livres)}

Les statuts possibles sont : "to_read" (À lire), "reading" (En cours), "finished" (Lu), "wishlist" (Envies).

Tu peux aider l'utilisateur à chercher des infos, ajouter un livre, changer le statut/note d'un livre, supprimer un livre ou filtrer l'affichage.
Réponds UNIQUEMENT au format JSON strict suivant, sans aucun texte autour :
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
    const response = await fetch('https://openrouter.ai', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-3.3-70b-instruct:free',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message }
        ],
      }),
    });

    const data = await response.json();
    const resultat = JSON.parse(data.choices[0].message.content);
    res.status(200).json(resultat);
  } catch (error) {
    res.status(500).json({
      reponse: "Désolé, je rencontre un problème de connexion avec l'IA.",
      action: "NONE"
    });
  }
}
