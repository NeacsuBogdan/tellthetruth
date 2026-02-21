import argon2 from 'argon2';
import { execSync } from 'node:child_process';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import path, { isAbsolute } from 'node:path';
import {
  EventType,
  LocationStatus,
  MediaKind,
  PrismaClient,
  ReportTargetType,
  ReviewPermitMethod,
  ReviewStatus,
  UserRole,
} from '@prisma/client';

const DEFAULT_DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://tellthetruth:tellthetruth@localhost:5432/tellthetruth?schema=public';
process.env.DATABASE_URL = DEFAULT_DATABASE_URL;

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'DemoPass1234!';
const apiRoot = path.resolve(__dirname, '..');
const uploadsDir = (() => {
  if (!process.env.UPLOADS_DIR) {
    return path.resolve(apiRoot, 'uploads');
  }

  return isAbsolute(process.env.UPLOADS_DIR)
    ? process.env.UPLOADS_DIR
    : path.resolve(apiRoot, process.env.UPLOADS_DIR);
})();

interface SeedLocation {
  id: string;
  publicId: string;
  name: string;
  description: string;
  addressText: string;
  lat: number;
  lng: number;
  category: string;
  tags: string[];
  ownerUserId: string | null;
  coverImage: string;
  galleryImage: string;
  palette: [string, string];
}

const USERS = [
  { id: 'usr_admin_1', email: 'admin@tellthetruth.demo', role: UserRole.ADMIN },
  { id: 'usr_owner_1', email: 'owner.one@tellthetruth.demo', role: UserRole.OWNER },
  { id: 'usr_owner_2', email: 'owner.two@tellthetruth.demo', role: UserRole.OWNER },
  { id: 'usr_user_01', email: 'user01@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_02', email: 'user02@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_03', email: 'user03@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_04', email: 'user04@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_05', email: 'user05@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_06', email: 'user06@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_07', email: 'user07@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_08', email: 'user08@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_09', email: 'user09@tellthetruth.demo', role: UserRole.USER },
  { id: 'usr_user_10', email: 'user10@tellthetruth.demo', role: UserRole.USER },
];

const LOCATIONS: SeedLocation[] = [
  {
    id: 'loc_central_brew',
    publicId: 'tomesti-corner-cafe-buc',
    name: 'Tomesti Corner Cafe',
    description:
      'Neighborhood specialty coffee bar with quiet seating, stable Wi-Fi, and verified local reviews.',
    addressText: 'Aleea Tomesti 10, Sector 4, Bucharest',
    lat: 44.381873,
    lng: 26.129939,
    category: 'Cafe',
    tags: ['coffee', 'wifi', 'pastries'],
    ownerUserId: 'usr_owner_1',
    coverImage: 'seed-cover-tomesti-corner-cafe-buc.svg',
    galleryImage: 'seed-gallery-tomesti-corner-cafe-buc.svg',
    palette: ['#0f766e', '#14b8a6'],
  },
  {
    id: 'loc_harbor_bites',
    publicId: 'old-town-bistro-buc',
    name: 'Old Town Bistro Bucharest',
    description:
      'Casual bistro focused on seasonal dishes, fast lunch service, and reliable evening bookings.',
    addressText: 'Strada Franceza 52, Bucharest',
    lat: 44.43094,
    lng: 26.10235,
    category: 'Restaurant',
    tags: ['bistro', 'lunch', 'family'],
    ownerUserId: 'usr_owner_1',
    coverImage: 'seed-cover-old-town-bistro-buc.svg',
    galleryImage: 'seed-gallery-old-town-bistro-buc.svg',
    palette: ['#b45309', '#f59e0b'],
  },
  {
    id: 'loc_skyline_fitness',
    publicId: 'skyline-fitness-tineretului',
    name: 'Skyline Fitness Tineretului',
    description:
      'Modern gym with strength area, guided classes, and consistent verified member feedback.',
    addressText: 'Calea Vacaresti 201, Bucharest',
    lat: 44.40864,
    lng: 26.11637,
    category: 'Fitness',
    tags: ['gym', 'classes', 'coaching'],
    ownerUserId: 'usr_owner_2',
    coverImage: 'seed-cover-skyline-fitness-tineretului.svg',
    galleryImage: 'seed-gallery-skyline-fitness-tineretului.svg',
    palette: ['#1d4ed8', '#60a5fa'],
  },
  {
    id: 'loc_river_market',
    publicId: 'river-market-titan',
    name: 'River Market Titan',
    description:
      'Local market with curated produce stalls, bakeries, and trusted artisan food vendors.',
    addressText: 'Bd. Nicolae Grigorescu 15, Bucharest',
    lat: 44.42366,
    lng: 26.16712,
    category: 'Market',
    tags: ['produce', 'bakery', 'local'],
    ownerUserId: 'usr_owner_2',
    coverImage: 'seed-cover-river-market-titan.svg',
    galleryImage: 'seed-gallery-river-market-titan.svg',
    palette: ['#166534', '#4ade80'],
  },
  {
    id: 'loc_neon_arcade',
    publicId: 'neon-arcade-cotroceni',
    name: 'Neon Arcade Cotroceni',
    description:
      'Retro arcade and social lounge with tournaments, themed nights, and verified recommendations.',
    addressText: 'Splaiul Independentei 2F, Bucharest',
    lat: 44.43449,
    lng: 26.06437,
    category: 'Entertainment',
    tags: ['arcade', 'gaming', 'nightlife'],
    ownerUserId: null,
    coverImage: 'seed-cover-neon-arcade-cotroceni.svg',
    galleryImage: 'seed-gallery-neon-arcade-cotroceni.svg',
    palette: ['#7e22ce', '#e879f9'],
  },
];

