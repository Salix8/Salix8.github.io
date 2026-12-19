import fs from "node:fs";
import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";

globalThis.PrereleaseUtil = {hasSourceJson: () => false};
globalThis.BrewUtil2 = {hasSourceJson: () => false};
globalThis.VetoolsConfig = {get: () => "classic"};

const {feat: feats} = JSON.parse(fs.readFileSync(new URL("../../data/feats.json", import.meta.url), "utf8"));
const getFeat = (name, source = Parser.SRC_HIMO) => MiscUtil.copyFast(feats.find(it => it.name === name && it.source === source));

describe("Himo feat formatting", () => {
	it.each([
		["Canalización Poderosa", Parser.SRC_HIMO, "Elfo de Sangre", "elfo%20de%20sangre_himo"],
		["Spellcasting Demoníaco", Parser.SRC_HIMO, "Oni", "oni_himo"],
		["Orcish Fury", "XGE", "Half-Orc", "half-orc_phb"],
	])("links the race requirement in the %s detail view", (name, source, label, hash) => {
		const {prerequisite} = getFeat(name, source);
		const html = Renderer.utils.prerequisite.getHtml(prerequisite);
		expect(html).toContain(`href="races.html#${hash}"`);
		expect(html).toContain(`>${label}</a>`);
		expect(Renderer.utils.prerequisite.getHtml(prerequisite, {isListMode: true})).not.toContain("<a");
	});

	it("renders a single styled increase before the text and benefits without changing the saved entries", () => {
		const feat = getFeat("Velocidad Versátil");
		const originalEntries = MiscUtil.copyFast(feat.entries);
		const {entryMain} = Renderer.feat.getFeatRendereableEntriesMeta(feat);
		const html = Renderer.get().render(entryMain);
		expect(html).toContain("<b><i>Ability Score Increase.</i></b> Increase your Dexterity score by 1, to a maximum of 20.");
		expect(html.indexOf("Ability Score Increase.")).toBeLessThan(html.indexOf("Requisitos:"));
		expect(html.indexOf("Requisitos:")).toBeLessThan(html.indexOf("<ul"));
		expect(html.match(/<li\b/g)).toHaveLength(2);
		Renderer.feat.initFullEntries(feat);
		expect(feat._fullEntries).toHaveLength(3);
		expect(feat.entries).toEqual(originalEntries);
	});

	it("renders prose-only Himo feats without an empty list", () => {
		const feat = getFeat("Astral touched");
		const {entryMain} = Renderer.feat.getFeatRendereableEntriesMeta(feat);
		expect(entryMain.entries[0]).toContain("Ability Score Increase.");
		expect(entryMain.entries.slice(1)).toEqual(feat.entries);
		expect(entryMain.entries.every(it => typeof it === "string")).toBe(true);
	});

	it("keeps the existing styles of official and non-ability feats", () => {
		const inspiringLeader = getFeat("Inspiring Leader", Parser.SRC_PHB);
		expect(Renderer.feat.getFeatRendereableEntriesMeta(inspiringLeader).entryMain.entries).toEqual(inspiringLeader.entries);

		const athlete = getFeat("Athlete", Parser.SRC_PHB);
		Renderer.feat.initFullEntries(athlete);
		expect(athlete._fullEntries.find(it => it.type === "list").items[0]).toContain("Increase your");
		expect(JSON.stringify(athlete._fullEntries)).not.toContain("Ability Score Increase.");

		const hero = getFeat("Héroe Eficaz");
		expect(Renderer.feat.getFeatRendereableEntriesMeta(hero).entryMain.entries.find(it => it.type === "list").items).toHaveLength(11);
		expect(hero._fullEntries).toBeUndefined();
	});
});
