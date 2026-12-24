import fs from "node:fs";
import {jest} from "@jest/globals";

import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-dataloader.js";
await import("../../js/utils-ui.js");
import "../../../dnd-shared/salix-image-url.js";

globalThis.VetoolsConfig = {get: () => "classic"};
globalThis.FilterItem = class {};
const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const races = read("../../data/races.json");
const fluff = read("../../data/fluff-races.json");
const books = read("../../data/books.json");
const book = read("../../data/book/book-fua.json");
const variants = ["Treefolk", "Shrubkin", "Greencap", "Bloomling", "Spriggan"];
const base = races.race.find(it => it.name === "Dendra" && it.source === "FUA");

describe("Forgotten Unearthed Arcana", () => {
	it("registers the source and a navigable race catalogue", () => {
		expect(Parser.sourceJsonToFull("FUA")).toBe("Forgotten Unearthed Arcana");
		expect(SourceUtil.isSiteSource("FUA")).toBe(true);
		expect(books.book.find(it => it.id === "FUA").contents[0].name).toBe(book.data[0].name);
		for (const name of variants) expect(JSON.stringify(book)).toContain(`Dendra (${name})|FUA`);
	});

	it("merges the shared and variant traits without contradictory roots or feeding", () => {
		const subraces = races.subrace.filter(it => it.raceName === "Dendra" && it.raceSource === "FUA");
		expect(subraces.map(it => it.name)).toEqual(variants);
		for (const subrace of subraces) {
			const merged = Renderer.race._getMergedSubrace(base, JSON.parse(JSON.stringify(subrace)));
			expect(merged.creatureTypes).toEqual(["humanoid", "plant"]);
			const types = Renderer.race.getRaceRenderableEntriesMeta(merged, {styleHint: "classic"}).entryAttributes.items.find(it => it.name === "Creature Type:");
			expect(types.entry).toBe("Humanoid and Plant");
			expect(merged.ability[0].con).toBe(2);
			expect(merged.entries.find(it => it.name === "Regrowth")).toBeDefined();
			if (subrace.name === "Greencap") {
				expect(merged.entries.find(it => it.name === "Photosynthesis").entries.join()).toContain("do not gain");
				expect(merged.entries.find(it => it.name === "Taproots").entries.join()).toContain("do not gain");
			}
			if (subrace.name === "Spriggan") {
				const text = merged.entries.find(it => it.name === "Take Root").entries.join(" ");
				expect(text).toContain("three times");
				expect(text).toContain("short or long rest");
				expect(text).not.toContain("can't use this ability again");
			}
		}
	});

	it("links each subrace to its image in Salix8-assets", async () => {
		const entries = fluff.raceFluff.filter(it => it.source === "FUA");
		const load = jest.spyOn(DataUtil, "loadJSON").mockResolvedValue({raceFluff: entries});
		try {
			for (const name of variants) {
				const sr = races.subrace.find(it => it.source === "FUA" && it.name === name);
				const merged = Renderer.race._getMergedSubrace(base, JSON.parse(JSON.stringify(sr)));
				const result = await Renderer.race.pGetFluff(merged);
				const path = result.images[0].href.path;
				expect(path).toBe(`races/FUA/${name.toLowerCase()}.webp`);
				expect(globalThis.SalixImageUrl.get(path)).toBe(`https://raw.githubusercontent.com/Salix8/Salix8-assets/main/img/races/FUA/${name.toLowerCase()}.webp`);
			}
		} finally {
			load.mockRestore();
		}
	});
});