const REVIEW_PLANS = [
  { reviewId: 'rev_seed_01', permitId: 'permit_seed_01', userId: 'usr_user_01', locationId: 'loc_central_brew', rating: 5, method: ReviewPermitMethod.GPS },
  { reviewId: 'rev_seed_02', permitId: 'permit_seed_02', userId: 'usr_user_02', locationId: 'loc_central_brew', rating: 4, method: ReviewPermitMethod.GPS },
  { reviewId: 'rev_seed_03', permitId: 'permit_seed_03', userId: 'usr_user_03', locationId: 'loc_harbor_bites', rating: 4, method: ReviewPermitMethod.GPS_PIN },
  { reviewId: 'rev_seed_04', permitId: 'permit_seed_04', userId: 'usr_user_04', locationId: 'loc_harbor_bites', rating: 5, method: ReviewPermitMethod.GPS_PIN },
  { reviewId: 'rev_seed_05', permitId: 'permit_seed_05', userId: 'usr_user_05', locationId: 'loc_skyline_fitness', rating: 5, method: ReviewPermitMethod.GPS },
  { reviewId: 'rev_seed_06', permitId: 'permit_seed_06', userId: 'usr_user_06', locationId: 'loc_skyline_fitness', rating: 4, method: ReviewPermitMethod.GPS },
  { reviewId: 'rev_seed_07', permitId: 'permit_seed_07', userId: 'usr_user_07', locationId: 'loc_river_market', rating: 5, method: ReviewPermitMethod.GPS_PIN },
  { reviewId: 'rev_seed_08', permitId: 'permit_seed_08', userId: 'usr_user_08', locationId: 'loc_river_market', rating: 4, method: ReviewPermitMethod.GPS_PIN },
  { reviewId: 'rev_seed_09', permitId: 'permit_seed_09', userId: 'usr_user_09', locationId: 'loc_neon_arcade', rating: 5, method: ReviewPermitMethod.GPS },
  { reviewId: 'rev_seed_10', permitId: 'permit_seed_10', userId: 'usr_user_10', locationId: 'loc_neon_arcade', rating: 4, method: ReviewPermitMethod.GPS },
];

const reviewTagsByLocation: Record<string, string[]> = {
  loc_central_brew: ['coffee', 'quiet', 'wifi'],
  loc_harbor_bites: ['fresh', 'service', 'view'],
  loc_skyline_fitness: ['equipment', 'trainers', 'clean'],
  loc_river_market: ['produce', 'selection', 'value'],
  loc_neon_arcade: ['games', 'music', 'fun'],
};

const buildComment = (locationName: string, index: number): string =>
  `Verified visit ${index + 1} at ${locationName} confirmed excellent service, clear signage, and consistent quality throughout the full customer experience with trustworthy details.`;

const escapeXml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const buildSeedSvg = (
  locationName: string,
  addressText: string,
  [fromColor, toColor]: [string, string],
): string => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${fromColor}" />
      <stop offset="100%" stop-color="${toColor}" />
    </linearGradient>
  </defs>
  <rect width="1600" height="1000" fill="url(#bg)" />
  <rect x="80" y="80" width="1440" height="840" rx="36" fill="rgba(17,24,39,0.20)" />
  <text x="140" y="270" fill="#ffffff" font-size="84" font-family="Inter, system-ui, sans-serif" font-weight="700">
    ${escapeXml(locationName)}
  </text>
  <text x="140" y="355" fill="#e5e7eb" font-size="44" font-family="Inter, system-ui, sans-serif">
    ${escapeXml(addressText)}
  </text>
  <text x="140" y="870" fill="#f9fafb" font-size="34" font-family="Inter, system-ui, sans-serif">
    TellTheTruth Seed Image
  </text>
