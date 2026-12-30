import { randomUUID } from 'node:crypto';

type Row = Record<string, any>;

function matchesWhere(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'AND' && Array.isArray(cond)) {
      if (!cond.every((c) => matchesWhere(row, c))) return false;
      continue;
    }
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((c) => matchesWhere(row, c))) return false;
      continue;
    }

    const val = row[key];
    if (cond === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (typeof cond === 'object' && !(cond instanceof Date)) {
      if ('in' in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(val)) return false;
      }
      if ('gt' in cond) {
        if (!(val > cond.gt)) return false;
      }
      if ('gte' in cond) {
        if (!(val >= cond.gte)) return false;
      }
      if ('lt' in cond) {
        if (!(val < cond.lt)) return false;
      }
      if ('lte' in cond) {
        if (!(val <= cond.lte)) return false;
      }
      if ('has' in cond) {
        if (!Array.isArray(val) || !val.includes(cond.has)) return false;
      }
      continue;
    }
    if (val instanceof Date && cond instanceof Date) {
      if (val.getTime() !== cond.getTime()) return false;
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applyUpdate(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined) continue;
    if (val && typeof val === 'object' && !(val instanceof Date) && 'increment' in val) {
      next[key] = Number(next[key] ?? 0) + Number(val.increment);
    } else {
      next[key] = val;
    }
  }
  if ('updatedAt' in next && data.updatedAt === undefined) {
    next.updatedAt = new Date();
  }
  return next;
}

export class InMemoryPrismaService {
  readonly tables = {
    users: [] as Row[],
    userRoleAssignments: [] as Row[],
    sessions: [] as Row[],
    otpChallenges: [] as Row[],
    legalDocumentVersions: [] as Row[],
    consents: [] as Row[],
    cities: [] as Row[],
    specialties: [] as Row[],
    professionalProfiles: [] as Row[],
    professionalSpecialties: [] as Row[],
    professionalZones: [] as Row[],
    professionalUnavailabilities: [] as Row[],
    kycDossiers: [] as Row[],
    kycDocuments: [] as Row[],
    kycDecisionLogs: [] as Row[],
    reviews: [] as Row[],
    cabinets: [] as Row[],
    idempotencyKeys: [] as Row[],
    auditLogs: [] as Row[],
  };

  async onModuleInit(): Promise<void> {}
  async onModuleDestroy(): Promise<void> {}

  async $executeRaw(): Promise<number> {
    return 0;
  }

  async $transaction<T>(fnOrArray: ((tx: this) => Promise<T>) | Promise<unknown>[]): Promise<T> {
    if (Array.isArray(fnOrArray)) {
      return Promise.all(fnOrArray) as unknown as T;
    }
    return fnOrArray(this);
  }

