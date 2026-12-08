'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSiteConfig } from '@/lib/siteConfig';
import { Shield, Users, Car, CreditCard, AlertTriangle, FileText, Phone, Mail, Globe } from 'lucide-react';
import { LegalSection, LegalSectionPlain, LegalList } from '@/app/components/legal/LegalSection';

type DocLang = 'fr' | 'en';

const content: Record<DocLang, {
  lastUpdated: string;
  intro: { title: string; p1: string; p2: string; p3: string };
  definitions: { title: string; owner: string; ownerDesc: string; renter: string; renterDesc: string; vehicle: string; vehicleDesc: string; booking: string; bookingDesc: string };
  accounts: { title: string; sub1Title: string; sub1Items: string[]; sub2Title: string; sub2Items: string[] };
  rentals: { title: string; sub1Title: string; sub1Items: string[]; sub2Title: string; sub2Items: string[]; sub3Title: string; sub3Items: string[] };
  payments: { title: string; sub1Title: string; sub1Items: string[]; sub2Title: string; sub2Items: string[]; sub3Title: string; sub3Items: string[]; sub4Title: string; sub4Items: string[]; sub5Title: string; sub5Items: string[] };
  responsibilities: { title: string; sub1Title: string; sub1Items: string[]; sub2Title: string; sub2Items: string[]; sub3Title: string; sub3Items: string[] };
  cancellation: { title: string; headerDelay: string; headerRefund: string; rows: [string, string][] };
  prohibited: { title: string; strictlyTitle: string; strictlyItems: string[]; sanctionsTitle: string; sanctionsItems: string[] };
  contact: { title: string; phoneTitle: string; phoneHours: string; emailTitle: string; emailResponse: string };
  final: { title: string; p1: string; p2: string };
}> = {
  fr: {
    lastUpdated: "Dernière mise à jour : 11 novembre 2026",
    intro: {
      title: "1. Introduction",
      p1: "Bienvenue sur CarShare Burundi, la plateforme de location de véhicules entre particuliers au Burundi. En utilisant nos services, vous acceptez d'être lié par ces conditions d'utilisation.",
      p2: "CarShare Burundi (\"nous\", \"notre\", \"nos\") exploite le site web carshareburundi.com et l'application mobile CarShare Burundi (collectivement, le \"Service\").",
      p3: "Ces conditions s'appliquent à tous les visiteurs, utilisateurs et autres personnes qui accèdent ou utilisent le Service."
    },
    definitions: {
      title: "2. Définitions",
      owner: "Propriétaire", ownerDesc: "Personne physique qui met son véhicule personnel en location via la plateforme.",
      renter: "Locataire", renterDesc: "Personne physique qui loue un véhicule via la plateforme.",
      vehicle: "Véhicule", vehicleDesc: "Tout véhicule automobile proposé en location sur la plateforme.",
      booking: "Réservation", bookingDesc: "Contrat de location entre un propriétaire et un locataire via la plateforme."
    },
    accounts: {
      title: "3. Comptes Utilisateur",
      sub1Title: "3.1 Création de compte",
      sub1Items: ["Vous devez être âgé d'au moins 21 ans pour créer un compte", "Vous devez fournir des informations exactes et complètes", "Vous êtes responsable de la sécurité de votre mot de passe", "Un seul compte par personne est autorisé"],
      sub2Title: "3.2 Vérification d'identité",
      sub2Items: ["Pièce d'identité nationale ou passeport valide", "Permis de conduire en cours de validité", "Justificatif de domicile récent", "Photo de profil récente et claire"]
    },
    rentals: {
      title: "4. Location de Véhicules",
      sub1Title: "4.1 Conditions de location",
      sub1Items: ["Âge minimum : 21 ans (25 ans pour certains véhicules premium)", "Permis de conduire valide depuis au moins 2 ans", "Aucune suspension de permis en cours", "Paiement complet (location, frais de service et caution) avant la prise du véhicule"],
      sub2Title: "4.2 Utilisation du véhicule",
      sub2Items: ["Usage personnel uniquement (pas commercial)", "Respect du code de la route du Burundi", "Interdiction de sous-location", "Nombre maximum de conducteurs : 2 (déclarés)", "Transport de matières dangereuses interdit"],
      sub3Title: "4.3 Restitution",
      sub3Items: ["Retour à l'heure et lieu convenus", "Véhicule dans le même état qu'au départ", "Réservoir de carburant au même niveau", "Restitution des clés et documents"]
    },
    payments: {
      title: "5. Paiements et Tarification",
      sub1Title: "5.1 Prix et frais",
      sub1Items: ["Prix de location fixés librement par les propriétaires", "Frais de service de la plateforme : 15 % du montant de la location (7 % si le propriétaire a un abonnement Premium), payés par le locataire en plus du prix de location", "Le détail (location, frais de service, caution) et le total sont affichés avant le paiement", "Les frais des opérateurs de paiement sont pris en charge par la plateforme"],
      sub2Title: "5.2 Caution",
      sub2Items: ["Montant : 150 000 FBu, payé avec la réservation", "Rendue au locataire après la restitution du véhicule, en même temps que le versement au propriétaire (48 h après la restitution)", "En cas de dommage, une retenue peut être décidée après examen de l'incident, sans jamais dépasser le montant de la caution"],
      sub3Title: "5.3 Moyens de paiement",
      sub3Items: ["Lumicash", "EcoCash", "Virement bancaire", "Carte bancaire, lorsque ce moyen est proposé", "Paiement par un proche, au Burundi ou à l'étranger, grâce à un lien de paiement valable 72 h"],
      sub4Title: "5.4 Vérification, garde de l'argent et versement",
      sub4Items: ["Les paiements Mobile Money et les virements sont vérifiés par notre équipe, en général sous 24 h ; les dates restent réservées pendant la vérification", "L'argent payé reste bloqué jusqu'à la fin de la location", "Le propriétaire reçoit le prix de la location 48 h après la restitution, si aucun incident ni réclamation n'est en cours, sur le compte Lumicash, EcoCash ou bancaire qu'il a indiqué", "Si la restitution n'est pas enregistrée, la location est considérée terminée 3 jours après la date de fin prévue"],
      sub5Title: "5.5 Reçus et réclamations",
      sub5Items: ["Un reçu électronique est émis pour chaque paiement, remboursement et versement ; il est envoyé par email et reste disponible dans « Mes reçus »", "Une réclamation sur un paiement se dépose en ligne ; nous y répondons sous 15 jours ouvrables", "Un incident ou une réclamation en cours suspend le versement au propriétaire jusqu'à sa résolution"]
    },
    responsibilities: {
      title: "6. Responsabilités",
      sub1Title: "6.1 Responsabilité du locataire",
      sub1Items: ["Utilisation conforme du véhicule", "Paiement des amendes et contraventions", "Signalement immédiat des dommages ou pannes", "Restitution dans les délais"],
      sub2Title: "6.2 Responsabilité du propriétaire",
      sub2Items: ["Véhicule en bon état de fonctionnement", "Contrôle technique à jour", "Assurance véhicule valide", "Information sur les spécificités du véhicule"],
      sub3Title: "6.3 Responsabilité de CarShare Burundi",
      sub3Items: ["Mise en relation entre propriétaires et locataires", "Traitement sécurisé des paiements", "Support client 7j/7", "Vérification d'identité et des documents des véhicules"]
    },
    cancellation: {
      title: "7. Annulation et Remboursement",
      headerDelay: "Délai d'annulation", headerRefund: "Remboursement",
      rows: [["Jusqu'à 48 h avant le début", "100 % : location, frais de service et caution"], ["Moins de 48 h avant le début", "La caution et 50 % de la location (les frais de service ne sont pas remboursés)"], ["Après le début de la location", "Annulation impossible"], ["Annulation par le propriétaire, avant le début", "100 %"]]
    },
    prohibited: {
      title: "8. Utilisations Interdites",
      strictlyTitle: "Strictement interdit :",
      strictlyItems: ["Usage commercial non déclaré", "Transport de passagers payants", "Conduite sous influence", "Courses automobiles", "Transport de matières illégales"],
      sanctionsTitle: "Sanctions :",
      sanctionsItems: ["Suspension de compte", "Résiliation définitive", "Poursuites judiciaires"]
    },
    contact: {
      title: "9. Contact et Support",
      phoneTitle: "Support Téléphonique", phoneHours: "Lundi - Dimanche : 7h - 22h",
      emailTitle: "Support Email", emailResponse: "Réponse sous 24h"
    },
    final: {
      title: "Modification des Conditions",
      p1: "CarShare Burundi se réserve le droit de modifier ces conditions à tout moment. Les utilisateurs seront notifiés par email des modifications importantes.",
      p2: "L'utilisation continue du service après modification constitue l'acceptation des nouvelles conditions."
    }
  },
  en: {
    lastUpdated: "Last updated: November 11, 2026",
    intro: {
      title: "1. Introduction",
      p1: "Welcome to CarShare Burundi, the peer-to-peer vehicle rental platform in Burundi. By using our services, you agree to be bound by these terms of use.",
      p2: "CarShare Burundi (\"we\", \"our\", \"us\") operates the website carshareburundi.com and the CarShare Burundi mobile application (collectively, the \"Service\").",
      p3: "These terms apply to all visitors, users and other persons who access or use the Service."
    },
    definitions: {
      title: "2. Definitions",
      owner: "Owner", ownerDesc: "An individual who lists their personal vehicle for rental through the platform.",
      renter: "Renter", renterDesc: "An individual who rents a vehicle through the platform.",
      vehicle: "Vehicle", vehicleDesc: "Any motor vehicle offered for rental on the platform.",
      booking: "Booking", bookingDesc: "A rental contract between an owner and a renter through the platform."
    },
    accounts: {
      title: "3. User Accounts",
      sub1Title: "3.1 Account creation",
      sub1Items: ["You must be at least 21 years old to create an account", "You must provide accurate and complete information", "You are responsible for the security of your password", "Only one account per person is allowed"],
      sub2Title: "3.2 Identity verification",
      sub2Items: ["Valid national ID or passport", "Valid driving license", "Recent proof of address", "Recent and clear profile photo"]
    },
    rentals: {
      title: "4. Vehicle Rentals",
      sub1Title: "4.1 Rental conditions",
      sub1Items: ["Minimum age: 21 (25 for certain premium vehicles)", "Driving license valid for at least 2 years", "No current license suspension", "Full payment (rental, service fee and deposit) before picking up the vehicle"],
      sub2Title: "4.2 Vehicle use",
      sub2Items: ["Personal use only (not commercial)", "Compliance with Burundian traffic laws", "Subletting is prohibited", "Maximum number of drivers: 2 (declared)", "Transport of dangerous materials is prohibited"],
      sub3Title: "4.3 Return",
      sub3Items: ["Return at the agreed time and place", "Vehicle in the same condition as at departure", "Fuel tank at the same level", "Return of keys and documents"]
    },
    payments: {
      title: "5. Payments and Pricing",
      sub1Title: "5.1 Prices and fees",
      sub1Items: ["Rental prices freely set by owners", "Platform service fee: 15% of the rental amount (7% if the owner has a Premium subscription), paid by the renter on top of the rental price", "The breakdown (rental, service fee, deposit) and the total are shown before payment", "Payment operators' fees are covered by the platform"],
      sub2Title: "5.2 Deposit",
      sub2Items: ["Amount: 150,000 FBu, paid with the booking", "Returned to the renter after the vehicle is returned, at the same time as the owner's payout (48 h after the return)", "In case of damage, a deduction may be decided after the incident is reviewed, never more than the deposit"],
      sub3Title: "5.3 Payment methods",
      sub3Items: ["Lumicash", "EcoCash", "Bank transfer", "Bank card, when this method is offered", "Payment by a relative, in Burundi or abroad, through a payment link valid for 72 h"],
      sub4Title: "5.4 Verification, holding of funds and payout",
      sub4Items: ["Mobile Money payments and bank transfers are checked by our team, usually within 24 h; the dates stay reserved during the check", "The money paid stays on hold until the rental ends", "The owner receives the rental price 48 h after the return, if no incident or complaint is open, on the Lumicash, EcoCash or bank account they provided", "If the return is never recorded, the rental is considered finished 3 days after the planned end date"],
      sub5Title: "5.5 Receipts and complaints",
      sub5Items: ["An electronic receipt is issued for every payment, refund and payout; it is sent by email and stays available in \"My receipts\"", "A payment complaint is filed online; we answer within 15 working days", "An open incident or complaint suspends the owner's payout until it is resolved"]
    },
    responsibilities: {
      title: "6. Responsibilities",
      sub1Title: "6.1 Renter's responsibility",
      sub1Items: ["Proper use of the vehicle", "Payment of fines and traffic violations", "Immediate reporting of damage or breakdowns", "Timely return"],
      sub2Title: "6.2 Owner's responsibility",
      sub2Items: ["Vehicle in good working order", "Up-to-date technical inspection", "Valid vehicle insurance", "Information about the vehicle's specifics"],
      sub3Title: "6.3 CarShare Burundi's responsibility",
      sub3Items: ["Connecting owners and renters", "Secure payment processing", "Customer support 7 days a week", "Identity verification and vehicle document checks"]
    },
    cancellation: {
      title: "7. Cancellation and Refunds",
      headerDelay: "Cancellation notice", headerRefund: "Refund",
      rows: [["Up to 48 h before the start", "100%: rental, service fee and deposit"], ["Less than 48 h before the start", "The deposit and 50% of the rental (the service fee is not refunded)"], ["After the rental has started", "Cancellation not possible"], ["Cancellation by the owner, before the start", "100%"]]
    },
    prohibited: {
      title: "8. Prohibited Uses",
      strictlyTitle: "Strictly prohibited:",
      strictlyItems: ["Undeclared commercial use", "Transporting paying passengers", "Driving under the influence", "Car racing", "Transporting illegal materials"],
      sanctionsTitle: "Sanctions:",
      sanctionsItems: ["Account suspension", "Permanent termination", "Legal proceedings"]
    },
    contact: {
      title: "9. Contact and Support",
      phoneTitle: "Phone Support", phoneHours: "Monday - Sunday: 7am - 10pm",
      emailTitle: "Email Support", emailResponse: "Response within 24h"
    },
    final: {
      title: "Changes to the Terms",
      p1: "CarShare Burundi reserves the right to modify these terms at any time. Users will be notified by email of significant changes.",
      p2: "Continued use of the service after modification constitutes acceptance of the new terms."
    }
  }
};

