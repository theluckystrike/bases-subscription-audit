import { Modal, Notice, Plugin, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildSubscriptionAuditReport,
	type SubscriptionAuditReport,
	type SubscriptionSourceNote,
} from './engine';
import { BasesSubscriptionAuditModal, renderSubscriptionAuditReport } from './modal';
import {
	bindPro,
	bindWhatPro,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SAVINGS_CSV_PRO_LEAD,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesSubscriptionAuditSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesSubscriptionAuditSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesSubscriptionAuditPlugin extends Plugin {
	settings: BasesSubscriptionAuditSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesSubscriptionAuditSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesSubscriptionAuditSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('credit-card', 'Open subscription audit dashboard', () => {
			this.openAuditModal();
		});

		this.addCommand({
			id: 'open-subscription-audit',
			name: 'Open subscription audit dashboard',
			callback: () => {
				this.openAuditModal();
			},
		});

		this.addCommand({
			id: 'copy-subscription-summary',
			name: 'Copy subscription Markdown summary',
			callback: () => {
				void this.copySubscriptionSummary();
			},
		});

		this.addCommand({
			id: 'export-savings-audit',
			name: 'Export savings audit Markdown and CSV to vault',
			callback: () => {
				void this.exportSavingsAuditToVault();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-subscription-audit', async (source, el) => {
			const report = await this.evaluateCurrentVault(source.trim() || undefined);
			renderSubscriptionAuditReport(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openAuditModal(): void {
		const modal = new BasesSubscriptionAuditModal(this.app, this);
		modal.open();
	}

	async collectSubscriptionNotes(): Promise<SubscriptionSourceNote[]> {
		const files = this.app.vault.getMarkdownFiles();
		const notes: SubscriptionSourceNote[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const inlineTags = (cache?.tags ?? []).map((t) => t.tag.replace(/^#/, ''));
			const body = await this.app.vault.cachedRead(file);
			const folder = file.path.includes('/')
				? file.path.slice(0, file.path.lastIndexOf('/'))
				: '';

			notes.push({
				path: file.path,
				title: file.basename,
				folder,
				tags: [...new Set([...fmTags, ...inlineTags])],
				properties: fm,
				body,
			});
		}
		return notes;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<SubscriptionAuditReport> {
		const notes = await this.collectSubscriptionNotes();
		return buildSubscriptionAuditReport({
			notes,
			baseYaml,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			alertWindowDays: this.settings.alertWindowDays,
			currencySymbol: this.settings.currencySymbol,
			isPro: isPro(),
		});
	}

	async copySubscriptionSummary(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		await navigator.clipboard.writeText(report.summaryMarkdown);
		new Notice(`Copied subscription summary for ${report.subscriptionCount} services.`);
	}

	async exportSavingsAuditToVault(): Promise<void> {
		if (!isPro()) { proNotice(SAVINGS_CSV_PRO_LEAD); return; }
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(folder))) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = new Date().toISOString().slice(0, 10);
		await adapter.write(normalizePath(`${folder}/subscription-audit-${stamp}.md`), report.auditMarkdown);
		await adapter.write(normalizePath(`${folder}/subscription-audit-${stamp}.csv`), report.savingsCsv);
		new Notice(`Exported savings audit and CSV ledger to ${folder}.`);
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<BasesSubscriptionAuditSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
