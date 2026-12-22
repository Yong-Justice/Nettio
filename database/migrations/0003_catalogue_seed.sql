-- Nettio initial service catalogue. No prices or operational service areas are activated here.
INSERT INTO public.services
  (slug, division, name_en, name_fr, unit, description_en, description_fr, is_active, sort_order)
VALUES
 ('household-waste-pickup','waste','Household waste pickup','Collecte des déchets ménagers','pickup','One-off residential waste collection.','Collecte ponctuelle des déchets résidentiels.',true,10),
 ('recurring-waste-collection','waste','Recurring waste collection','Collecte récurrente des déchets','service','Scheduled household, estate and business waste collection.','Collecte programmée pour ménages, résidences et entreprises.',true,20),
 ('commercial-waste-management','waste','Commercial waste management','Gestion des déchets commerciaux','quote','Larger-volume collection and lawful disposal coordination.','Collecte de volumes importants et coordination de l’élimination conforme.',true,30),
 ('home-cleaning-standard','home_cleaning','Home cleaning','Nettoyage à domicile','session','Routine home cleaning delivered by a verified independent partner.','Nettoyage courant du domicile par un partenaire indépendant vérifié.',true,40),
 ('home-cleaning-deep','home_cleaning','Deep home cleaning','Nettoyage approfondi du domicile','session','Detailed home cleaning for periodic or move-in and move-out needs.','Nettoyage détaillé périodique ou avant/après emménagement.',true,50),
 ('office-cleaning','office_cleaning','Office cleaning','Nettoyage de bureaux','hour','Scheduled or one-off office cleaning.','Nettoyage ponctuel ou programmé de bureaux.',true,60),
 ('commercial-premises-cleaning','office_cleaning','Shop and restaurant cleaning','Nettoyage de commerces et restaurants','session','Cleaning for shops, restaurants and commercial premises.','Nettoyage de boutiques, restaurants et locaux commerciaux.',true,70),
 ('institutional-cleaning','institutional_cleaning','Institutional cleaning','Nettoyage institutionnel','quote','Scoped cleaning for schools, hotels, clinics and other institutions.','Nettoyage sur devis pour écoles, hôtels, cliniques et institutions.',true,80),
 ('event-venue-cleaning','event_cleaning','Event and ceremony cleaning','Nettoyage d’événements et cérémonies','quote','Venue preparation and cleaning support before or during events.','Préparation du lieu et entretien avant ou pendant les événements.',true,90),
 ('post-event-cleaning','event_cleaning','Post-event cleaning','Nettoyage après événement','quote','After-event cleanup, waste removal and venue restoration.','Nettoyage après événement, retrait des déchets et remise en état.',true,100),
 ('sofa-upholstery-cleaning','specialist','Sofa and upholstery cleaning','Nettoyage de canapés et tissus','item','Specialist care for sofas and upholstered furniture.','Entretien spécialisé des canapés et meubles rembourrés.',true,110),
 ('carpet-mattress-cleaning','specialist','Carpet and mattress cleaning','Nettoyage de tapis et matelas','item','Specialist cleaning for carpets, rugs and mattresses.','Nettoyage spécialisé des tapis, moquettes et matelas.',true,120),
 ('window-floor-cleaning','specialist','Window and floor cleaning','Nettoyage de vitres et sols','quote','Specialist window, floor and hard-surface cleaning.','Nettoyage spécialisé des vitres, sols et surfaces dures.',true,130),
 ('post-construction-cleaning','specialist','Post-construction cleaning','Nettoyage après chantier','quote','Cleaning after construction or renovation work.','Nettoyage après travaux de construction ou de rénovation.',true,140),
 ('laundry-wash-fold','laundry','Wash and fold laundry','Lavage et pliage du linge','kg','Laundry washing and folding with optional pickup and delivery.','Lavage et pliage du linge avec collecte et livraison en option.',true,150),
 ('laundry-dry-cleaning','laundry','Dry cleaning','Nettoyage à sec','item','Dry-cleaning service for suitable garments and textiles.','Nettoyage à sec des vêtements et textiles adaptés.',true,160),
 ('laundry-ironing','laundry','Ironing','Repassage','item','Ironing service for individual garments and household textiles.','Repassage de vêtements et textiles de maison à la pièce.',true,170),
 ('cleaning-equipment-rental','rental','Cleaning equipment rental','Location de matériel de nettoyage','day','Rental of partner-owned cleaning equipment, subject to availability.','Location de matériel de nettoyage appartenant aux partenaires, selon disponibilité.',true,180),
 ('cleaning-products-supplies','products','Cleaning products and supplies','Produits et consommables de nettoyage','item','Supplier-sourced cleaning products and everyday consumables.','Produits et consommables de nettoyage fournis par des vendeurs partenaires.',true,190),
 ('pickup-delivery','logistics','Pickup and delivery','Collecte et livraison','task','Optional collection and return delivery coordinated with verified field agents.','Collecte et livraison retour facultatives coordonnées avec des agents vérifiés.',true,200)
ON CONFLICT (slug) DO UPDATE SET
 division = EXCLUDED.division,
 name_en = EXCLUDED.name_en,
 name_fr = EXCLUDED.name_fr,
 unit = EXCLUDED.unit,
 description_en = EXCLUDED.description_en,
 description_fr = EXCLUDED.description_fr,
 sort_order = EXCLUDED.sort_order;