const TermsPage = () => {
  const siteLocale = useLocale();
  const tLegal = useTranslations('legal');
  const tPage = useTranslations('terms');
  const [docLang, setDocLang] = useState<DocLang>(siteLocale === 'en' ? 'en' : 'fr');
  const c = content[docLang];
  const needsNotice = siteLocale === 'sw' || siteLocale === 'rn';
  // Contacts du support : ceux des réglages de la plateforme (avant : écrits dans la page,
  // dont un numéro factice « +257 XX XX XX XX »).
  const { config } = useSiteConfig();
  const supportEmail = config.contact.email || 'budaxdrive@gmail.com';
  const supportPhone = config.contact.phone || config.contact.whatsapp;

  return (
    <div className="min-h-screen bg-background">
      {/* Header Section */}
      <div className="bg-primary">
        <div className="container mx-auto px-6 py-16">
          <div className="text-center text-white">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-white to-white/70 bg-clip-text text-transparent">
              {tPage('metaTitle')}
            </h1>
          </div>
        </div>
      </div>

      {/* Terms Content */}
      <div className="container mx-auto px-6 py-16">
        <div className="max-w-4xl mx-auto">
          {/* Language notice for sw/rn site locales */}
          {needsNotice && (
            <div className="mb-8 p-5 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-200 dark:border-amber-800">
              <div className="flex items-start gap-3">
                <Globe className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-800 dark:text-amber-300 mb-1">{tLegal('languageNoticeTitle')}</p>
                  <p className="text-sm text-amber-700 dark:text-amber-400 mb-3">{tLegal('languageNoticeDescription')}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setDocLang('fr')}
                      className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${docLang === 'fr' ? 'bg-amber-600 text-white' : 'bg-card text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700'}`}
                    >
                      {tLegal('viewInFrench')}
                    </button>
                    <button
                      onClick={() => setDocLang('en')}
                      className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${docLang === 'en' ? 'bg-amber-600 text-white' : 'bg-card text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700'}`}
                    >
                      {tLegal('viewInEnglish')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Last Updated */}
          <div className="mb-8 p-4 bg-primary/10 dark:bg-primary/20 rounded-lg border border-primary/20 dark:border-primary/30">
            <p className="text-sm text-primary">
              <strong>{c.lastUpdated}</strong>
            </p>
          </div>

          {/* Introduction */}
          <LegalSection icon={FileText} iconClassName="text-blue-600 dark:text-blue-400" title={c.intro.title}>
            <p className="text-muted-foreground leading-relaxed mb-4">{c.intro.p1}</p>
            <p className="text-muted-foreground leading-relaxed mb-4">{c.intro.p2}</p>
            <p className="text-muted-foreground leading-relaxed">{c.intro.p3}</p>
          </LegalSection>

          {/* Definitions */}
          <LegalSection icon={Users} iconClassName="text-green-600 dark:text-green-400" title={c.definitions.title}>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-semibold text-lg mb-2 text-foreground">{c.definitions.owner}</h3>
                <p className="text-muted-foreground text-sm">{c.definitions.ownerDesc}</p>
              </div>
              <div>
                <h3 className="font-semibold text-lg mb-2 text-foreground">{c.definitions.renter}</h3>
                <p className="text-muted-foreground text-sm">{c.definitions.renterDesc}</p>
              </div>
              <div>
                <h3 className="font-semibold text-lg mb-2 text-foreground">{c.definitions.vehicle}</h3>
                <p className="text-muted-foreground text-sm">{c.definitions.vehicleDesc}</p>
              </div>
              <div>
                <h3 className="font-semibold text-lg mb-2 text-foreground">{c.definitions.booking}</h3>
                <p className="text-muted-foreground text-sm">{c.definitions.bookingDesc}</p>
              </div>
            </div>
          </LegalSection>

          {/* User Accounts */}
          <LegalSection icon={Shield} iconClassName="text-purple-600 dark:text-purple-400" title={c.accounts.title}>
            <LegalList title={c.accounts.sub1Title} items={c.accounts.sub1Items} />
            <LegalList title={c.accounts.sub2Title} items={c.accounts.sub2Items} last />
          </LegalSection>

          {/* Vehicle Rentals */}
          <LegalSection icon={Car} iconClassName="text-blue-600 dark:text-blue-400" title={c.rentals.title}>
            <LegalList title={c.rentals.sub1Title} items={c.rentals.sub1Items} />
            <LegalList title={c.rentals.sub2Title} items={c.rentals.sub2Items} />
            <LegalList title={c.rentals.sub3Title} items={c.rentals.sub3Items} last />
          </LegalSection>

          {/* Payments */}
          <LegalSection icon={CreditCard} iconClassName="text-green-600 dark:text-green-400" title={c.payments.title}>
            <LegalList title={c.payments.sub1Title} items={c.payments.sub1Items} />
            <LegalList title={c.payments.sub2Title} items={c.payments.sub2Items} />
            <LegalList title={c.payments.sub3Title} items={c.payments.sub3Items} />
            <LegalList title={c.payments.sub4Title} items={c.payments.sub4Items} />
            <LegalList title={c.payments.sub5Title} items={c.payments.sub5Items} last />
          </LegalSection>

          {/* Responsibilities */}
          <LegalSection icon={AlertTriangle} iconClassName="text-red-600 dark:text-red-400" title={c.responsibilities.title}>
            <LegalList title={c.responsibilities.sub1Title} items={c.responsibilities.sub1Items} />
            <LegalList title={c.responsibilities.sub2Title} items={c.responsibilities.sub2Items} />
            <LegalList title={c.responsibilities.sub3Title} items={c.responsibilities.sub3Items} last />
          </LegalSection>

          {/* Cancellation */}
          <LegalSectionPlain title={c.cancellation.title}>
            <div className="bg-card rounded-2xl p-8 shadow-lg border border-border">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="py-3 text-foreground font-semibold">{c.cancellation.headerDelay}</th>
                      <th className="py-3 text-foreground font-semibold">{c.cancellation.headerRefund}</th>
                    </tr>
                  </thead>
                  <tbody className="text-muted-foreground">
                    {c.cancellation.rows.map((row, i) => (
                      <tr key={i} className={i < c.cancellation.rows.length - 1 ? "border-b border-border" : ""}>
                        <td className="py-3">{row[0]}</td>
                        <td className="py-3">{row[1]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </LegalSectionPlain>

          {/* Prohibited Uses */}
          <LegalSectionPlain title={c.prohibited.title}>
            <div className="bg-red-50 dark:bg-red-900/20 rounded-2xl p-8 shadow-lg border border-red-200 dark:border-red-800">
              <div className="grid md:grid-cols-2 gap-4 text-slate-700 dark:text-slate-300">
                <div>
                  <h3 className="font-semibold mb-2">{c.prohibited.strictlyTitle}</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    {c.prohibited.strictlyItems.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold mb-2">{c.prohibited.sanctionsTitle}</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    {c.prohibited.sanctionsItems.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              </div>
            </div>
          </LegalSectionPlain>

          {/* Contact */}
          <LegalSectionPlain title={c.contact.title}>
            <div className="bg-primary rounded-2xl p-8 text-white shadow-lg">
              <div className="grid md:grid-cols-2 gap-8">
                <div>
                  <h3 className="text-xl font-semibold mb-4 flex items-center">
                    <Phone className="w-5 h-5 mr-2" />
                    {c.contact.phoneTitle}
                  </h3>
                  {supportPhone && <p className="mb-2">{supportPhone}</p>}
                  <p className="text-white/80 text-sm">{c.contact.phoneHours}</p>
                </div>
                <div>
                  <h3 className="text-xl font-semibold mb-4 flex items-center">
                    <Mail className="w-5 h-5 mr-2" />
                    {c.contact.emailTitle}
                  </h3>
                  <p className="mb-2">{supportEmail}</p>
                  <p className="text-white/80 text-sm">{c.contact.emailResponse}</p>
                </div>
              </div>
            </div>
          </LegalSectionPlain>

          {/* Final Terms */}
          <LegalSectionPlain>
            <div className="bg-muted rounded-2xl p-8 shadow-lg border border-border">
              <h3 className="text-xl font-bold mb-4 text-foreground">
                {c.final.title}
              </h3>
              <p className="text-muted-foreground leading-relaxed mb-4">{c.final.p1}</p>
              <p className="text-muted-foreground leading-relaxed">{c.final.p2}</p>
            </div>
          </LegalSectionPlain>
        </div>
      </div>
    </div>
  );
};

export default TermsPage;
