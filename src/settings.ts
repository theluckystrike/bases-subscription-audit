import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import type BasesSubscriptionAuditPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesSubscriptionAuditSettings {
	scopeFolder: string;
	scopeTag: string;
	alertWindowDays: number;
	currencySymbol: string;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesSubscriptionAuditSettings = {
	scopeFolder: '',
	scopeTag: '',
	alertWindowDays: 30,
	currencySymbol: '$',
	exportFolder: 'Subscription-Audits',
};

export function normalizeSettings(
	raw: Partial<BasesSubscriptionAuditSettings> | null | undefined,
): BasesSubscriptionAuditSettings {
	const rawDays = Number(raw?.alertWindowDays);
	const alertWindowDays = Number.isFinite(rawDays)
		? Math.max(1, Math.min(180, Math.round(rawDays)))
		: DEFAULT_SETTINGS.alertWindowDays;
	const currency = (raw?.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol).trim().slice(0, 4);
	return {
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim().replace(/^#/, '') : '',
		alertWindowDays,
		currencySymbol: currency || DEFAULT_SETTINGS.currencySymbol,
		exportFolder:
			typeof raw?.exportFolder === 'string' && raw.exportFolder.trim()
				? raw.exportFolder.trim()
				: DEFAULT_SETTINGS.exportFolder,
	};
}

export class BasesSubscriptionAuditSettingTab extends PluginSettingTab {
	private plugin: BasesSubscriptionAuditPlugin;

	constructor(app: App, plugin: BasesSubscriptionAuditPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'Subscription audit defaults',
				items: [
					{
						name: 'Scope folder',
						desc: 'Optional folder path to scan when no .base snippet is provided.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Subscriptions' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'subscription' },
					},
					{
						name: 'Renewal alert window (days)',
						desc: 'Flag active renewals arriving within this many days (1 to 180).',
						control: { type: 'text', key: 'alertWindowDays', placeholder: '30' },
					},
					{
						name: 'Currency symbol',
						desc: 'Base currency prefix shown on monthly and annualized totals.',
						control: { type: 'text', key: 'currencySymbol', placeholder: '$' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes savings-audit Markdown and RFC-4180 CSV ledgers.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Subscription-Audits' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (key === 'alertWindowDays') {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const next: Record<string, unknown> = { ...this.plugin.settings, [key]: value };
		this.plugin.settings = normalizeSettings(next);
		await this.plugin.saveSettings();
	}
}
