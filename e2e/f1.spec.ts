import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const SCREENSHOT_DIR =
  "/home/merveille/.gemini/antigravity/brain/ad1d566f-e649-4610-972c-255eb7cbde03/scratch";

const MOCK_REFERENTIALS = {
  cities: [
    { id: "city-yde", code: "YAOUNDE", nameFr: "Yaoundé", region: "Centre" },
    { id: "city-dla", code: "DOUALA", nameFr: "Douala", region: "Littoral" },
  ],
  specialties: [
    { id: "spec-travail", slug: "droit-du-travail", nameFr: "Droit du travail" },
    { id: "spec-famille", slug: "droit-de-la-famille", nameFr: "Droit de la famille" },
  ],
};

const MOCK_PRO_CARD = {
  id: "pro-1",
  slug: "me-aline-ngono-yaounde",
  displayName: "Me Aline Ngono",
  profession: "AVOCAT",
  barAssociation: "Barreau du Cameroun",
  verifiedBadge: {
    isVerified: true,
    verificationScopeFr:
      "Identité et attestation d’inscription au Barreau contrôlées manuellement.",
    verifiedAt: "2026-10-01T10:00:00.000Z",
  },
  cities: [{ id: "city-yde", code: "YAOUNDE", nameFr: "Yaoundé", region: "Centre" }],
  specialties: [
    { id: "spec-travail", slug: "droit-du-travail", nameFr: "Droit du travail" },
  ],
  indicativeFeeMinXaf: 25000,
  indicativeFeeMaxXaf: 50000,
  availabilityStatus: "AVAILABLE",
  consultationModes: ["IN_PERSON", "PHONE"],
  rating: {
    hasReviews: false,
    reviewCount: 0,
    average: null,
  },
};

const MOCK_PRO_DETAIL = {
  ...MOCK_PRO_CARD,
  cabinetPublicName: "Cabinet Ngono & Associés",
  availabilityUntil: null,
  contactPolicyNoteFr:
    "Vos coordonnées et celles du professionnel restent protégées. Les coordonnées directes sont communiquées uniquement après acceptation de votre demande et votre consentement.",
  oathYear: 2016,
  yearsExperience: 10,
  indicativeFeeNote: "Consultation initiale de 45 minutes.",
  languages: ["FR", "EN"],
  acceptingNewRequests: true,
  bioFr: "Avocate inscrite au Barreau du Cameroun, dédiée au droit du travail.",
  bioEn: null,
  unavailabilities: [],
};

function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });
  return { consoleErrors, pageErrors };
}

async function mockPublicApi(page: Page, options?: { authenticated?: boolean }) {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;

    if (pathname === "/api/v1/auth/me") {
      if (options?.authenticated) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            user: {
              id: "user-1",
              email: "justiciable@exemple.cm",
              phone: null,
              firstName: "Jean",
              lastName: "Mbarga",
              preferredLocale: "FR",
              roles: ["JUSTICIABLE"],
              mfaEnabled: false,
              mfaRequired: false,
            },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user: null }),
      });
    }

    if (pathname === "/api/v1/public/referentials") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_REFERENTIALS),
      });
    }

    if (pathname === "/api/v1/public/professionals") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [MOCK_PRO_CARD],
          pagination: {
            page: 1,
            pageSize: 12,
            totalItems: 1,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        }),
      });
    }

    if (pathname === `/api/v1/public/professionals/${MOCK_PRO_DETAIL.slug}`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_PRO_DETAIL),
      });
    }

    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "NOT_FOUND", message: "Introuvable" } }),
    });
  });
}

