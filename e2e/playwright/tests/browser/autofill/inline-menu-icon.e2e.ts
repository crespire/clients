import { Page } from "@playwright/test";

import { ExtensionBrowser, popupUrl, test as base } from "../../../src/browser/fixtures";
import {
  InlineMenu,
  ListOpensOn,
  LoginFormSite,
  setListOpensOn,
} from "../../../src/browser/inline-menu";
import { LoginPage } from "../../../src/login";

// The popup redirects to a tab route (/tabs/vault or /tabs/current) once unlocked.
const VAULT_URL = /#\/tabs\//;

const test = base.extend<{
  listOpensOn: ListOpensOn;
  loginForm: LoginFormSite;
  site: Page;
  inlineMenu: InlineMenu;
}>({
  listOpensOn: [ListOpensOn.FieldFocus, { option: true }],

  loginForm: async ({}, use) => {
    const loginForm = await LoginFormSite.start();
    await use(loginForm);
    await loginForm.close();
  },

  /** A page with a login form, with the extension logged in. */
  site: async ({ context, popup, loginForm, listOpensOn }, use) => {
    const login = new LoginPage(popup);
    await login.logIn();
    await login.waitForVault(VAULT_URL);
    await setListOpensOn(popup, await popupUrl(context), listOpensOn);

    const site = await context.newPage();
    await site.goto(loginForm.origin);

    await use(site);
  },

  inlineMenu: async ({ site }, use) => {
    await use(new InlineMenu(site));
  },
});

test("the inline menu icon toggles a list that opens on field focus", async ({
  site,
  inlineMenu,
}) => {
  // Given a list that opened when the user focused the field
  await site.click("#username");
  await inlineMenu.expectListOpen();

  // When the user clicks the icon
  await inlineMenu.clickIcon();

  // Then the list closes and the icon stays
  await inlineMenu.expectListClosed();
  await inlineMenu.expectIconShown();

  // When the user clicks the icon again
  await inlineMenu.clickIcon();

  // Then the list opens again
  await inlineMenu.expectListOpen();
});

test.describe("with a list that opens on icon click", () => {
  test.use({ listOpensOn: ListOpensOn.IconClick });

  test("the inline menu icon toggles the list", async ({ site, inlineMenu }) => {
    // Given a focused field, which shows only the icon
    await site.click("#username");
    await inlineMenu.expectIconShown();
    await inlineMenu.expectListClosed();

    // When the user clicks the icon
    await inlineMenu.clickIcon();

    // Then the list opens
    await inlineMenu.expectListOpen();

    // When the user clicks the icon again
    await inlineMenu.clickIcon();

    // Then the list closes and the icon stays
    await inlineMenu.expectListClosed();
    await inlineMenu.expectIconShown();
  });
});

test("the inline menu icon goes away when the user leaves it after closing the list", async ({
  extensionBrowser,
  site,
  inlineMenu,
}) => {
  test.skip(
    extensionBrowser === ExtensionBrowser.Chromium,
    "Chromium sends no mouseout to the icon's iframe for Playwright's mouse, so the icon stays hovered",
  );

  // Given a list the user closed with the icon
  await site.click("#username");
  await inlineMenu.expectListOpen();
  await inlineMenu.clickIcon();
  await inlineMenu.expectListClosed();

  // When the user clicks elsewhere on the page
  await site.getByRole("heading").click();

  // Then the icon goes away
  await inlineMenu.expectIconHidden();
});
