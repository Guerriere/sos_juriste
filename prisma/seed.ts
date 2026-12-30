import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const cities = [
    { code: 'CM-YDE', nameFr: 'Yaoundé', nameEn: 'Yaounde', region: 'Centre', sortOrder: 10 },
    { code: 'CM-DLA', nameFr: 'Douala', nameEn: 'Douala', region: 'Littoral', sortOrder: 20 },
    { code: 'CM-BFM', nameFr: 'Bafoussam', nameEn: 'Bafoussam', region: 'Ouest', sortOrder: 30 },
    { code: 'CM-GRA', nameFr: 'Garoua', nameEn: 'Garoua', region: 'Nord', sortOrder: 40 },
    { code: 'CM-BMD', nameFr: 'Bamenda', nameEn: 'Bamenda', region: 'Nord-Ouest', sortOrder: 50 },
    { code: 'CM-LMB', nameFr: 'Limbé', nameEn: 'Limbe', region: 'Sud-Ouest', sortOrder: 60 },
    { code: 'CM-KBI', nameFr: 'Kribi', nameEn: 'Kribi', region: 'Sud', sortOrder: 70 },
  ];

  for (const city of cities) {
    await prisma.city.upsert({
      where: { code: city.code },
      update: { nameFr: city.nameFr, nameEn: city.nameEn, region: city.region, sortOrder: city.sortOrder, isActive: true },
      create: { ...city, isActive: true },
    });
  }

  const specialties = [
    { slug: 'droit-de-la-famille', nameFr: 'Droit de la famille', nameEn: 'Family law' },
    { slug: 'droit-des-affaires', nameFr: 'Droit des affaires (OHADA)', nameEn: 'Business law (OHADA)' },
    { slug: 'droit-immobilier', nameFr: 'Droit immobilier et foncier', nameEn: 'Real estate and land law' },
    { slug: 'droit-du-travail', nameFr: 'Droit du travail', nameEn: 'Labor law' },
    { slug: 'droit-penal', nameFr: 'Droit pénal', nameEn: 'Criminal law' },
    { slug: 'droit-fiscal', nameFr: 'Droit fiscal', nameEn: 'Tax law' },
  ];

  for (const spec of specialties) {
    await prisma.specialty.upsert({
      where: { slug: spec.slug },
      update: { nameFr: spec.nameFr, nameEn: spec.nameEn, isActive: true },
      create: { ...spec, isActive: true },
    });
  }

  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const yaounde = await prisma.city.findUniqueOrThrow({ where: { code: 'CM-YDE' } });
  const douala = await prisma.city.findUniqueOrThrow({ where: { code: 'CM-DLA' } });
  const travail = await prisma.specialty.findUniqueOrThrow({ where: { slug: 'droit-du-travail' } });
  const affaires = await prisma.specialty.findUniqueOrThrow({ where: { slug: 'droit-des-affaires' } });
  const famille = await prisma.specialty.findUniqueOrThrow({ where: { slug: 'droit-de-la-famille' } });
  const immobilier = await prisma.specialty.findUniqueOrThrow({ where: { slug: 'droit-immobilier' } });

  const demoPros = [
    {
      email: 'aline.ngono@example.cm',
      firstName: 'Aline',
      lastName: 'Ngono',
      displayName: 'Me Aline Ngono',
      slug: 'me-aline-ngono',
      profession: 'AVOCAT' as const,
      barAssociation: 'Barreau du Cameroun',
      oathDate: new Date('2016-05-12'),
      yearsExperience: 10,
      bioFr: 'Accompagnement des salariés et entreprises sur les contrats de travail, licenciements et litiges familiaux devant les juridictions camerounaises.',
      languages: ['FR' as const, 'EN' as const],
      consultationModes: ['IN_PERSON' as const, 'PHONE' as const],
      feeMin: 25000,
      feeMax: 50000,
      feeNote: 'Tarif indicatif pour un premier entretien d’orientation.',
      cityIds: [yaounde.id],
      specialtyIds: [travail.id, famille.id],
      verified: true,
    },
    {
      email: 'paul.essomba@example.cm',
      firstName: 'Paul',
      lastName: 'Essomba',
      displayName: 'Me Paul Essomba',
      slug: 'me-paul-essomba',
      profession: 'AVOCAT' as const,
      barAssociation: 'Barreau du Cameroun',
      oathDate: new Date('2013-03-19'),
      yearsExperience: 13,
      bioFr: 'Conseil aux PME, rédaction de contrats commerciaux, création de sociétés OHADA et sécurisation de transactions foncières.',
      languages: ['FR' as const, 'EN' as const],
      consultationModes: ['IN_PERSON' as const, 'VIDEO' as const],
      feeMin: 35000,
      feeMax: 75000,
      feeNote: 'Tarif indicatif selon la nature du dossier.',
      cityIds: [douala.id],
      specialtyIds: [affaires.id, immobilier.id],
      verified: true,
    },
    {
      email: 'chantal.mbarga@example.cm',
      firstName: 'Chantal',
      lastName: 'Mbarga',
      displayName: 'Me Chantal Mbarga',
      slug: 'me-chantal-mbarga',
      profession: 'NOTAIRE' as const,
      barAssociation: 'Chambre Nationale des Notaires du Cameroun',
      oathDate: new Date('2018-09-04'),
      yearsExperience: 8,
      bioFr: 'Rédaction et authentification d’actes de vente immobilière, donations, partages successoraux et statuts de sociétés.',
      languages: ['FR' as const],
      consultationModes: ['IN_PERSON' as const],
      feeMin: 30000,
      feeMax: null,
      feeNote: 'Premier rendez-vous d’information ; émoluments réglementés selon l’acte.',
      cityIds: [yaounde.id],
      specialtyIds: [immobilier.id, famille.id],
      verified: true,
    },
  ];

  for (const pro of demoPros) {
    const user = await prisma.user.upsert({
      where: { email: pro.email },
      update: { firstName: pro.firstName, lastName: pro.lastName, status: 'ACTIVE', emailVerifiedAt: new Date() },
      create: {
        email: pro.email,
        firstName: pro.firstName,
        lastName: pro.lastName,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        roles: {
          create: { role: 'PROFESSIONNEL' },
        },
      },
    });

    const profile = await prisma.professionalProfile.upsert({
      where: { userId: user.id },
      update: {
        slug: pro.slug,
        displayName: pro.displayName,
        profession: pro.profession,
        barAssociation: pro.barAssociation,
        oathDate: pro.oathDate,
        yearsExperience: pro.yearsExperience,
        bioFr: pro.bioFr,
        languages: pro.languages,
        consultationModes: pro.consultationModes,
        indicativeFeeMinXaf: pro.feeMin,
        indicativeFeeMaxXaf: pro.feeMax,
        indicativeFeeNote: pro.feeNote,
        availabilityStatus: 'AVAILABLE',
        acceptingNewRequests: true,
        isPubliclyListed: true,
        isVerified: pro.verified,
        verifiedAt: pro.verified ? new Date() : null,
      },
      create: {
        userId: user.id,
        slug: pro.slug,
        displayName: pro.displayName,
        profession: pro.profession,
        barAssociation: pro.barAssociation,
        oathDate: pro.oathDate,
        yearsExperience: pro.yearsExperience,
        bioFr: pro.bioFr,
        languages: pro.languages,
        consultationModes: pro.consultationModes,
        indicativeFeeMinXaf: pro.feeMin,
        indicativeFeeMaxXaf: pro.feeMax,
        indicativeFeeNote: pro.feeNote,
        availabilityStatus: 'AVAILABLE',
        acceptingNewRequests: true,
        isPubliclyListed: true,
        isVerified: pro.verified,
        verifiedAt: pro.verified ? new Date() : null,
      },
    });

    await prisma.professionalZone.deleteMany({ where: { profileId: profile.id } });
    for (let i = 0; i < pro.cityIds.length; i++) {
      const cityId = pro.cityIds[i];
      if (!cityId) continue;
      await prisma.professionalZone.create({
        data: { profileId: profile.id, cityId, isPrimary: i === 0 },
      });
    }

    await prisma.professionalSpecialty.deleteMany({ where: { profileId: profile.id } });
    for (let i = 0; i < pro.specialtyIds.length; i++) {
      const specialtyId = pro.specialtyIds[i];
      if (!specialtyId) continue;
      await prisma.professionalSpecialty.create({
        data: { profileId: profile.id, specialtyId, isPrimary: i === 0 },
      });
    }

    await prisma.kycDossier.upsert({
      where: { professionalProfileId: profile.id },
      update: {
        status: pro.verified ? 'VALIDE' : 'INCOMPLET',
        reviewedAt: pro.verified ? new Date() : null,
        publicNote: pro.verified
          ? 'Identité et justificatifs professionnels vérifiés manuellement par l’équipe SOS Juriste.'
          : null,
      },
      create: {
        professionalProfileId: profile.id,
        status: pro.verified ? 'VALIDE' : 'INCOMPLET',
        submittedAt: pro.verified ? new Date() : null,
        reviewedAt: pro.verified ? new Date() : null,
        publicNote: pro.verified
          ? 'Identité et justificatifs professionnels vérifiés manuellement par l’équipe SOS Juriste.'
          : null,
      },
    });
  }

  console.log('Seed SOS Juriste dev terminé : 7 villes, 6 spécialités, 3 professionnels.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
