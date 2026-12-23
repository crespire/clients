import { createServer, Server } from "node:http";
import { AddressInfo } from "node:net";

import { expect, Frame, Page } from "@playwright/test";

// Settings → Autofill (apps/browser/src/popup/app-routing.module.ts).
const AUTOFILL_ROUTE = "#/autofill";
const SHOW_ON_ICON_CHECKBOX = "#show-autofill-suggestions-on-icon";
const SHOW_INLINE_MENU_CHECKBOX = "#show-inline-menu";

const BUTTON_PAGE = "overlay/menu-button.html";
const LIST_PAGE = "overlay/menu-list.html";

const HOST = "localhost";
const LOGIN_FORM_HTML = `<!doctype html>
<html>
  <head><title>E2E login form</title></head>
  <body>
    <h1>Sign in</h1>
    <form>
      <p><label>Username <input id="username" type="text" autocomplete="username" /></label></p>
      <p><label>Password <input id="password" type="password" autocomplete="current-password" /></label></p>
    </form>
  </body>
</html>`;

/** When the inline menu opens its list, see `AutofillOverlayVisibility` in libs/common. */
export const ListOpensOn = Object.freeze({
  FieldFocus: "field focus",
  IconClick: "icon click",
} as const);
export type ListOpensOn = (typeof ListOpensOn)[keyof typeof ListOpensOn];

/** Sets when the list opens, in the popup's Settings → Autofill. `popupUrl` is the popup's own URL. */
export async function setListOpensOn(popup: Page, popupUrl: string, opensOn: ListOpensOn) {
  await popup.goto(`${popupUrl}${AUTOFILL_ROUTE}`);
  await popup.locator(SHOW_INLINE_MENU_CHECKBOX).check();
  await popup.locator(SHOW_ON_ICON_CHECKBOX).setChecked(opensOn === ListOpensOn.IconClick);
}

/** A page with a login form, on http://localhost. */
export class LoginFormSite {
  private readonly server: Server = createServer((_, res) =>
    res.writeHead(200, { "Content-Type": "text/html" }).end(LOGIN_FORM_HTML),
  );

  private constructor() {}

  /** Starts the server on a free port. */
  static async start(): Promise<LoginFormSite> {
    const site = new LoginFormSite();
    await new Promise<void>((resolve) => site.server.listen(0, HOST, resolve));
    return site;
  }

  get origin(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://${HOST}:${port}`;
  }

  async close() {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }
}

/**
 * The inline menu on a page: the icon in a form field, and the list it opens.
 *
 * Both sit in closed shadow roots, which locators cannot enter, so this finds their iframes by
 * URL and clicks them by position, as a user does.
 */
export class InlineMenu {
  constructor(private readonly page: Page) {}

  async clickIcon() {
    await this.expectIconShown();
    const box = await this.box(BUTTON_PAGE);
    if (box == null) {
      throw new Error("The inline menu icon is gone.");
    }

    await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }

  async expectIconShown() {
    await this.expectShown(BUTTON_PAGE, true, "The inline menu icon shows");
  }

  async expectIconHidden() {
    await this.expectShown(BUTTON_PAGE, false, "The inline menu icon is hidden");
  }

  async expectListOpen() {
    await this.expectShown(LIST_PAGE, true, "The inline menu list is open");
  }

  async expectListClosed() {
    await this.expectShown(LIST_PAGE, false, "The inline menu list is closed");
  }

  private async expectShown(path: string, shown: boolean, message: string) {
    await expect.poll(async () => (await this.box(path)) != null, { message }).toBe(shown);
  }

  /** The box of the iframe showing `path`, or null while it is absent or has no size. */
  private async box(path: string) {
    const frame = this.page.frames().find((f: Frame) => f.url().includes(path));
    if (frame == null) {
      return null;
    }

    try {
      const element = await frame.frameElement();
      const box = await element.boundingBox();
      return box != null && box.width > 0 && box.height > 0 ? box : null;
    } catch {
      // The iframe detached between the lookup and the measurement.
      return null;
    }
  }
}
