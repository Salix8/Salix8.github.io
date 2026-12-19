import fs from "node:fs";

import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/render-dice.js";
await import("../../js/utils-ui.js");
await import("../../js/filter-common.js");
await import("../../js/filter.js");
await import("../../js/filter-backgrounds.js");
globalThis.VetoolsConfig = {get: () => "classic"};

const data = JSON.parse(fs.readFileSync(new URL("../../data/backgrounds.json", import.meta.url), "utf8"));
const items = JSON.parse(fs.readFileSync(new URL("../../data/items.json", import.meta.url), "utf8"));
const background = name => data.background.find(it => it.name === name && it.source === "Himo");
const names = ["Médico", "Médico (Chamán)", "Adoptado por las Hadas", "Cazador Abisal", "Purificador de Presas", "Amnésico", "Amnésico (Variante)", "Cazador"];

describe("Trasfondos de Himo", () => {
	it("registers each requested background and selectable variant once", () => {
		for (const name of names) {
			const matches = data.background.filter(it => it.name === name && it.source === "Himo");
			expect(matches).toHaveLength(1);
			const bg = JSON.parse(JSON.stringify(matches[0]));
			PageFilterBackgrounds.mutateForFilters(bg);
			expect(bg.entries.find(it => it.data?.isFeature)).toBeDefined();
			expect(bg.startingEquipment.length).toBeGreaterThan(0);
			for (const entry of bg.entries) expect(Renderer.get().render(entry)).toContain("<");
		}
	});

	it("gives each variant its intended skills and preserves the amnesiac choice", () => {
		expect(background("Médico").skillProficiencies).toEqual([{medicine: true, nature: true}]);
		expect(background("Médico (Chamán)").skillProficiencies).toEqual([{medicine: true, deception: true}]);
		expect(background("Amnésico").skillProficiencies[0].choose).toEqual({from: ["history", "survival", "insight", "religion", "arcana", "perception", "investigation"], count: 2});
		expect(background("Amnésico (Variante)").skillProficiencies).toEqual([{any: 2}]);
	});

	it("links the custom hunting tools to their existing Himo items", () => {
		const customTools = ["herramientas de cazador", "kit de purificación de toxinas"];
		for (const name of customTools) expect(items.item.some(it => it.source === "Himo" && it.name.toLowerCase() === name)).toBe(true);
		for (const name of ["Cazador Abisal", "Purificador de Presas"]) {
			const bg = JSON.parse(JSON.stringify(background(name)));
			PageFilterBackgrounds.mutateForFilters(bg);
			for (const tool of customTools) expect(bg._fTools).toContain(`${tool}|Himo`);
		}
	});

	it("keeps the medical kit and the chosen tool as separate proficiencies", () => {
		for (const name of ["Médico", "Médico (Chamán)"]) {
			const tools = background(name).toolProficiencies[0];
			expect(tools["healer's kit|phb"]).toBe(true);
			expect(tools.choose.from).toEqual(["herbalism kit", "alchemist's supplies"]);
		}
	});
});
describe("indexación de trasfondos", () => {
	it("indexes the new entries without reusing an existing search ID", () => {
		for (const filename of ["index.json", "index-foundry.json"]) {
			const index = JSON.parse(fs.readFileSync(new URL(`../../search/${filename}`, import.meta.url), "utf8"));
			for (const name of ["Médico (Chamán)", "Purificador de Presas", "Amnésico (Variante)"]) {
				const hash = `${encodeURIComponent(name.toLowerCase()).toLowerCase()}_himo`;
				const matches = index.x.filter(it => it.c === 3 && it.u === hash);
				expect(matches).toHaveLength(1);
				expect(index.x.filter(it => it.id === matches[0].id)).toHaveLength(1);
			}
		}
	});
});
