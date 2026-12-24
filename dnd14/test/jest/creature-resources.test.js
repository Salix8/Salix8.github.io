import fs from "node:fs";
import {jest} from "@jest/globals";
import {bindResourceCounter} from "../../js/creature-resources-ui.js";
import "../../js/parser.js";
import "../../js/utils.js";
import {CreatureResources as Uses} from "../../js/creature-resources.js";
import {InitiativeTrackerRowDataSerializer as Serializer} from "../../js/dmscreen/panels/initiativetracker/dmscreen-initiativetracker-serial.js";

test.each(["vgm", "mpmm"])("Champion %s uses the abilities in its actual stat block", source => {
	const champion = JSON.parse(fs.readFileSync(`data/bestiary/bestiary-${source}.json`)).monster.find(it => it.name === "Champion");
	expect(Uses.detect(champion).map(it => [it.name, it.max, it.recovery])).toEqual([["Indomitable", 2, "long"], ["Second Wind", 1, "short"]]);
});

test("linked names and usage tables merge shared pools and keep partial recovery", () => {
	const mon = {
		trait: [{name: "Usos",
			entries: [{type: "table",
				colLabels: ["Rasgo", "Usos", "Rec."],
				rows: [
					["Ecos / Regalo", "☐☐☐☐☐", "LR"],
					["{@subclassFeature Unleash Incarnation|Fighter|PHB|Echo Knight|EGW|3|EGW|Echo's Fury} (+1 con SR)", "☐☐☐", "LR"],
					["{@classFeature Action Surge|Fighter|PHB|2|PHB}", "☐", "SR"],
				]}]}],
		action: [{name: "Action Surge (1/SR)"}, {name: "Dictado (1, recarga en 1d4 días)"}],
		bonus: [{name: "Ecos (5/LR)"}, {name: "Regalo (usa un eco)"}],
		reaction: [{name: "{@spell Absorb Elements|XGE} (1/LR)"}],
	};
	const uses = Uses.create(Uses.detect(mon));
	expect(uses.map(it => it.name)).toEqual(["Action Surge", "Dictado · recarga en 1d4 días", "Ecos", "Absorb Elements", "Echo's Fury"]);
	const spent = uses.map(it => Uses.adjust(it, -2));
	expect(Uses.rest(spent, "short").map(it => it.current)).toEqual([1, 0, 3, 0, 2]);
	expect(Uses.rest(spent, "long").map(it => it.current)).toEqual([1, 0, 5, 1, 3]);
	expect(Uses.rest(uses, "short").at(-1).current).toBe(3);
	expect(Uses.rest(spent, "long")[1].current).toBe(0);
	expect(Uses.adjust(spent[1], 1).current).toBe(1);
});

test.each(["hotdq", "pota"])("Action Surge %s recharges on either rest", source => {
	const monsters = JSON.parse(fs.readFileSync(`data/bestiary/bestiary-${source}.json`)).monster;
	const mon = monsters.find(it => it.trait?.some(entry => entry.name?.startsWith("Action Surge")));
	expect(Uses.detect(mon)).toContainEqual(expect.objectContaining({name: "Action Surge", max: 1, recovery: "short"}));
});

test("long press and context menu restore once without spending on release", () => {
	jest.useFakeTimers();
	try {
		const button = new EventTarget();
		const adjust = jest.fn();
		bindResourceCounter(button, adjust);
		button.dispatchEvent(Object.assign(new Event("pointerdown"), {pointerType: "touch", button: 0}));
		jest.advanceTimersByTime(600);
		button.dispatchEvent(new Event("contextmenu"));
		button.dispatchEvent(new Event("pointerup"));
		button.dispatchEvent(Object.assign(new Event("click"), {detail: 1}));
		expect(adjust.mock.calls).toEqual([[1]]);
		button.dispatchEvent(new Event("click"));
		expect(adjust.mock.calls).toEqual([[1], [-1]]);
	} finally {
		jest.useRealTimers();
	}
});

test("slots, pact magic, independent and shared daily limits", () => {
	const definitions = Uses.detect({spellcasting: [
		{spells: {0: {}, 1: {slots: 4}}, daily: {"1e": ["{@spell fly}", "light"], "2": ["A", "B"]}},
		{name: "Pact Magic", spells: {3: {slots: 2, lower: 1}}},
	]});
	expect(definitions.map(it => [it.max, it.recovery])).toEqual([[4, "long"], [2, "long"], [1, "long"], [1, "long"], [2, "short"]]);
	expect(definitions[2].name).toContain("fly");
	expect(definitions[1].name).toContain("A, B");
});

test("homebrew overrides and copies keep configuration with independent totals", () => {
	const mon = {trait: [{name: "Salto (2/día)"}]};
	const [jump] = Uses.detect(mon);
	mon.salixResources = [{...jump, hidden: true, max: 4}, {id: "custom:a", name: "A", max: 2, recovery: "manual"}];
	const resources = Uses.create(Uses.getDefinitions(mon));
	resources[0] = Uses.adjust(resources[0], -1);
	const copy = Uses.create(resources);
	expect(copy[0]).toMatchObject({hidden: true, current: 4});
	expect(resources[0].current).toBe(3);
	expect(Uses.adjust(copy[0], 1).current).toBe(4);
	expect(Uses.adjust(copy[1], -10).current).toBe(0);
	expect(Uses.getDefinitions({})).toEqual([]);
});

test("long rest also restores daily counters from older saves", () => {
	const resources = ["short", "long", "day", "manual", "turn", "dice"].map(recovery => ({recovery, max: 2, current: 0}));
	expect(Uses.rest(resources, "short").map(it => it.current)).toEqual([2, 0, 0, 0, 0, 0]);
	expect(Uses.rest(resources, "long").map(it => it.current)).toEqual([2, 2, 2, 0, 0, 0]);
	expect(Uses.create(resources)[2].recovery).toBe("long");
});

test("turn recovery survives saving and going back without repeating a roll", () => {
	const resources = Uses.create(Uses.detect({action: [{name: "Breath {@recharge 5}"}], legendary: [{}]}));
	const entity = {resources: resources.map(it => Uses.adjust(it, -1)), rowStatColData: []};
	Uses.startTurn(entity, 2);
	expect(entity.resources[1].current).toBe(3);
	entity.resources[1] = Uses.adjust(entity.resources[1], -1);
	const saved = Serializer.fromSerial(JSON.parse(JSON.stringify(Serializer.toSerial({id: "test", entity})))).entity;
	expect(saved.resources[0].pending).toBe(true);
	expect(Uses.resolve(saved.resources[0], true).current).toBe(1);
	expect(Uses.resolve(saved.resources[0], false).current).toBe(0);
	saved.resources[0] = Uses.resolve(saved.resources[0], 4);
	Uses.startTurn(saved, 2);
	expect(saved.resources[1].current).toBe(2);
	expect(saved.resources[0].pending).toBe(false);
	Uses.startTurn(saved, 3);
	expect(Uses.resolve(saved.resources[0], 5).current).toBe(1);
});