</svg>
`;

const prepareSeedMediaAssets = async (): Promise<void> => {
  await mkdir(uploadsDir, { recursive: true });
  const existingEntries = await readdir(uploadsDir, { withFileTypes: true });
  const filesToDelete = existingEntries
    .filter(
      (entry) =>
        entry.isFile() &&
        (entry.name.startsWith('seed-') || entry.name.startsWith('demo-cover-')),
    )
    .map((entry) => unlink(path.join(uploadsDir, entry.name)));
  await Promise.all(filesToDelete);

  await Promise.all(
    LOCATIONS.flatMap((location) => [
      writeFile(
        path.join(uploadsDir, location.coverImage),
        buildSeedSvg(location.name, location.addressText, location.palette),
        'utf8',
      ),
      writeFile(
        path.join(uploadsDir, location.galleryImage),
        buildSeedSvg(`${location.name} Gallery`, location.addressText, [
          location.palette[1],
          location.palette[0],
        ]),
        'utf8',
      ),
    ]),
  );
};

const resetDatabase = async (): Promise<void> => {
  await prisma.$transaction([
    prisma.moderationAuditLog.deleteMany(),
    prisma.report.deleteMany(),
    prisma.review.deleteMany(),
    prisma.reviewPermit.deleteMany(),
    prisma.verificationChallenge.deleteMany(),
    prisma.locationVerificationSettings.deleteMany(),
    prisma.locationMedia.deleteMany(),
    prisma.event.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.location.deleteMany(),
    prisma.user.deleteMany(),
  ]);
};

const ensureSchema = (): void => {
  execSync('pnpm exec prisma db push --accept-data-loss --schema prisma/schema.prisma', {
    cwd: apiRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: DEFAULT_DATABASE_URL,
    },
  });
};

const seedUsers = async (): Promise<void> => {
  const passwordHash = await argon2.hash(DEMO_PASSWORD);

  await prisma.user.createMany({
    data: USERS.map((user) => ({
      id: user.id,
      email: user.email,
      passwordHash,
      role: user.role,
    })),
  });
};

const seedLocations = async (): Promise<void> => {
  await prisma.location.createMany({
    data: LOCATIONS.map((location) => ({
      id: location.id,
      publicId: location.publicId,
      name: location.name,
      description: location.description,
      addressText: location.addressText,
      lat: location.lat,
      lng: location.lng,
      category: location.category,
      tags: location.tags,
      ownerUserId: location.ownerUserId,
      status: LocationStatus.ACTIVE,
    })),
  });

  await prisma.locationMedia.createMany({
    data: LOCATIONS.flatMap((location, index) => [
      {
        id: `media_cover_${index + 1}`,
        locationId: location.id,
        url: `/uploads/${location.coverImage}`,
        kind: MediaKind.COVER,
      },
      {
        id: `media_gallery_${index + 1}`,
        locationId: location.id,
        url: `/uploads/${location.galleryImage}`,
        kind: MediaKind.GALLERY,
      },
    ]),
  });

  const pinOneHash = await argon2.hash('2468');
  const pinTwoHash = await argon2.hash('1357');
  const pinRotateAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await prisma.locationVerificationSettings.createMany({
    data: [
      {
        locationId: 'loc_central_brew',
        pinModeEnabled: false,
        currentPinHash: null,
        pinRotatesAt: null,
      },
      {
        locationId: 'loc_harbor_bites',
        pinModeEnabled: true,
        currentPinHash: pinOneHash,
        pinRotatesAt: pinRotateAt,
      },
      {
        locationId: 'loc_skyline_fitness',
        pinModeEnabled: false,
        currentPinHash: null,
        pinRotatesAt: null,
      },
      {
        locationId: 'loc_river_market',
        pinModeEnabled: true,
        currentPinHash: pinTwoHash,
        pinRotatesAt: pinRotateAt,
      },
      {
        locationId: 'loc_neon_arcade',
        pinModeEnabled: false,
        currentPinHash: null,
        pinRotatesAt: null,
      },
    ],
  });
};

const seedInteractionEvents = async (): Promise<void> => {
  const baseEventTypes = [EventType.VIEW_LOCATION, EventType.CLICK_LOCATION, EventType.FAVORITE_ADD];
  const users = USERS.filter((user) => user.role === UserRole.USER);

  const events = LOCATIONS.flatMap((location, locationIndex) =>
    Array.from({ length: 30 }).map((_, eventIndex) => {
      const eventType = baseEventTypes[eventIndex % baseEventTypes.length] ?? EventType.VIEW_LOCATION;
      const user = users[eventIndex % users.length];
      const createdAt = new Date(
        Date.now() - (locationIndex * 30 + eventIndex) * 60 * 60 * 1000,
      );

      return {
        id: `evt_seed_${locationIndex + 1}_${eventIndex + 1}`,
        userId: user?.id ?? null,
        sessionId: `seed-session-${locationIndex + 1}-${(eventIndex % 5) + 1}`,
        eventType,
        locationId: location.id,
        dedupeKey: `seed:${location.id}:${eventIndex + 1}`,
        metadata: {
          seed: true,
          source: 'seed-script',
        },
        createdAt,
      };
    }),
  );

  await prisma.event.createMany({
    data: events,
  });
};

const seedVerifiedReviews = async (): Promise<void> => {
  for (const [index, reviewPlan] of REVIEW_PLANS.entries()) {
    const location = LOCATIONS.find((item) => item.id === reviewPlan.locationId);
    if (!location) {
      throw new Error(`Missing location for review plan ${reviewPlan.reviewId}`);
    }

    const issuedAt = new Date(Date.now() - (index + 1) * 24 * 60 * 60 * 1000);
    const expiresAt = new Date(issuedAt.getTime() + 10 * 60 * 1000);
    const usedAt = new Date(issuedAt.getTime() + 5 * 60 * 1000);
    const createdAt = new Date(issuedAt.getTime() + 6 * 60 * 1000);

    await prisma.reviewPermit.create({
      data: {
        id: reviewPlan.permitId,
        userId: reviewPlan.userId,
        locationId: reviewPlan.locationId,
        issuedAt,
        expiresAt,
        usedAt,
        method: reviewPlan.method,
      },
    });

    await prisma.review.create({
      data: {
        id: reviewPlan.reviewId,
        locationId: reviewPlan.locationId,
        userId: reviewPlan.userId,
        rating: reviewPlan.rating,
        tags: reviewTagsByLocation[reviewPlan.locationId] ?? ['verified', 'quality'],
        comment: buildComment(location.name, index),
        verifiedAt: usedAt,
        createdAt,
        status: ReviewStatus.VISIBLE,
      },
    });

    await prisma.event.createMany({
      data: [
        {
          id: `evt_verify_${index + 1}`,
          userId: reviewPlan.userId,
          sessionId: `seed-review-session-${index + 1}`,
          eventType: EventType.VERIFY_SUCCESS,
          locationId: reviewPlan.locationId,
          dedupeKey: `seed:verify:${reviewPlan.reviewId}`,
          metadata: { seed: true, method: reviewPlan.method },
          createdAt: usedAt,
        },
        {
          id: `evt_review_${index + 1}`,
          userId: reviewPlan.userId,
          sessionId: `seed-review-session-${index + 1}`,
          eventType: EventType.REVIEW_SUBMIT,
          locationId: reviewPlan.locationId,
          dedupeKey: `seed:review:${reviewPlan.reviewId}`,
          metadata: { seed: true, rating: reviewPlan.rating },
          createdAt,
        },
      ],
    });
  }
};

const seedReports = async (): Promise<void> => {
  await prisma.report.createMany({
    data: [
      {
        id: 'report_seed_01',
        reporterUserId: 'usr_user_01',
        targetType: ReportTargetType.REVIEW,
        targetId: 'rev_seed_03',
        reason: 'Review contains suspicious and potentially misleading details that should be checked.',
      },
      {
        id: 'report_seed_02',
        reporterUserId: 'usr_user_02',
        targetType: ReportTargetType.LOCATION,
        targetId: 'loc_neon_arcade',
        reason: 'Location information appears outdated and may need moderation verification.',
      },
    ],
  });
};

const main = async (): Promise<void> => {
  ensureSchema();
  await prepareSeedMediaAssets();
  await resetDatabase();
  await seedUsers();
  await seedLocations();
  await seedInteractionEvents();
  await seedVerifiedReviews();
  await seedReports();

  console.log('Seed complete.');
  console.log(`Database: ${DEFAULT_DATABASE_URL}`);
  console.log(`Users created: ${USERS.length}`);
  console.log(`Locations created: ${LOCATIONS.length}`);
  console.log(`Seed media generated in: ${uploadsDir}`);
  console.log('Verified reviews created: 10');
  console.log('Base interaction events created: 150');
};

void main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
