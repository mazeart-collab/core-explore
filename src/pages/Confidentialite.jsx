import { PageTitle } from '../components/ui'

// Page d'information RGPD. Les mentions entre crochets sont à compléter par la responsable du traitement.
export default function Confidentialite() {
  return (
    <div className="max-w-3xl space-y-6 text-slate-700">
      <PageTitle title="Confidentialité et données personnelles">
        <p>Ce que CORE Explore enregistre, pourquoi, combien de temps, et comment exercer vos droits.</p>
      </PageTitle>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Responsable du traitement</h2>
        <p>[Nom, statut et adresse du cabinet de bilan de compétences], joignable à [adresse e-mail de contact].</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Données enregistrées et finalité</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Votre adresse e-mail et, si vous l’indiquez, votre nom : pour vous connecter et vous identifier auprès de votre consultant·e.</li>
          <li>Votre portrait professionnel et votre panier de métiers (avec vos notes) : pour vous permettre d’explorer des pistes et de les retrouver d’une séance à l’autre.</li>
          <li>Le nombre d’analyses par IA que vous utilisez (date, volume, coût), sans le texte : pour limiter l’usage et maîtriser les coûts.</li>
          <li>Les dates de consultation de votre dossier par votre consultant·e : pour que vous sachiez qui y accède et quand.</li>
          <li>Les notes de séance de votre consultant·e, si vous êtes lié·e à lui ou à elle.</li>
        </ul>
        <p>
          Base légale : votre consentement, donné à la création du compte et, séparément, au moment de partager votre
          dossier avec un·e consultant·e. Vous pouvez le retirer à tout moment.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Qui y a accès</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Vous.</li>
          <li>
            Votre consultant·e, en lecture seule, uniquement si vous vous êtes lié·e à lui ou à elle avec son code, et
            tant que vous ne retirez pas cet accès. Les résultats de votre bilan ne sont communiqués à aucun tiers sans
            votre accord.
          </li>
        </ul>
        <p>Prestataires techniques (sous-traitants) :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase : base de données et connexion, hébergées à Paris (Union européenne).</li>
          <li>Vercel : hébergement du site.</li>
          <li>
            Anthropic (Claude) : analyse du texte libre que vous choisissez de soumettre, traité aux États-Unis, sans
            votre nom ni votre e-mail, et non conservé par CORE Explore. Vous pouvez choisir l’analyse sur votre
            appareil à la place.
          </li>
          <li>[Service d’envoi des e-mails de connexion].</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Durées de conservation</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Votre compte et vos données : tant que vous l’utilisez. Après 24 mois sans connexion, il est supprimé, après un e-mail de rappel un mois avant.</li>
          <li>
            Accès de votre consultant·e et ses notes : jusqu’à la fin du bilan. À la clôture, vous choisissez de l’autoriser
            ou non à les garder pour l’entretien de suivi, 3 ans au maximum. Sans réponse sous 30 jours, l’accès est fermé et
            les notes supprimées.
          </li>
          <li>Le nombre d’analyses par IA est conservé sans lien avec votre identité après la suppression de votre compte.</li>
          <li>Les sauvegardes techniques sont effacées automatiquement sous 7 jours.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900">Vos droits</h2>
        <p>
          Vous pouvez à tout moment, depuis « Mon compte » : consulter et télécharger toutes vos données (PDF et fichier
          complet), corriger votre nom, retirer l’accès de votre consultant·e et supprimer votre compte, avec effet immédiat.
        </p>
        <p>
          Pour toute autre demande (rectification, opposition, limitation), écrivez à [adresse e-mail de contact]. Vous
          pouvez aussi adresser une réclamation à la CNIL (cnil.fr).
        </p>
      </section>
    </div>
  )
}