test.describe("F1 — Parcours publics, authentification et conformité UI", () => {
  test("Accueil / sans session : auth/me renvoie 200 { user: null } sans erreur console/pageerror", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await mockPublicApi(page);

    const authMeResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/v1/auth/me",
    );
    await page.goto("/");

    const response = await authMeResponse;
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ user: null });
    await expect(page.locator("h1")).toContainText(
      "Trouvez le professionnel du droit qu’il vous faut",
    );
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("AppShell : auth/me en 500 affiche une alerte réessayable, puis la retire après 200 anonyme", async ({
    page,
  }) => {
    await mockPublicApi(page);
    let authMeRequestCount = 0;
    await page.route("**/api/v1/auth/me", async (route) => {
      authMeRequestCount += 1;
      if (authMeRequestCount === 1) {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "INTERNAL_ERROR", message: "Erreur serveur simulée" },
          }),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user: null }),
      });
    });

    const initialAuthResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/v1/auth/me",
    );
    await page.goto("/");
    expect((await initialAuthResponse).status()).toBe(500);

    const sessionAlert = page
      .getByRole("alert")
      .filter({ hasText: "Impossible de vérifier votre session" });
    await expect(sessionAlert).toBeVisible();
    await expect(sessionAlert).toContainText("Impossible de vérifier votre session");
    const retryResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/v1/auth/me",
    );
    await sessionAlert.getByRole("button", { name: "Réessayer" }).click();

    const retriedAuthResponse = await retryResponse;
    expect(retriedAuthResponse.status()).toBe(200);
    expect(await retriedAuthResponse.json()).toEqual({ user: null });
    await expect(sessionAlert).toBeHidden();
    expect(authMeRequestCount).toBe(2);
  });

  test("1. Accueil / : 360px, 768px & 1440px, 0 débordement, 1 h1, 1 bouton or, redirection recherche", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await mockPublicApi(page);

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText(
        "Trouvez le professionnel du droit qu’il vous faut",
      );

      // Zéro débordement horizontal
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);

      // 1 seul bouton or (bg-gold)
      const goldCount = await page.locator("button.bg-gold, a.bg-gold").count();
      expect(goldCount).toBe(1);

      // Zéro fausse donnée sur la page d'accueil
      const bodyText = await page.locator("main").innerText();
      expect(bodyText).not.toMatch(/Lorem ipsum/i);
      expect(bodyText).not.toMatch(/Me\s+[A-Z][a-z]+/);

      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, `saas-home-${viewport.width}px.png`),
        fullPage: true,
      });
    }

    // Redirection recherche vers /annuaire?q=...
    await page
      .getByLabel(/Nom, spécialité ou ville/i)
      .fill("Yaounde");
    await page
      .locator("main")
      .getByRole("button", { name: "Rechercher" })
      .click();
    await expect(page).toHaveURL(/\/annuaire\?q=Yaounde/);
    expect(pageErrors).toEqual([]);
  });

  test("2. Annuaire /annuaire : recherche Yaounde, filtres URL persistants, VerifiedBadge non-or, 0 avis, captures 1440px/768px/360px", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await mockPublicApi(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/annuaire");

    await expect(page.getByText("Me Aline Ngono")).toBeVisible();
    await expect(page.getByText("Aucun avis pour le moment")).toBeVisible();

    // VerifiedBadge jamais or (fond vert ok-bg, jamais bg-gold)
    const badge = page.locator("span.rounded-full", { hasText: "Vérifié" }).first();
    await expect(badge).toBeVisible();
    const badgeClass = await badge.getAttribute("class");
    expect(badgeClass).toContain("bg-ok-bg");
    expect(badgeClass).not.toContain("bg-gold");

    // Recherche Yaounde + filtre profession persistants dans l'URL
    await page.getByLabel(/Rechercher par nom/i).fill("Yaounde");
    await page.locator("main").getByRole("button", { name: "Rechercher" }).click();
    await expect(page).toHaveURL(/q=Yaounde/);

    await page.getByLabel(/^Profession/i).selectOption("AVOCAT");
    await expect(page).toHaveURL(/profession=AVOCAT/);

    await page.reload();
    await expect(page).toHaveURL(/q=Yaounde/);
    await expect(page).toHaveURL(/profession=AVOCAT/);
    await expect(page.getByLabel(/^Profession/i)).toHaveValue("AVOCAT");

    // Captures d'écran et vérification débordement horizontal 1440px, 768px et 360px
    const overflow1440 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow1440).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "saas-annuaire-1440px.png"),
      fullPage: true,
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await expect(page.getByText("Me Aline Ngono")).toBeVisible();
    const overflow768 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow768).toBe(false);

    await page.setViewportSize({ width: 360, height: 800 });
    await expect(page.getByText("Me Aline Ngono")).toBeVisible();
    const overflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow360).toBe(false);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "saas-annuaire-360px.png"),
      fullPage: true,
    });

    expect(pageErrors).toEqual([]);
  });

  test("2b. Annuaire /annuaire cas d'échec : zéro résultat, erreur API 500, réseau lent (Skeleton)", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);

    // 1. Réseau lent -> Skeleton visible
    await page.route("**/api/v1/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/api/v1/auth/me") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        });
      }
      if (pathname === "/api/v1/public/referentials") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(MOCK_REFERENTIALS),
        });
      }
      if (pathname === "/api/v1/public/professionals") {
        await new Promise((r) => setTimeout(r, 900));
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            items: [],
            pagination: {
              page: 1,
              pageSize: 12,
              totalItems: 0,
              totalPages: 0,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          }),
        });
      }
      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.goto("/annuaire?q=Introuvable");
    await expect(page.locator(".ui-skeleton").first()).toBeVisible();

    // 2. Zéro résultat -> EmptyState + Réinitialiser les filtres
    await expect(page.getByText("Aucun professionnel trouvé")).toBeVisible();
    const resetBtn = page.getByRole("button", { name: "Réinitialiser les filtres" }).last();
    await expect(resetBtn).toBeVisible();
    await resetBtn.click();
    await expect(page).toHaveURL(/\/annuaire$/);

    // 3. Erreur API 500 -> Alert dans la page
    await page.unroute("**/api/v1/**");
    await page.route("**/api/v1/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/api/v1/auth/me") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        });
      }
      if (pathname === "/api/v1/public/referentials") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(MOCK_REFERENTIALS),
        });
      }
      if (pathname === "/api/v1/public/professionals") {
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "INTERNAL_ERROR", message: "Erreur serveur simulée" },
          }),
        });
      }
      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.reload();
    await expect(
      page.getByText("Impossible de charger l’annuaire"),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("3. Fiche /professionnels/[slug] : retour annuaire, glossaire, tarif FCFA entier, confidentialité", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await mockPublicApi(page);

    await page.goto(`/professionnels/${MOCK_PRO_DETAIL.slug}`);

    await expect(page.locator("h1")).toContainText("Me Aline Ngono");
    const backLink = page.getByRole("link", { name: "Retour à l’annuaire" });
    await expect(backLink).toHaveAttribute("href", "/annuaire");

    // Encart confidentialité coordonnées
    await expect(page.getByText("Confidentialité des coordonnées")).toBeVisible();

    // Glossaire intégré
    await expect(
      page.getByText(/Ordre professionnel auquel est inscrit l’avocat/i),
    ).toBeVisible();
    await expect(
      page.getByText(/Prestation de serment/i).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Honoraires indicatifs : fourchette de prix/i),
    ).toBeVisible();

    // Tarif FCFA entier (sans décimale)
    const feeText = await page.locator("dd", { hasText: "FCFA" }).first().innerText();
    expect(feeText).toMatch(/25[\s\u202f]000 FCFA/);
    expect(feeText).not.toMatch(/[.,]\d+\s*FCFA/);

    expect(pageErrors).toEqual([]);
  });

  test("4. Connexion /connexion : onglets, consentement obligatoire, 401/429, protection double clic", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    let otpRequestCount = 0;
    let otpMode: "ok" | "429" = "ok";

    await page.route("**/api/v1/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/api/v1/auth/me") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        });
      }
      if (pathname === "/api/v1/auth/otp/request") {
        otpRequestCount += 1;
        await new Promise((r) => setTimeout(r, 300));
        if (otpMode === "429") {
          return route.fulfill({
            status: 429,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code: "RATE_LIMITED",
                message: "Trop de tentatives. Patientez quelques minutes.",
              },
            }),
          });
        }
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            accepted: true,
            channel: "EMAIL",
            expiresInSeconds: 300,
            message: "Code envoyé par e-mail.",
          }),
        });
      }
      if (pathname === "/api/v1/auth/otp/verify") {
        return route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "UNAUTHENTICATED",
              message: "Code de vérification invalide ou expiré.",
            },
          }),
        });
      }
      return route.fulfill({ status: 404, body: "{}" });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/connexion");
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "saas-connexion-1440px.png"),
      fullPage: true,
    });

    // Onglet Inscription : consentement obligatoire
    await page.getByRole("tab", { name: "Créer un compte" }).click();
    const registerPanel = page.getByRole("tabpanel", { name: "Créer un compte" });
    await registerPanel.getByLabel(/^Prénom/i).fill("Aline");
    await registerPanel.getByLabel(/^Nom/i).fill("Ngono");
    await registerPanel.getByLabel(/Adresse e-mail/i).fill("aline@exemple.cm");
    await registerPanel.getByRole("button", { name: "Créer mon compte" }).click();
    await expect(page.getByText(/Conditions Générales/i)).toBeVisible();
    expect(otpRequestCount).toBe(0);

    // Onglet Connexion : erreur 429 affichée proprement
    await page.getByRole("tab", { name: "Se connecter" }).click();
    const loginPanel = page.getByRole("tabpanel", { name: "Se connecter" });
    otpMode = "429";
    await loginPanel.getByLabel(/Adresse e-mail/i).fill("test@exemple.cm");
    await loginPanel.getByRole("button", { name: "Recevoir le code par e-mail" }).click();
    await expect(page.getByText(/Trop de tentatives/i)).toBeVisible();

    // Protection double clic sur envoi OTP (1 seul appel réseau)
    otpMode = "ok";
    otpRequestCount = 0;
    const submitBtn = loginPanel.getByRole("button", {
      name: "Recevoir le code par e-mail",
    });
    await submitBtn.dblclick();
    await expect(
      page.getByText("Saisissez votre code de vérification"),
    ).toBeVisible();
    expect(otpRequestCount).toBe(1);

    // Erreur 401 sur vérification OTP
    await page.getByLabel(/Code à 6 chiffres/i).fill("000000");
    await page.getByRole("button", { name: "Vérifier et se connecter" }).click();
    await expect(
      page.getByText("Code de vérification invalide ou expiré."),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("5. Accès /espace-pro et /admin/kyc sans session -> connexion requise et accès refusé propres", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);

    // auth/me signale une session absente par 200 { user: null };
    // les routes protégées restent en 401.
    await page.route("**/api/v1/**", async (route) => {
      if (new URL(route.request().url()).pathname === "/api/v1/auth/me") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        });
      }
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "UNAUTHENTICATED", message: "Non authentifié" },
        }),
      });
    });

    await page.goto("/espace-pro");
    await expect(page.getByText("Connexion requise")).toBeVisible();
    await expect(
      page.locator("main").getByRole("link", { name: "Se connecter" }),
    ).toHaveAttribute(
      "href",
      "/connexion",
    );

    await page.goto("/admin/kyc");
    await expect(page.getByText("Connexion requise")).toBeVisible();

    // Cas 403 accès refusé
    await page.unroute("**/api/v1/**");
    await page.route("**/api/v1/**", async (route) => {
      if (new URL(route.request().url()).pathname === "/api/v1/auth/me") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ user: null }),
        });
      }
      return route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "FORBIDDEN", message: "Accès refusé" },
        }),
      });
    });

    await page.goto("/espace-pro");
    await expect(page.getByText("Accès refusé").first()).toBeVisible();

    await page.goto("/admin/kyc");
    await expect(page.getByText("Accès refusé").first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("6. Navigation clavier (Tab, focus visible) et 0 console.error / pageerror", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // Vérifie également le contexte utilisateur authentifié avec le mock dédié.
    await mockPublicApi(page, { authenticated: true });
    const authMeResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/v1/auth/me",
    );
    await page.goto("/");
    const response = await authMeResponse;
    expect(response.status()).toBe(200);
    expect((await response.json()).user).toMatchObject({
      id: "user-1",
      roles: ["JUSTICIABLE"],
    });

    const focusedTags: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      const activeTag = await page.evaluate(
        () => document.activeElement?.tagName ?? "",
      );
      focusedTags.push(activeTag);
    }

    expect(focusedTags.some((t) => ["A", "BUTTON", "INPUT", "SELECT"].includes(t))).toBe(true);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("7. Route /design en production (next start) -> statut HTTP 404", async ({
    request,
  }) => {
    const response = await request.get("/design");
    expect(response.status()).toBe(404);
  });
});
