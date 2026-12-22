import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025';

export const PASSWORD = 'kettle-orbit-meadow-42';

export function uniqueEmail(tag: string): string {
  return `e2e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** No serious or critical axe violations (plan §1.1 definition of done). */
export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

interface MailpitSearch {
  messages: { ID: string; Subject: string }[];
}

/** The newest email to `to` whose text contains `marker`; polls while the worker sends it. */
export async function readEmail(to: string, marker: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const search = (await (
      await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
    ).json()) as MailpitSearch;
    for (const message of search.messages) {
      const body = (await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json()) as {
        Text: string;
      };
      if (body.Text.includes(marker)) return body.Text;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email with "${marker}" to ${to}`);
}

export function linkIn(text: string, path: string): string {
  const match = new RegExp(`https?://\\S+/${path}#token=[\\w-]+`).exec(text);
  if (!match) throw new Error(`No ${path} link in email`);
  return match[0];
}
