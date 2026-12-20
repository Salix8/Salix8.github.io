import fs from "node:fs";
import {jest} from "@jest/globals";

import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-dataloader.js";

globalThis.VetoolsConfig = {get: () => "classic"};

const races = JSON.parse(fs.readFileSync(new URL("../../data/races.json", import.meta.url), "utf8"));
const fluff = JSON.parse(fs.readFileSync(new URL("../../data/fluff-races.json", import.meta.url), "utf8"));
const findRace = name => races.race.find(it => it.name === name && it.source === "Himo");

describe("Información de las razas de Himo", () => {
	it("keeps game traits in the race and moves the narrative into Info", () => {
		for (const name of ["Elfo de Sangre", "Oni", "Bugfolk"]) {
			const race = findRace(name);
			const info = fluff.raceFluff.find(it => it.name === name && it.source === "Himo");
			expect(race.hasFluff).toBe(true);
			expect(info.entries.length).toBeGreaterThan(0);
			for (const paragraph of info.entries) expect(JSON.stringify(race.entries)).not.toContain(paragraph);
		}
		expect(findRace("Elfo de Sangre").entries.some(it => it.name === "Letargo arcano")).toBe(true);
		expect(findRace("Oni").entries.some(it => it.name === "Regeneración")).toBe(true);
		expect(findRace("Bugfolk").entries.some(it => it.name === "Subrazas")).toBe(true);
	});

	it("loads the common Bugfolk lore for every merged subrace", async () => {
		const sourceData = { _meta: {internalCopies: ["raceFluff"]}, raceFluff: fluff.raceFluff.filter(it => it.source === "Himo") };
		const mergedFluff = await DataUtil.pDoMetaMerge("himo-race-fluff-test", sourceData);
		const loadSpy = jest.spyOn(DataUtil, "loadJSON").mockResolvedValue(mergedFluff);
		try {
			for (const subrace of races.subrace.filter(it => it.raceName === "Bugfolk" && it.raceSource === "Himo")) {
				const race = Renderer.race._getMergedSubrace(findRace("Bugfolk"), JSON.parse(JSON.stringify(subrace)));
				expect(race.hasFluff).toBe(true);
				const info = await Renderer.race.pGetFluff(race);
				expect(info.entries).toEqual(mergedFluff.raceFluff.find(it => it.name === "Bugfolk").entries);
			}
		} finally {
			loadSpy.mockRestore();
		}
	});
});