  async withRlsContext<T>(_ctx: unknown, fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  private hydrateUser(u: Row, include?: Row): Row {
    const out: Row = { ...u };
    if (include?.roles) {
      out.roles = this.tables.userRoleAssignments.filter(
        (r) => r.userId === u.id && matchesWhere(r, include.roles.where),
      );
    }
    if (include?.professionalProfile) {
      out.professionalProfile =
        this.tables.professionalProfiles.find((p) => p.userId === u.id) ?? null;
    }
    return out;
  }

  private hydrateProfile(p: Row, include?: Row): Row {
    const out: Row = { ...p };
    if (include?.user) {
      out.user = this.tables.users.find((u) => u.id === p.userId) ?? null;
    }
    if (include?.kycDossier) {
      const d =
        this.tables.kycDossiers.find((k) => k.professionalProfileId === p.id) ?? null;
      out.kycDossier = d ? this.hydrateKycDossier(d, include.kycDossier.include) : null;
    }
    if (include?.primaryCabinet) {
      out.primaryCabinet = p.primaryCabinetId
        ? this.tables.cabinets.find((c) => c.id === p.primaryCabinetId) ?? null
        : null;
    }
    if (include?.specialties) {
      out.specialties = this.tables.professionalSpecialties
        .filter((ps) => ps.profileId === p.id)
        .map((ps) => ({
          ...ps,
          specialty: this.tables.specialties.find((s) => s.id === ps.specialtyId),
        }));
    }
    if (include?.zones) {
      out.zones = this.tables.professionalZones
        .filter((pz) => pz.profileId === p.id)
        .map((pz) => ({
          ...pz,
          city: this.tables.cities.find((c) => c.id === pz.cityId),
        }));
    }
    if (include?.unavailabilities) {
      out.unavailabilities = this.tables.professionalUnavailabilities.filter(
        (u) => u.profileId === p.id,
      );
    }
    if (include?.reviews) {
      out.reviews = this.tables.reviews
        .filter((r) => r.professionalProfileId === p.id && matchesWhere(r, include.reviews.where))
        .map((r) => ({
          ...r,
          author: this.tables.users.find((u) => u.id === r.authorUserId),
        }));
    }
    return out;
  }

  private hydrateKycDossier(d: Row, include?: Row): Row {
    const out: Row = { ...d };
    if (include?.documents) {
      out.documents = this.tables.kycDocuments
        .filter((doc) => doc.kycDossierId === d.id)
        .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
    }
    if (include?.profile) {
      out.profile =
        this.tables.professionalProfiles.find((p) => p.id === d.professionalProfileId) ??
        null;
    }
    if (include?._count) {
      out._count = {
        documents: this.tables.kycDocuments.filter((doc) => doc.kycDossierId === d.id)
          .length,
      };
    }
    return out;
  }

  readonly user = {
    findUnique: async ({ where, include }: Row) => {
      const found = this.tables.users.find((u) => matchesWhere(u, where));
      return found ? this.hydrateUser(found, include) : null;
    },
    create: async ({ data }: Row) => {
      const now = new Date();
      const row: Row = {
        id: data.id ?? randomUUID(),
        email: data.email ?? null,
        phone: data.phone ?? null,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        passwordHash: null,
        firstName: data.firstName,
        lastName: data.lastName,
        preferredLocale: data.preferredLocale ?? 'FR',
        timezone: 'Africa/Douala',
        status: data.status ?? 'PENDING_VERIFICATION',
        mfaEnabled: data.mfaEnabled ?? false,
        mfaSecretEncrypted: data.mfaSecretEncrypted ?? null,
        mfaEnforcedAt: null,
        lastLoginAt: null,
        deletedAt: null,
        anonymizedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.tables.users.push(row);
      return row;
    },
    update: async ({ where, data, include }: Row) => {
      const idx = this.tables.users.findIndex((u) => matchesWhere(u, where));
      if (idx === -1) throw new Error('User not found');
      this.tables.users[idx] = applyUpdate(this.tables.users[idx]!, data);
      return this.hydrateUser(this.tables.users[idx]!, include);
    },
  };

  readonly userRoleAssignment = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: randomUUID(),
        userId: data.userId,
        role: data.role,
        grantedAt: new Date(),
        grantedBy: data.grantedBy ?? null,
        revokedAt: null,
      };
      this.tables.userRoleAssignments.push(row);
      return row;
    },
  };

  readonly session = {
    findUnique: async ({ where, include }: Row) => {
      const s = this.tables.sessions.find((item) => matchesWhere(item, where));
      if (!s) return null;
      const out: Row = { ...s };
      if (include?.user) {
        const u = this.tables.users.find((user) => user.id === s.userId);
        out.user = u ? this.hydrateUser(u, include.user.include) : null;
      }
      return out;
    },
    findFirst: async ({ where }: Row) =>
      this.tables.sessions.find((s) => matchesWhere(s, where)) ?? null,
    findMany: async ({ where }: Row) =>
      this.tables.sessions.filter((s) => matchesWhere(s, where)),
    create: async ({ data }: Row) => {
      const now = new Date();
      const row: Row = {
        id: data.id ?? randomUUID(),
        userId: data.userId,
        tokenHash: data.tokenHash,
        deviceLabel: data.deviceLabel ?? null,
        userAgent: data.userAgent ?? null,
        ipAddress: data.ipAddress ?? null,
        activeCabinetId: data.activeCabinetId ?? null,
        mfaVerifiedAt: data.mfaVerifiedAt ?? null,
        lastSeenAt: now,
        expiresAt: data.expiresAt,
        revokedAt: null,
        revokeReason: null,
        createdAt: now,
      };
      this.tables.sessions.push(row);
      return row;
    },
    update: async ({ where, data }: Row) => {
      const idx = this.tables.sessions.findIndex((s) => matchesWhere(s, where));
      if (idx === -1) throw new Error('Session not found');
      this.tables.sessions[idx] = applyUpdate(this.tables.sessions[idx]!, data);
      return this.tables.sessions[idx]!;
    },
  };

  readonly otpChallenge = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: randomUUID(),
        userId: data.userId ?? null,
        channel: data.channel,
        destination: data.destination,
        purpose: data.purpose,
        codeHash: data.codeHash,
        attempts: data.attempts ?? 0,
        maxAttempts: data.maxAttempts ?? 5,
        ipAddress: data.ipAddress ?? null,
        expiresAt: data.expiresAt,
        consumedAt: null,
        createdAt: new Date(),
      };
      this.tables.otpChallenges.push(row);
      return row;
    },
    findFirst: async ({ where }: Row) => {
      const list = this.tables.otpChallenges
        .filter((c) => matchesWhere(c, where))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return list[0] ?? null;
    },
    update: async ({ where, data }: Row) => {
      const idx = this.tables.otpChallenges.findIndex((c) => matchesWhere(c, where));
      if (idx === -1) throw new Error('OtpChallenge not found');
      this.tables.otpChallenges[idx] = applyUpdate(this.tables.otpChallenges[idx]!, data);
      return this.tables.otpChallenges[idx]!;
    },
    updateMany: async ({ where, data }: Row) => {
      let count = 0;
      this.tables.otpChallenges = this.tables.otpChallenges.map((c) => {
        if (matchesWhere(c, where)) {
          count += 1;
          return applyUpdate(c, data);
        }
        return c;
      });
      return { count };
    },
  };

  readonly legalDocumentVersion = {
    findMany: async ({ where }: Row) =>
      this.tables.legalDocumentVersions.filter((d) => matchesWhere(d, where)),
  };

  readonly consent = {
    createMany: async ({ data }: { data: Row[] }) => {
      for (const item of data) {
        this.tables.consents.push({
          id: randomUUID(),
          ...item,
          grantedAt: new Date(),
          withdrawnAt: null,
        });
      }
      return { count: data.length };
    },
  };

  readonly city = {
    findMany: async ({ where }: Row) =>
      this.tables.cities
        .filter((c) => matchesWhere(c, where))
        .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100)),
  };

  readonly specialty = {
    findMany: async ({ where }: Row) =>
      this.tables.specialties
        .filter((s) => matchesWhere(s, where))
        .sort((a, b) => (a.sortOrder ?? 100) - (b.sortOrder ?? 100)),
  };

  readonly professionalProfile = {
    findUnique: async ({ where, include }: Row) => {
      const found = this.tables.professionalProfiles.find((p) => matchesWhere(p, where));
      return found ? this.hydrateProfile(found, include) : null;
    },
    findMany: async ({ where, include }: Row) => {
      const filtered = this.tables.professionalProfiles.filter((p) => {
        if (!where) return true;
        const { user: userWhere, specialties: specWhere, zones: zoneWhere, ...scalarWhere } =
          where;
        if (!matchesWhere(p, scalarWhere)) return false;
        if (userWhere) {
          const u = this.tables.users.find((user) => user.id === p.userId);
          if (!u || !matchesWhere(u, userWhere)) return false;
        }
        if (specWhere?.some?.specialty?.slug) {
          const slug = specWhere.some.specialty.slug;
          const hasSpec = this.tables.professionalSpecialties.some(
            (ps) =>
              ps.profileId === p.id &&
              this.tables.specialties.some((s) => s.id === ps.specialtyId && s.slug === slug),
          );
          if (!hasSpec) return false;
        }
        if (zoneWhere?.some?.city?.code) {
          const code = zoneWhere.some.city.code;
          const hasZone = this.tables.professionalZones.some(
            (pz) =>
              pz.profileId === p.id &&
              this.tables.cities.some((c) => c.id === pz.cityId && c.code === code),
          );
          if (!hasZone) return false;
        }
        return true;
      });
      return filtered.map((p) => this.hydrateProfile(p, include));
    },
    create: async ({ data }: Row) => {
      const now = new Date();
      const row: Row = {
        id: data.id ?? randomUUID(),
        userId: data.userId,
        slug: data.slug,
        displayName: data.displayName,
        profession: data.profession ?? 'AVOCAT',
        barAssociation: data.barAssociation ?? null,
        barNumber: data.barNumber ?? null,
        oathDate: data.oathDate ?? null,
        bioFr: data.bioFr ?? null,
        bioEn: data.bioEn ?? null,
        languages: data.languages ?? ['FR'],
        consultationModes: data.consultationModes ?? ['IN_PERSON', 'PHONE'],
        indicativeFeeMinXaf: data.indicativeFeeMinXaf ?? null,
        indicativeFeeMaxXaf: data.indicativeFeeMaxXaf ?? null,
        indicativeFeeNote: data.indicativeFeeNote ?? null,
        yearsExperience: data.yearsExperience ?? null,
        avatarObjectKey: null,
        availabilityStatus: data.availabilityStatus ?? 'AVAILABLE',
        availabilityUntil: null,
        acceptingNewRequests: data.acceptingNewRequests ?? true,
        isPubliclyListed: data.isPubliclyListed ?? false,
        ratingAverage: data.ratingAverage ?? null,
        reviewCount: data.reviewCount ?? 0,
        isVerified: data.isVerified ?? false,
        verifiedAt: data.verifiedAt ?? null,
        verifiedExpiresAt: data.verifiedExpiresAt ?? null,
        subscriptionTier: data.subscriptionTier ?? 'NONE',
        primaryCabinetId: data.primaryCabinetId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.tables.professionalProfiles.push(row);
      return row;
    },
    update: async ({ where, data }: Row) => {
      const idx = this.tables.professionalProfiles.findIndex((p) => matchesWhere(p, where));
      if (idx === -1) throw new Error('Profile not found');
      this.tables.professionalProfiles[idx] = applyUpdate(
        this.tables.professionalProfiles[idx]!,
        data,
      );
      return this.tables.professionalProfiles[idx]!;
    },
    updateMany: async ({ where, data }: Row) => {
      let count = 0;
      this.tables.professionalProfiles = this.tables.professionalProfiles.map((p) => {
        if (matchesWhere(p, where)) {
          count += 1;
          return applyUpdate(p, data);
        }
        return p;
      });
      return { count };
    },
  };

  readonly professionalSpecialty = {
    deleteMany: async ({ where }: Row) => {
      this.tables.professionalSpecialties = this.tables.professionalSpecialties.filter(
        (ps) => !matchesWhere(ps, where),
      );
    },
    createMany: async ({ data }: { data: Row[] }) => {
      this.tables.professionalSpecialties.push(...data);
    },
  };

  readonly professionalZone = {
    deleteMany: async ({ where }: Row) => {
      this.tables.professionalZones = this.tables.professionalZones.filter(
        (pz) => !matchesWhere(pz, where),
      );
    },
    createMany: async ({ data }: { data: Row[] }) => {
      this.tables.professionalZones.push(...data);
    },
  };

  readonly professionalUnavailability = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: randomUUID(),
        ...data,
        createdAt: new Date(),
      };
      this.tables.professionalUnavailabilities.push(row);
      return row;
    },
    findFirst: async ({ where }: Row) =>
      this.tables.professionalUnavailabilities.find((u) => matchesWhere(u, where)) ?? null,
    delete: async ({ where }: Row) => {
      this.tables.professionalUnavailabilities =
        this.tables.professionalUnavailabilities.filter((u) => !matchesWhere(u, where));
    },
  };

  readonly kycDossier = {
    create: async ({ data }: Row) => {
      const now = new Date();
      const row: Row = {
        id: data.id ?? randomUUID(),
        professionalProfileId: data.professionalProfileId,
        status: data.status ?? 'INCOMPLET',
        submittedAt: data.submittedAt ?? null,
        reviewedById: data.reviewedById ?? null,
        reviewedAt: data.reviewedAt ?? null,
        validUntil: data.validUntil ?? null,
        decisionReason: data.decisionReason ?? null,
        publicNote: data.publicNote ?? null,
        version: data.version ?? 1,
        createdAt: now,
        updatedAt: now,
      };
      this.tables.kycDossiers.push(row);
      return row;
    },
    findUnique: async ({ where, include }: Row) => {
      const found = this.tables.kycDossiers.find((d) => matchesWhere(d, where));
      return found ? this.hydrateKycDossier(found, include) : null;
    },
    findUniqueOrThrow: async ({ where, include }: Row) => {
      const found = this.tables.kycDossiers.find((d) => matchesWhere(d, where));
      if (!found) throw new Error('KycDossier not found');
      return this.hydrateKycDossier(found, include);
    },
    count: async ({ where }: Row) =>
      this.tables.kycDossiers.filter((d) => matchesWhere(d, where)).length,
    findMany: async ({ where, include, skip = 0, take = 50 }: Row) =>
      this.tables.kycDossiers
        .filter((d) => matchesWhere(d, where))
        .slice(skip, skip + take)
        .map((d) => this.hydrateKycDossier(d, include)),
    update: async ({ where, data, include }: Row) => {
      const idx = this.tables.kycDossiers.findIndex((d) => matchesWhere(d, where));
      if (idx === -1) throw new Error('KycDossier not found');
      this.tables.kycDossiers[idx] = applyUpdate(this.tables.kycDossiers[idx]!, data);
      return this.hydrateKycDossier(this.tables.kycDossiers[idx]!, include);
    },
    updateMany: async ({ where, data }: Row) => {
      let count = 0;
      this.tables.kycDossiers = this.tables.kycDossiers.map((d) => {
        if (matchesWhere(d, where)) {
          count += 1;
          return applyUpdate(d, data);
        }
        return d;
      });
      return { count };
    },
  };

  readonly kycDocument = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: data.id ?? randomUUID(),
        ...data,
        rejectionReason: data.rejectionReason ?? null,
        expiresAt: data.expiresAt ?? null,
        uploadedAt: new Date(),
        reviewedAt: null,
      };
      this.tables.kycDocuments.push(row);
      return row;
    },
    findFirst: async ({ where }: Row) =>
      this.tables.kycDocuments.find((d) => matchesWhere(d, where)) ?? null,
  };

  readonly kycDecisionLog = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: randomUUID(),
        ...data,
        createdAt: new Date(),
      };
      this.tables.kycDecisionLogs.push(row);
      return row;
    },
  };

  readonly idempotencyKey = {
    findUnique: async ({ where }: Row) => {
      const ks = where.key_scope;
      return (
        this.tables.idempotencyKeys.find(
          (i) => i.key === ks.key && i.scope === ks.scope,
        ) ?? null
      );
    },
    upsert: async ({ where, create, update }: Row) => {
      const ks = where.key_scope;
      const idx = this.tables.idempotencyKeys.findIndex(
        (i) => i.key === ks.key && i.scope === ks.scope,
      );
      if (idx === -1) {
        const row: Row = { id: randomUUID(), ...create, createdAt: new Date() };
        this.tables.idempotencyKeys.push(row);
        return row;
      }
      this.tables.idempotencyKeys[idx] = applyUpdate(
        this.tables.idempotencyKeys[idx]!,
        update,
      );
      return this.tables.idempotencyKeys[idx]!;
    },
  };

  readonly auditLog = {
    create: async ({ data }: Row) => {
      const row: Row = {
        id: randomUUID(),
        occurredAt: new Date(),
        ...data,
      };
      this.tables.auditLogs.push(row);
      return row;
    },
  };
}
