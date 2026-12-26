// HUMAN+ Premium — réglages modifiables (prix, essai, limites, contenu)
window.HP_PREMIUM_CONFIG = {
  // false = TOUT est débloqué pour tout le monde (phase de test, avant les paiements).
  // Passer à true uniquement quand le paiement est actif.
  enforced: false,
  trialDays: 7,            // affichage seulement : la durée réelle est dans supabase-premium.sql (start_trial)
  currency: "FCFA",
  // Prix d'EXEMPLE à remplacer par les tiens
  plans: [
    { id: "monthly", label: "Mensuel", days: 30,  price: 2000 },
    { id: "yearly",  label: "Annuel",  days: 365, price: 20000, badge: "2 mois offerts" }
  ],
  features: [
    { id: "stats",     icon: "📈", title: "Historique et statistiques détaillées", desc: "Progression par période, séries, records et historique complet.", ready: true },
    { id: "programs",  icon: "🏋️", title: "Programmes et plans personnalisés", desc: "Des programmes guidés adaptés à ton niveau.", ready: false },
    { id: "ai",        icon: "🤖", title: "Assistant IA", desc: "Un coach pour répondre à tes questions et ajuster ton plan.", ready: false }
  ]
};
