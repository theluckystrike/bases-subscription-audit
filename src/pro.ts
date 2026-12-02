import type { SponsorsConfig, SponsorsManager } from './license/index';
import { proValueCardUrl, showProNoticeWithWhatPro } from './license/github-obsidian';
import type { Notice } from 'obsidian';

export const PLUGIN_ID = 'bases-subscription-audit';
export const PRO_LABEL = 'Pro';
export const UPGRADE_COMMAND_ID = 'upgrade-to-pro';
export const UPGRADE_COMMAND_NAME = `Upgrade to ${PRO_LABEL}`;

export const ONE_TIME_SPONSOR_URL =
	'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565';
export const MONTHLY_SPONSOR_URL =
	'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564';

export const SPONSORS: SponsorsConfig = {
	clientId: 'Ov23lic5UPGPZqhBlBGg',
	sponsorLogin: 'theluckystrike',
	minMonthlyUsd: 9,
	oneTimeUsd: 29,
	oneTimeMonths: 0,
	scope: 'read:user',
};

export const PRO_UI = {
	proSummary:
		'Pro audits up to 250 subscriptions, flags overlapping SaaS categories and underused seats, and writes executive savings-audit Markdown and RFC-4180 CSV ledgers into your vault.',
	priceText: 'Sponsor $29 once (Tier 2, next $49, final $79) or $9 a month.',
};

export const SUBSCRIPTION_SCALE_PRO_LEAD = `Auditing more than 10 subscriptions requires ${PRO_LABEL}.`;
export const SAVINGS_AUDIT_PRO_LEAD = `Automated overlap and underused-seat savings analysis requires ${PRO_LABEL}.`;
export const SAVINGS_CSV_PRO_LEAD = `Writing savings-audit Markdown and RFC-4180 CSV ledgers into your vault requires ${PRO_LABEL}.`;

type ProListener = () => void;

let manager: SponsorsManager | null = null;
let unbindManager: (() => void) | null = null;
let whatPro: (() => void) | null = null;
const listeners = new Set<ProListener>();

export function isPro(): boolean {
	return manager?.isPro() ?? false;
}

export function onProChange(cb: ProListener): () => void {
	listeners.add(cb);
	return () => {
		listeners.delete(cb);
	};
}

export function bindPro(pro: SponsorsManager): void {
	unbindManager?.();
	manager = pro;
	unbindManager = pro.onChange(() => {
		for (const cb of [...listeners]) cb();
	});
}

export function bindWhatPro(open: (() => void) | null): void {
	whatPro = open;
}

export function resetPro(): void {
	unbindManager?.();
	unbindManager = null;
	manager = null;
	whatPro = null;
	listeners.clear();
}

export function proNotice(lead: string): Notice | null {
	return showProNoticeWithWhatPro(manager, lead, () => whatPro?.());
}

export function proGoUrl(surface: string): string {
	return proValueCardUrl(PLUGIN_ID, surface);
}

export function openUpgradePage(surface = 'command'): string {
	const url = proGoUrl(surface);
	window.open(url, '_blank', 'noopener,noreferrer');
	return url;
}
